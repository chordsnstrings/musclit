"""BullMQ consumer for the "analyse" queue (free, before payment).

Job data (from apps/web/src/lib/queue.ts): {jobId, userId, inputKey, exerciseId}. For each job: download the upload
from S3, run analysis, build the plan (AI if MUSCLIT_ANTHROPIC_API_KEY is set, else from the catalogue), review it,
keep the working files in S3 for the render step and write the result to the jobs row.

    REDIS_URL, DATABASE_URL, S3_* env vars (same names as apps/web/.env.example)
    .venv/bin/musclit-queue
"""
import asyncio
import json
import logging
import os
import signal
import tempfile
import traceback
from pathlib import Path

import boto3
import psycopg
from botocore.config import Config
from bullmq import Worker
from psycopg.types.json import Jsonb

from . import pipeline
from .plan import DEFAULT_MODEL, FALLBACK_MODEL, ai_plan
from .render import load_yaml

log = logging.getLogger("musclit.queue")
WORK_FILES = ("analysis.json", "landmarks.npz", "curves.json", "sheet.jpg", "normalized.mp4")
# review verdict -> job status the web app shows
STATUS = {"pass": "review", "warn": "qc_warning", "fail": "rejected"}


def s3():
    return boto3.client("s3", endpoint_url=os.environ.get("S3_ENDPOINT") or None,
                        region_name=os.environ.get("S3_REGION", "us-east-1"),
                        aws_access_key_id=os.environ.get("S3_ACCESS_KEY_ID"),
                        aws_secret_access_key=os.environ.get("S3_SECRET_ACCESS_KEY"),
                        config=Config(s3={"addressing_style": "path" if os.environ.get("S3_FORCE_PATH_STYLE") == "true" else "auto"}))


def bucket():
    return os.environ.get("S3_BUCKET", "musclit-media")


def db():
    return psycopg.connect(os.environ.get("DATABASE_URL", "postgres://postgres@127.0.0.1:5432/musclit"), autocommit=True)


def update(job_id, **cols):
    cols = {k: Jsonb(v) if isinstance(v, (dict, list)) else v for k, v in cols.items()}
    sets = ", ".join(f"{k} = %s" for k in cols) + ", updated_at = now()"
    with db() as c:
        c.execute(f"UPDATE jobs SET {sets} WHERE id = %s", [*cols.values(), job_id])


def make_plan(outdir, analysis, picked):
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    if os.environ.get("MUSCLIT_ANTHROPIC_API_KEY"):
        try:
            plan, usage = ai_plan(outdir, cat, DEFAULT_MODEL, picked=picked)
            if plan.confidence < 0.6:
                plan, usage2 = ai_plan(outdir, cat, FALLBACK_MODEL, picked=picked)
                usage = {"first": usage, "fallback": usage2}
            return plan, usage
        except Exception:  # never block the trainer on the AI call: the catalogue plan is a fine default
            log.exception("AI plan failed; using catalogue plan")
    return pipeline.catalogue_plan(outdir, cat, picked, analysis["geometry"]), None


def process_sync(data):
    job_id, user_id, key, picked = data["jobId"], data["userId"], data["inputKey"], data.get("exerciseId")
    client = s3()
    with tempfile.TemporaryDirectory(prefix=f"musclit-{job_id}-") as td:
        update(job_id, status="analysing", stage="downloading", progress=5, error_code=None, error_detail=None)
        src = str(Path(td) / ("input" + Path(key).suffix))
        client.download_file(bucket(), key, src)
        out = Path(td) / "out"
        analysis = pipeline.analyse(src, out, on_stage=lambda st, pct: update(job_id, stage=st, progress=pct))
        update(job_id, stage="planning", progress=85)
        plan, usage = make_plan(str(out), analysis, picked)
        res = pipeline.review_job(out, analysis, plan, picked=picked)
        (out / "plan.json").write_text(plan.model_dump_json(indent=1))
        (out / "review.json").write_text(json.dumps(res, indent=1))
        for f in WORK_FILES + ("plan.json", "review.json"):
            client.upload_file(str(out / f), bucket(), f"work/{user_id}/{job_id}/{f}")
        summary = {k: analysis[k] for k in ("input", "norm", "frames", "geometry", "timing_s", "cpu_s", "pose_model")}
        if usage:
            summary["plan_usage"] = usage
        update(job_id, status=STATUS[res["verdict"]], stage=None, progress=100, analysis=summary,
               qc=analysis["qc"], plan=json.loads(plan.model_dump_json()), plan_source=plan.source, review=res)
        log.info("job %s -> %s (%s)", job_id, STATUS[res["verdict"]], plan.source)
        return res["verdict"]


async def process(job, token):
    try:
        return await asyncio.to_thread(process_sync, job.data)
    except Exception as e:
        detail = "".join(traceback.format_exception_only(e)).strip()[:500]
        log.exception("job %s failed", job.data.get("jobId"))
        last = job.attemptsMade + 1 >= (job.opts.get("attempts") or 1)
        update(job.data["jobId"], status="failed" if last else "analysing", stage=None if last else "retrying",
               error_code="analysis_failed", error_detail=detail)
        raise


async def run():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for s in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(s, stop.set)
    # CPU-bound: one job at a time per worker; scale with more workers (deploy stage 2/3).
    worker = Worker("analyse", process, {"connection": os.environ.get("REDIS_URL", "redis://127.0.0.1:6379"),
                                         "concurrency": int(os.environ.get("WORKER_CONCURRENCY", "1")),
                                         "lockDuration": 300_000})
    log.info("listening on queue 'analyse'")
    await stop.wait()
    await worker.close()  # lets the current job finish (rolling deploys)


def main():
    asyncio.run(run())


if __name__ == "__main__":
    main()
