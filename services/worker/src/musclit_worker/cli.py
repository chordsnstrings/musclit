"""musclit prep | analyse | plan | review | render  (local CLI for the worker pipeline)."""
import argparse
import json
import resource
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np

from . import geometry, media, pose, qc, sheet
from .plan import Plan, ai_plan
from .render import load_yaml, render
from .reps import find_reps, signals
from .review import review

MODELS = Path(__file__).resolve().parents[2] / "models"


def cpu_s():
    a, b = resource.getrusage(resource.RUSAGE_SELF), resource.getrusage(resource.RUSAGE_CHILDREN)
    return a.ru_utime + a.ru_stime + b.ru_utime + b.ru_stime


def cmd_prep(a):
    """Fixture prep only: trim, and crop a landscape clip to 9:16 around the person."""
    meta = media.probe(a.raw)
    crop = None
    if meta["w"] > meta["h"]:
        with tempfile.TemporaryDirectory() as td:
            tmp = f"{td}/t.mp4"
            media.normalize(a.raw, tmp, a.t0, a.t1)
            L, _, _ = pose.track(tmp, str(MODELS / "pose_landmarker_full.task"), media.probe(tmp))
        V = L[~np.isnan(L[:, 0, 0])]
        xs = V[..., 0][V[..., 3] > 0.5]
        x2, x98 = np.percentile(xs, 2), np.percentile(xs, 98)
        W, H = meta["w"], meta["h"]
        cw = int(H * 9 / 16) // 2 * 2
        cx = int((x2 + x98) / 2 * W)
        x = int(np.clip(cx - cw // 2, 0, W - cw))
        crop = (cw, H, x, 0)
        print(f"crop {crop}; person spans {(x98 - x2) * W:.0f}px of {cw}px")
    media.normalize(a.raw, a.out, a.t0, a.t1, crop)
    print(json.dumps(media.probe(a.out)))


def cmd_analyse(a):
    out = Path(a.outdir)
    out.mkdir(parents=True, exist_ok=True)
    c0, t0 = cpu_s(), time.time()
    meta = media.probe(a.video)
    norm = str(out / "normalized.mp4")
    norm_proc = media.normalize(a.video, norm, wait=False)  # runs alongside pose tracking
    L_s, st, tiles = pose.track(a.video, str(MODELS / f"pose_landmarker_{a.model}.task"), meta, sample_fps=a.fps)
    t_pose = time.time() - t0
    if norm_proc.wait() != 0:
        raise RuntimeError("normalise failed")
    t_norm = time.time() - t0
    cap = cv2.VideoCapture(norm)
    nw, nh, n30 = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    cap.release()
    L = pose.upsample(L_s, n30, 30 / a.fps)
    Ls = pose.smooth(L)
    report = qc.check(meta, L, st)
    geo = geometry.analyse(Ls, nw, nh)
    np.savez_compressed(out / "landmarks.npz", raw=L, smooth=Ls, counts=st["counts"], overlay_ok=geo.pop("overlay_ok"))
    frames = sheet.sheet_from_tiles(tiles, 30 / a.fps, str(out / "sheet.jpg"))
    curves = sheet.curves(Ls, str(out / "curves.png"))
    (out / "curves.json").write_text(json.dumps(curves))
    res = {"input": meta, "norm": {"w": nw, "h": nh, "frames": n30}, "frames": n30, "sheet_frames": frames,
           "qc": report, "geometry": geo, "stats": {"w": meta["w"], "h": meta["h"], "pose_fps": a.fps},
           "timing_s": {"pose": round(t_pose, 1), "normalize_done": round(t_norm, 1), "total": round(time.time() - t0, 1)},
           "cpu_s": round(cpu_s() - c0, 1), "pose_model": a.model}
    (out / "analysis.json").write_text(json.dumps(res, indent=1))
    print(json.dumps({k: res[k] for k in ("frames", "qc", "geometry", "timing_s", "cpu_s")}, indent=1))


def cmd_plan(a):
    plan, usage = ai_plan(a.outdir, load_yaml("packages/catalogue/catalogue.yaml"), a.model, picked=a.picked)
    Path(a.outdir, "plan.json").write_text(plan.model_dump_json(indent=1))
    print(plan.model_dump_json(indent=1), usage)


def cmd_review(a):
    out = Path(a.outdir)
    analysis = json.loads((out / "analysis.json").read_text())
    plan = Plan.model_validate_json(Path(a.plan or out / "plan.json").read_text())
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    geo = dict(analysis["geometry"])
    ex = cat["exercises"].get(plan.exercise_id)
    if ex and (ex.get("filming") or {}).get("one_arm"):
        Ls = np.load(out / "landmarks.npz")["smooth"]
        geo["far_arm_share"] = geometry.far_arm_share(Ls, find_reps(signals(Ls)[ex["rep_signal"]], ex["pause_at"]))
    res = review(analysis, plan, cat, load_yaml("packages/catalogue/templates.yaml"), geo, picked=a.picked)
    (out / "review.json").write_text(json.dumps(res, indent=1))
    print(json.dumps(res, indent=1))


def cmd_render(a):
    plan = Plan.model_validate_json(Path(a.plan).read_text())
    c0 = cpu_s()
    out = a.out or str(Path(a.outdir) / f"reel_{a.style}.mp4")
    res = render(a.outdir, plan, a.style, out, preset=a.preset)
    res["cpu_s"] = round(cpu_s() - c0, 1)
    Path(out).with_suffix(".json").write_text(json.dumps(res, indent=1))
    print(json.dumps(res, indent=1))


def main():
    p = argparse.ArgumentParser(prog="musclit")
    sp = p.add_subparsers(required=True)
    x = sp.add_parser("prep"); x.add_argument("raw"); x.add_argument("out")
    x.add_argument("--t0", type=float, default=0); x.add_argument("--t1", type=float); x.set_defaults(fn=cmd_prep)
    x = sp.add_parser("analyse"); x.add_argument("video"); x.add_argument("outdir")
    x.add_argument("--model", default="full", choices=["lite", "full", "heavy"])
    x.add_argument("--fps", type=int, default=15, choices=[10, 15, 30]); x.set_defaults(fn=cmd_analyse)
    x = sp.add_parser("plan"); x.add_argument("outdir"); x.add_argument("--model", default="claude-haiku-5-5"); x.add_argument("--picked")
    x.set_defaults(fn=cmd_plan)
    x = sp.add_parser("review"); x.add_argument("outdir"); x.add_argument("--plan"); x.add_argument("--picked")
    x.set_defaults(fn=cmd_review)
    x = sp.add_parser("render"); x.add_argument("outdir"); x.add_argument("--plan", required=True)
    x.add_argument("--style", default="clean_lab"); x.add_argument("--out")
    x.add_argument("--preset", default="veryfast"); x.set_defaults(fn=cmd_render)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
