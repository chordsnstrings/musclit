"""BullMQ consumer for the worker queues (contract: apps/web/src/lib/queue.ts).

- analyse {jobId, userId, inputKey, exerciseId}: free check before payment. Downloads the upload, analyses it, plans
  (AI if MUSCLIT_ANTHROPIC_API_KEY is set, else from the catalogue), reviews it, saves the rep frames the trainer can
  pause on and one preview per style, keeps the working files in S3 and writes the result to the jobs row.
- preview {jobId, userId, style, choices, key}: one paused frame in one style for the Check and choose screen.
- render {jobId, userId}: the Reel, with the choices saved on the jobs row. Uploads renders/{user}/{job}.mp4 and
  emails the trainer.

    REDIS_URL, DATABASE_URL, S3_*, RESEND_API_KEY, EMAIL_FROM, NEXT_PUBLIC_APP_URL (same names as apps/web/.env.example)
    .venv/bin/musclit-queue
"""
import asyncio
import contextlib
import json
import logging
import os
import shutil
import signal
import ssl
import tempfile
import threading
import time
import traceback
import urllib.parse
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

import boto3
import cv2
import numpy as np
import psycopg
from botocore.config import Config
from bullmq import Worker
from psycopg.types.json import Jsonb

from . import body3d, email_template
from . import choices as ch
from . import pipeline
from .plan import DEFAULT_MODEL, FALLBACK_MODEL, Plan, ai_plan
from .render import REPO, exercise_of, load_yaml, pause_options, preview, render

log = logging.getLogger("musclit.queue")
WORK_FILES = ("analysis.json", "landmarks.npz", "curves.json", "sheet.jpg", "normalized.mp4")
STATUS = {"pass": "review", "warn": "qc_warning", "fail": "rejected"}  # review verdict -> job status in the web app
CACHE = Path(os.environ.get("MUSCLIT_CACHE", tempfile.gettempdir())) / "musclit-work"
MAX_REP_FRAMES = 20


# --- infrastructure -------------------------------------------------------------------------------------------------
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
    vals = {k: Jsonb(v) if isinstance(v, (dict, list)) else v for k, v in cols.items()}
    sets = ", ".join(f"{k} = now() + interval '7 days'" if v == "+7d" else f"{k} = %s" for k, v in vals.items())
    with db() as c:
        c.execute(f"UPDATE jobs SET {sets}, updated_at = now() WHERE id = %s", [v for v in vals.values() if v != "+7d"] + [job_id])


INCREMENT = {"preview_cpu_s", "downloads"}


def record_usage(job_id, user_id, **cols):
    """Raw usage for /admin costs (job_usage). Dollars come later from the dated price tables.
    CPU seconds are process-wide deltas: exact with one job at a time, approximate if analyse and render overlap."""
    names = ["job_id", "user_id", *cols]
    sets = ", ".join(f"{k} = job_usage.{k} + EXCLUDED.{k}" if k in INCREMENT else f"{k} = EXCLUDED.{k}" for k in cols)
    with db() as c:
        c.execute(f"INSERT INTO job_usage ({', '.join(names)}) VALUES ({', '.join(['%s'] * len(names))}) "
                  f"ON CONFLICT (job_id) DO UPDATE SET {sets}, updated_at = now()", [job_id, user_id, *cols.values()])


def plan_usage_cols(plan, usage):
    if not usage:
        return {}
    first, second = (usage.get("first"), usage.get("fallback")) if "first" in usage else (usage, None)
    cols = {"model": DEFAULT_MODEL, "input_tokens": first.get("input_tokens", 0), "output_tokens": first.get("output_tokens", 0)}
    if second:
        cols.update(fallback_model=FALLBACK_MODEL, fallback_input_tokens=second.get("input_tokens", 0),
                    fallback_output_tokens=second.get("output_tokens", 0))
    return cols


def release_reel(job_id):
    """A failed render gives its Reel back, once (same rule as apps/web/src/lib/billing/ledger.ts releaseReel)."""
    with db() as c, c.transaction():
        rows = c.execute("SELECT user_id, lot_id, kind, delta FROM credit_events WHERE job_id = %s FOR UPDATE", [job_id]).fetchall()
        net = sum(d for (_, _, k, d) in rows if k in ("spend", "render_refund"))
        spend = next((r for r in rows if r[2] == "spend"), None)
        if net >= 0 or not spend or not spend[1]:
            return False
        c.execute("UPDATE credit_lots SET remaining = remaining + 1 WHERE id = %s", [spend[1]])
        c.execute("INSERT INTO credit_events (id, user_id, lot_id, job_id, kind, delta) VALUES (%s, %s, %s, %s, 'render_refund', 1)",
                  [str(uuid.uuid4()), spend[0], spend[1], job_id])
    return True


def fetch_row(job_id, cols):
    with db() as c:
        row = c.execute(f"SELECT {', '.join(cols)} FROM jobs WHERE id = %s", [job_id]).fetchone()
    return dict(zip(cols, row)) if row else None


def user_info(user_id):
    with db() as c:
        row = c.execute('SELECT email, logo_key, logo_corner FROM "user" WHERE id = %s', [user_id]).fetchone()
    return {"email": row[0], "logo_key": row[1], "logo_corner": row[2] or "top_right"} if row else {}


def styles():
    return sorted(p.parent.name for p in (REPO / "packages/styles").glob("*/style.yaml"))


def work_dir(job_id):
    """Per-job working files on this machine, reused by later preview and render jobs (else fetched from S3)."""
    if CACHE.exists():  # tidy up jobs nobody has touched for 2 hours
        for d in CACHE.iterdir():
            if d.is_dir() and time.time() - d.stat().st_mtime > 7200:
                shutil.rmtree(d, ignore_errors=True)
    d = CACHE / job_id
    d.mkdir(parents=True, exist_ok=True)
    os.utime(d)
    return d


def ensure(client, user_id, job_id, work, names):
    for n in names:
        if not (work / n).exists():
            (work / n).parent.mkdir(parents=True, exist_ok=True)
            client.download_file(bucket(), f"work/{user_id}/{job_id}/{n}", str(work / n))


def logo_file(client, key):
    if not key:
        return None
    p = CACHE / "logos" / key.replace("/", "_")
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        client.download_file(bucket(), key, str(p))
    return str(p)


def grab_frames(video, frames, work):
    """Full frames (style previews) and small thumbnails (the Earlier / Later buttons) at the given frame numbers."""
    (work / "frames").mkdir(exist_ok=True)
    (work / "reps").mkdir(exist_ok=True)
    cap = cv2.VideoCapture(str(video))
    for f in frames:
        cap.set(cv2.CAP_PROP_POS_FRAMES, f)
        ok, img = cap.read()
        if not ok:
            continue
        cv2.imwrite(str(work / "frames" / f"{f}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 88])
        s = 270 / img.shape[1]
        cv2.imwrite(str(work / "reps" / f"{f}.jpg"), cv2.resize(img, (270, int(img.shape[0] * s)), interpolation=cv2.INTER_AREA),
                    [cv2.IMWRITE_JPEG_QUALITY, 80])
    cap.release()


def send_email(to, subject, text, html_body=None):
    key = os.environ.get("RESEND_API_KEY")
    if not key:  # development: same dev mailbox folder as the web app (apps/web/src/lib/email.ts)
        box = Path(os.environ.get("TMPDIR", "/tmp")) / "musclit-devmail"
        box.mkdir(parents=True, exist_ok=True)
        (box / f"{to.lower()}.reel.json").write_text(json.dumps({"email": to, "subject": subject, "text": text, "at": time.time()}))
        log.info("[dev mail] %s: %s", to, subject)
        return
    msg = {"from": os.environ.get("EMAIL_FROM", "Musclit <hello@musclit.com>"), "to": [to], "subject": subject, "text": text}
    if html_body:
        msg["html"] = html_body
    reply_to = os.environ.get("REPLY_TO_EMAIL") or os.environ.get("REFUND_EMAIL")
    if reply_to:  # hello@ only sends; replies reach a real inbox
        msg["reply_to"] = reply_to
    body = json.dumps(msg).encode()
    req = urllib.request.Request("https://api.resend.com/emails", data=body, method="POST",
                                 headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json",
                                          "User-Agent": "musclit-worker/1.0"})  # Resend's edge rejects Python-urllib (error 1010)
    try:
        urllib.request.urlopen(req, timeout=20).read()
    except urllib.error.HTTPError as e:
        raise RuntimeError(f"Resend said {e.code}: {e.read()[:200]!r}") from None


# --- analyse --------------------------------------------------------------------------------------------------------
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


def choice_options(client, user_id, job_id, work, plan, analysis):
    """Rep frames to pause on, plus one preview per style with the default choices."""
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    npz = np.load(work / "landmarks.npz")
    Ls = npz["smooth"]
    ok = npz["overlay_ok"] if "overlay_ok" in npz.files else np.ones(len(Ls), bool)
    all_, valid, pauses = pause_options(Ls, ok, exercise_of(cat, plan), plan.pause_frames)
    valid = valid[:MAX_REP_FRAMES]
    pauses = [p for p in pauses if p in valid] or valid[:1]
    u = user_info(user_id)
    # 3D turn-around (D79): offered when the whole body is in shot at one of the rep frames; off until the trainer
    # turns it on
    spin = body3d.available() and any(body3d.ok_at(Ls, v) for v in valid)
    c = ch.defaults(plan, pauses, bool(u.get("logo_key")))
    f = ch.preview_frame(c, valid, len(Ls))
    grab_frames(work / "normalized.mp4", sorted(set(valid) | {f}), work)
    frame = cv2.imread(str(work / "frames" / f"{f}.jpg"))
    paths = preview(work, ch.apply(plan, c), styles(), frame, f, work / "previews",
                    logo_file(client, u.get("logo_key")) if c["logo"] else None, u.get("logo_corner", "top_right"))
    for style, p in paths.items():
        client.upload_file(p, bucket(), ch.preview_key(user_id, job_id, style, c, f, u.get("logo_key")))
    for sub in ("frames", "reps"):
        for p in (work / sub).glob("*.jpg"):
            client.upload_file(str(p), bucket(), f"work/{user_id}/{job_id}/{sub}/{p.name}")
    return {"all": all_, "valid": valid, "pauses": pauses, "frames": analysis["frames"],
            "spin": [v for v in valid if body3d.ok_at(Ls, v)] if spin else []}


# A 3D-spin render peaks at about 1.1 GB (headless Chromium). On a small worker it and an analysis take turns, so the
# two never run out of memory together (on one vCPU, running both at once is no faster anyway).
HEAVY = threading.Lock() if body3d.memory_gb() < 3 else contextlib.nullcontext()


def analyse_job(data):
    with HEAVY:
        return _analyse(data)


def _analyse(data):
    job_id, user_id, key, picked = data["jobId"], data["userId"], data["inputKey"], data.get("exerciseId")
    client = s3()
    c0, t0 = pipeline.cpu_s(), time.time()
    work = work_dir(job_id)
    update(job_id, status="analysing", stage="downloading", progress=5, error_code=None, error_detail=None)
    src = work / ("input" + Path(key).suffix)
    client.download_file(bucket(), key, str(src))
    up_bytes = src.stat().st_size
    analysis = pipeline.analyse(str(src), work, on_stage=lambda st, pct: update(job_id, stage=st, progress=pct))
    src.unlink(missing_ok=True)
    update(job_id, stage="planning", progress=85)
    plan, usage = make_plan(str(work), analysis, picked)
    res = pipeline.review_job(work, analysis, plan, picked=picked)
    (work / "plan.json").write_text(plan.model_dump_json(indent=1))
    (work / "review.json").write_text(json.dumps(res, indent=1))
    for f in WORK_FILES + ("plan.json", "review.json"):
        client.upload_file(str(work / f), bucket(), f"work/{user_id}/{job_id}/{f}")
    summary = {k: analysis[k] for k in ("input", "norm", "frames", "geometry", "timing_s", "cpu_s", "pose_model")}
    if usage:
        summary["plan_usage"] = usage
    if res["verdict"] != "fail" and plan.muscles:
        update(job_id, stage="previews", progress=92)
        summary["reps"] = choice_options(client, user_id, job_id, work, plan, analysis)
    update(job_id, status=STATUS[res["verdict"]], stage=None, progress=100, analysis=summary,
           qc=analysis["qc"], plan=json.loads(plan.model_dump_json()), plan_source=plan.source, review=res)
    work_bytes = sum(p.stat().st_size for p in work.rglob("*") if p.is_file() and p.suffix in (".json", ".npz", ".jpg", ".mp4"))
    record_usage(job_id, user_id, analyse_cpu_s=pipeline.cpu_s() - c0, analyse_seconds=time.time() - t0,
                 upload_bytes=up_bytes, work_bytes=work_bytes, **plan_usage_cols(plan, usage))
    log.info("analyse %s -> %s (%s)", job_id, STATUS[res["verdict"]], plan.source)
    return res["verdict"]


# --- preview --------------------------------------------------------------------------------------------------------
def preview_job(data):
    job_id, user_id, style, c, key = data["jobId"], data["userId"], data["style"], data["choices"], data["key"]
    if not key.startswith(f"work/{user_id}/{job_id}/previews/") or style not in styles():
        raise ValueError("bad preview request")
    client = s3()
    work = work_dir(job_id)
    row = fetch_row(job_id, ["plan", "analysis"])
    reps = (row["analysis"] or {}).get("reps") or {}
    f = ch.preview_frame(c, reps.get("valid", []), reps.get("frames", 2))
    ensure(client, user_id, job_id, work, ["analysis.json", "landmarks.npz", f"frames/{f}.jpg"])
    u = user_info(user_id)
    c0 = pipeline.cpu_s()
    with tempfile.TemporaryDirectory() as td:
        paths = preview(work, ch.apply(Plan.model_validate(row["plan"]), c), [style], cv2.imread(str(work / "frames" / f"{f}.jpg")),
                        f, td, logo_file(client, u.get("logo_key")) if c["logo"] else None, u.get("logo_corner", "top_right"))
        client.upload_file(paths[style], bucket(), key)
    record_usage(job_id, user_id, preview_cpu_s=pipeline.cpu_s() - c0)
    return key


# --- render ---------------------------------------------------------------------------------------------------------
def render_job(data):
    job_id, user_id = data["jobId"], data["userId"]
    client = s3()
    row = fetch_row(job_id, ["plan", "choices", "status"])
    if row is None or row["status"] == "done":
        return "skipped"
    c = row["choices"]
    update(job_id, status="rendering", stage="preparing", progress=3, error_code=None, error_detail=None)
    work = work_dir(job_id)
    ensure(client, user_id, job_id, work, ["analysis.json", "landmarks.npz", "normalized.mp4"])
    u = user_info(user_id)
    last = {"t": 0.0}

    def progress(frac):
        if time.time() - last["t"] > 1.5:
            last["t"] = time.time()
            update(job_id, stage="drawing", progress=int(5 + 85 * frac))

    plan = ch.apply(Plan.model_validate(row["plan"]), c)
    c0 = pipeline.cpu_s()
    out = work / f"reel_{c['style']}.mp4"
    with HEAVY if c.get("spin") else contextlib.nullcontext():
        res = render(work, plan, c["style"], out, logo_path=logo_file(client, u.get("logo_key")) if c["logo"] else None,
                     logo_corner=u.get("logo_corner", "top_right"), sound=c["sound"], spin=c.get("spin", False),
                     on_progress=progress)
    update(job_id, stage="saving", progress=93)
    key = f"renders/{user_id}/{job_id}.mp4"
    client.upload_file(str(out), bucket(), key, ExtraArgs={"ContentType": "video/mp4"})
    poster = out.with_suffix(".preview.jpg")
    if poster.exists():
        client.upload_file(str(poster), bucket(), f"renders/{user_id}/{job_id}.jpg", ExtraArgs={"ContentType": "image/jpeg"})
    summary = {k: res[k] for k in ("style", "seconds_out", "reps_found", "pauses", "focus", "has_audio", "logo", "spin",
                                    "overlap_violations", "header_hidden_frames", "logo_hidden_frames", "timing_s")}
    record_usage(job_id, user_id, render_cpu_s=pipeline.cpu_s() - c0, render_seconds=res["timing_s"]["total"],
                 output_bytes=out.stat().st_size)
    update(job_id, status="done", stage=None, progress=100, output_key=key, output=summary, rendered_at=datetime.now(timezone.utc),
           expires_at="+7d")
    log.info("render %s done in %ss", job_id, res["timing_s"]["total"])
    if u.get("email"):
        try:
            # The Reel's own poster, signed for the 7 days the Reel is kept (D72).
            poster_url = client.generate_presigned_url("get_object", ExpiresIn=7 * 24 * 3600,
                                                       Params={"Bucket": bucket(), "Key": f"renders/{user_id}/{job_id}.jpg"}) if poster.exists() else None
            style_name = load_yaml(f"packages/styles/{c['style']}/style.yaml").get("name", c["style"])
            subject, html_body, text = email_template.reel_ready(c["name"], job_id, poster_url, style_name, res.get("reps_found"))
            send_email(u["email"], subject, text, html_body)
        except Exception:
            log.exception("ready email failed for %s", job_id)
    return "done"


def failed_email(data, refunded):
    """Tell the trainer once the last render attempt fails: their Reel is back and they can try again (D72)."""
    try:
        u = user_info(data["userId"])
        row = fetch_row(data["jobId"], ["choices"])
        if u.get("email"):
            name = ((row or {}).get("choices") or {}).get("name") or "exercise"
            subject, html_body, text = email_template.reel_failed(name, data["jobId"], refunded)
            send_email(u["email"], subject, text, html_body)
    except Exception:
        log.exception("failed-render email failed for %s", data.get("jobId"))


# --- runner ---------------------------------------------------------------------------------------------------------
JOBS = {"analyse": (analyse_job, "analysis_failed"), "preview": (preview_job, None), "render": (render_job, "render_failed")}


def processor(queue):
    fn, code = JOBS[queue]

    async def process(job, token):
        try:
            return await asyncio.to_thread(fn, job.data)
        except Exception as e:
            log.exception("%s %s failed", queue, job.data.get("jobId"))
            if code:
                detail = "".join(traceback.format_exception_only(e)).strip()[:500]
                last = job.attemptsMade + 1 >= (job.opts.get("attempts") or 1)
                update(job.data["jobId"], status="failed" if last else ("analysing" if queue == "analyse" else "rendering"),
                       stage=None if last else "retrying", error_code=code, error_detail=detail)
                if last and queue == "render":
                    refunded = release_reel(job.data["jobId"])  # a failed render is never charged
                    failed_email(job.data, refunded)
            raise
    return process


def redis_connection():
    """REDIS_URL, verified with REDIS_CA_CERT when the server uses its own CA (DO Managed Valkey: ${valkey.CA_CERT})."""
    url = os.environ.get("REDIS_URL", "redis://127.0.0.1:6379")
    ca = os.environ.get("REDIS_CA_CERT", "")
    if not url.startswith("rediss://") or not ca or ca.startswith("${"):
        return url
    u = urllib.parse.urlparse(url)
    # Trust the system roots plus DO's project CA: the server cert may come from either.
    system = ssl.get_default_verify_paths().cafile or "/etc/ssl/certs/ca-certificates.crt"
    path = Path(tempfile.gettempdir()) / "musclit-redis-ca.pem"
    path.write_text((Path(system).read_text() if Path(system).exists() else "") + "\n" + ca)
    return {"host": u.hostname, "port": u.port or 6379, "username": urllib.parse.unquote(u.username or "") or None,
            "password": urllib.parse.unquote(u.password or "") or None, "ssl": True, "ssl_ca_certs": str(path), "ssl_cert_reqs": "required"}


async def run():
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for s in (signal.SIGINT, signal.SIGTERM):
        loop.add_signal_handler(s, stop.set)
    conn = redis_connection()
    queues = os.environ.get("WORKER_QUEUES", "analyse,preview,render").split(",")
    # CPU-bound: one job at a time per queue on each worker; scale with more workers (deploy stage 2/3).
    workers = [Worker(q, processor(q), {"connection": conn, "concurrency": 1, "lockDuration": 300_000}) for q in queues]
    log.info("listening on %s", ", ".join(queues))
    await stop.wait()
    await asyncio.gather(*(w.close() for w in workers))  # lets current jobs finish (rolling deploys)


def main():
    asyncio.run(run())


if __name__ == "__main__":
    main()
