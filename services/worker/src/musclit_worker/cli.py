"""musclit prep | analyse | plan | render  (local CLI for the worker pipeline)."""
import argparse
import json
import resource
import tempfile
import time
from pathlib import Path

import numpy as np

from . import media, pose, qc, sheet
from .plan import Plan, ai_plan
from .render import load_yaml, render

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
            L, st = pose.track(tmp, str(MODELS / "pose_landmarker_full.task"))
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
    media.normalize(a.video, norm)
    t_norm = time.time() - t0
    L, st = pose.track(norm, str(MODELS / f"pose_landmarker_{a.model}.task"))
    t_pose = time.time() - t0 - t_norm
    Ls = pose.smooth(L)
    report = qc.check(meta, L, st)
    np.savez_compressed(out / "landmarks.npz", raw=L, smooth=Ls, counts=st["counts"])
    frames = sheet.contact_sheet(norm, len(Ls), str(out / "sheet.jpg"))
    curves = sheet.curves(Ls, str(out / "curves.png"))
    (out / "curves.json").write_text(json.dumps(curves))
    res = {"input": meta, "frames": len(Ls), "sheet_frames": frames, "qc": report,
           "stats": {"w": st["w"], "h": st["h"], "fps": st["fps"]},
           "timing_s": {"normalize": round(t_norm, 1), "pose": round(t_pose, 1), "total": round(time.time() - t0, 1)},
           "cpu_s": round(cpu_s() - c0, 1), "pose_model": a.model}
    (out / "analysis.json").write_text(json.dumps(res, indent=1))
    print(json.dumps({k: res[k] for k in ("frames", "qc", "timing_s", "cpu_s")}, indent=1))


def cmd_plan(a):
    plan, usage = ai_plan(a.outdir, load_yaml("packages/catalogue/catalogue.yaml"), a.model)
    Path(a.outdir, "plan.json").write_text(plan.model_dump_json(indent=1))
    print(plan.model_dump_json(indent=1), usage)


def cmd_render(a):
    plan = Plan.model_validate_json(Path(a.plan).read_text())
    c0 = cpu_s()
    out = a.out or str(Path(a.outdir) / f"reel_{a.style}.mp4")
    res = render(a.outdir, plan, a.style, out)
    res["cpu_s"] = round(cpu_s() - c0, 1)
    Path(out).with_suffix(".json").write_text(json.dumps(res, indent=1))
    print(json.dumps(res, indent=1))


def main():
    p = argparse.ArgumentParser(prog="musclit")
    sp = p.add_subparsers(required=True)
    x = sp.add_parser("prep"); x.add_argument("raw"); x.add_argument("out")
    x.add_argument("--t0", type=float, default=0); x.add_argument("--t1", type=float); x.set_defaults(fn=cmd_prep)
    x = sp.add_parser("analyse"); x.add_argument("video"); x.add_argument("outdir")
    x.add_argument("--model", default="full", choices=["full", "heavy"]); x.set_defaults(fn=cmd_analyse)
    x = sp.add_parser("plan"); x.add_argument("outdir"); x.add_argument("--model", default="claude-haiku-5-5")
    x.set_defaults(fn=cmd_plan)
    x = sp.add_parser("render"); x.add_argument("outdir"); x.add_argument("--plan", required=True)
    x.add_argument("--style", default="clean_lab"); x.add_argument("--out"); x.set_defaults(fn=cmd_render)
    a = p.parse_args()
    a.fn(a)


if __name__ == "__main__":
    main()
