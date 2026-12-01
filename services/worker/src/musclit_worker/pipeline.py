"""Reusable pipeline steps shared by the CLI and the queue worker."""
import json
import time
from pathlib import Path

import cv2
import numpy as np

from . import geometry, media, pose, qc, sheet
from .plan import Plan
from .render import load_yaml
from .reps import choose_pauses, find_reps, signals
from .review import review

MODELS = Path(__file__).resolve().parents[2] / "models"


def cpu_s():
    import resource
    a, b = resource.getrusage(resource.RUSAGE_SELF), resource.getrusage(resource.RUSAGE_CHILDREN)
    return a.ru_utime + a.ru_stime + b.ru_utime + b.ru_stime


def analyse(video, outdir, model="full", fps=15, on_stage=lambda stage, pct: None):
    """Probe, normalise and pose-track a clip; write analysis.json, landmarks, sheet and curves into outdir."""
    out = Path(outdir)
    out.mkdir(parents=True, exist_ok=True)
    c0, t0 = cpu_s(), time.time()
    meta = media.probe(video)
    on_stage("tracking", 15)
    norm = str(out / "normalized.mp4")
    norm_proc = media.normalize(video, norm, wait=False, hdr=meta["hdr"])  # runs alongside pose tracking
    L_s, st, tiles = pose.track(video, str(MODELS / f"pose_landmarker_{model}.task"), meta, sample_fps=fps)
    t_pose = time.time() - t0
    if norm_proc.wait() != 0:
        raise RuntimeError("normalise failed")
    t_norm = time.time() - t0
    on_stage("checking", 70)
    cap = cv2.VideoCapture(norm)
    nw, nh, n30 = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    cap.release()
    L = pose.upsample(L_s, n30, 30 / fps)
    Ls = pose.smooth(L)
    report = qc.check(meta, L, st)
    geo = geometry.analyse(Ls, nw, nh)
    np.savez_compressed(out / "landmarks.npz", raw=L, smooth=Ls, counts=st["counts"], overlay_ok=geo.pop("overlay_ok"))
    frames = sheet.sheet_from_tiles(tiles, 30 / fps, str(out / "sheet.jpg"))
    curves = sheet.curves(Ls, str(out / "curves.png"))
    (out / "curves.json").write_text(json.dumps(curves))
    res = {"input": meta, "norm": {"w": nw, "h": nh, "frames": n30}, "frames": n30, "sheet_frames": frames,
           "qc": report, "geometry": geo, "stats": {"w": meta["w"], "h": meta["h"], "pose_fps": fps},
           "timing_s": {"pose": round(t_pose, 1), "normalize_done": round(t_norm, 1), "total": round(time.time() - t0, 1)},
           "cpu_s": round(cpu_s() - c0, 1), "pose_model": model}
    (out / "analysis.json").write_text(json.dumps(res, indent=1))
    return res


def catalogue_plan(outdir, catalogue, picked, geo):
    """Plan without the AI call: trust the trainer's pick, take muscles from the catalogue, the angle from body points
    and pauses from rep detection. Used when no Claude key is configured (dev) or the AI call fails."""
    ex = catalogue["exercises"].get(picked or "")
    if ex is None:
        return Plan(is_fitness_clip=True, exercise_id="unknown", display_name="Exercise", camera_angle="front",
                    confidence=0.0, muscles=[], pause_frames=[], caption="", hashtags=[], source="catalogue")
    Ls = np.load(Path(outdir) / "landmarks.npz")["smooth"]
    peaks = find_reps(signals(Ls)[ex["rep_signal"]], ex["pause_at"])
    prim = [catalogue["muscles"][m["id"]]["short"].lower() for m in ex["muscles"] if m["role"] == "primary"]
    tag = "".join(w.capitalize() for w in ex["name"].replace("-", " ").split())
    return Plan(is_fitness_clip=True, exercise_id=picked, display_name=ex["name"], camera_angle=geo["camera_angle"],
                confidence=0.6, muscles=[{"id": m["id"], "role": m["role"], "cue": m["cue"]} for m in ex["muscles"]],
                pause_frames=choose_pauses([], peaks), source="catalogue",
                caption=f"{ex['name']}: see the {' and '.join(prim)} doing the work. Save this for your next session.",
                hashtags=[f"#{tag}", "#FormCheck", "#PersonalTrainer", f"#{ex['group'].replace(' ', '')}Day", "#StrengthTraining"])  # max 5


def review_job(outdir, analysis, plan, picked=None):
    """Pre-payment verdict (pass / warn / fail) with plain-English checks mapped to filming-guide rules."""
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    geo = dict(analysis["geometry"])
    ex = cat["exercises"].get(plan.exercise_id)
    if ex and (ex.get("filming") or {}).get("one_arm"):
        Ls = np.load(Path(outdir) / "landmarks.npz")["smooth"]
        geo["far_arm_share"] = geometry.far_arm_share(Ls, find_reps(signals(Ls)[ex["rep_signal"]], ex["pause_at"]))
    return review(analysis, plan, cat, load_yaml("packages/catalogue/templates.yaml"), geo, picked=picked)
