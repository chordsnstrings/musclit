"""Style showcase images for the app (Welcome screen): Musclit's real renderer on a licensed still photo.

    services/worker/.venv/bin/python scripts/media/style_samples.py PHOTO EXERCISE_ID VIEW OUT_DIR [--x CENTER_FRAC]
    e.g. ... us/orig/F39NFcC7R-E.jpg lat_pulldown back apps/web/public/samples

The photo is cropped to 9:16 around --x (0-1, default the middle), turned into a 2-second still clip, analysed with the
normal pipeline (pose, geometry), planned from the catalogue, and drawn paused in every style. Log the output files in
media/LICENSES.csv with the photo's licence and photographer (they are edits of that photo).
"""
import argparse
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services/worker/src"))
from musclit_worker import pipeline  # noqa: E402
from musclit_worker.render import Composer, load_yaml  # noqa: E402

W, H = 1080, 1920


def still_clip(photo, x_frac, out_dir):
    img = cv2.imread(str(photo))
    h, w = img.shape[:2]
    cw = min(w, int(h * 9 / 16))
    x0 = int(min(max(0, x_frac * w - cw / 2), w - cw))
    crop = cv2.resize(img[:, x0:x0 + cw], (W, H), interpolation=cv2.INTER_CUBIC)
    still = out_dir / "still.png"
    cv2.imwrite(str(still), crop)
    clip = out_dir / "still.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-i", str(still), "-t", "2", "-r", "30",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", str(clip)], check=True)
    return still, clip


def main():
    a = argparse.ArgumentParser()
    a.add_argument("photo"); a.add_argument("exercise"); a.add_argument("view", choices=["back", "front", "side"])
    a.add_argument("out"); a.add_argument("--x", type=float, default=0.5); a.add_argument("--styles", default="")
    args = a.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        work = Path(td)
        still, clip = still_clip(args.photo, args.x, work)
        analysis = pipeline.analyse(str(clip), work)
        geo = analysis["geometry"]
        if geo["view"] != args.view:  # a still has no motion to go on; we know the angle we photographed
            print(f"geometry says {geo['view']}, using {args.view}")
            geo["view"] = args.view
            geo["camera_angle"] = args.view if args.view != "side" else geo.get("camera_angle", "side_left")
            (work / "analysis.json").write_text(json.dumps(analysis))
        cat = load_yaml("packages/catalogue/catalogue.yaml")
        plan = pipeline.catalogue_plan(work, cat, args.exercise, geo)
        f = analysis["frames"] // 2
        frame = cv2.imread(str(still))
        styles = args.styles.split(",") if args.styles else sorted(p.parent.name for p in (ROOT / "packages/styles").glob("*/style.yaml"))
        for sid in styles:
            comp = Composer(work, plan, sid)
            comp.reps_total, comp.peaks = 4, np.array([f - 2, f, f + 2, f + 4])  # a still is one rep: show it as rep 2 of 4
            comp.render_cards()
            img = comp.compose(frame, f, "hold", comp.focus_seq[0])
            p = out / f"{sid}.jpg"
            cv2.imwrite(str(p), cv2.resize(img, (540, 960), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 82])
            print(p, comp.log["card_slots"], "overlap_violations", comp.log["overlap_violations"])


if __name__ == "__main__":
    main()
