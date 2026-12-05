"""Sample Reels for the marketing site (D62), made by Musclit's real pipeline from licensed clips.

  services/worker/.venv/bin/python scripts/media/site_samples.py CLIP EXERCISE [--style clean_lab] [--hero | --spin]

Writes apps/web/public/samples/ex/EXERCISE.mp4 (540x960, silent, small) and, with --hero, samples/hero.mp4 + hero.jpg
and the before/after pair (samples/before.jpg, samples/after.jpg) at the first pause. With --spin it writes only
samples/spin.mp4 + spin.jpg: the 3D turn-around (D79) with a moment of playback either side. Every output must be listed in
media/LICENSES.csv against the clip's source (the footage itself is never altered, only drawn on).
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services/worker/src"))
from musclit_worker import pipeline  # noqa: E402
from musclit_worker.render import Composer, load_yaml, preview, render  # noqa: E402

PUBLIC = ROOT / "apps/web/public/samples"


def ff(*args):
    subprocess.run(["ffmpeg", "-v", "error", "-y", *map(str, args)], check=True)


def frame_at(video, f):
    cap = cv2.VideoCapture(str(video))
    cap.set(cv2.CAP_PROP_POS_FRAMES, f)
    ok, img = cap.read()
    cap.release()
    if not ok:
        raise SystemExit(f"couldn't read frame {f} of {video}")
    return img


def main():
    a = argparse.ArgumentParser()
    a.add_argument("clip"); a.add_argument("exercise")
    a.add_argument("--style", default="clean_lab"); a.add_argument("--hero", action="store_true")
    a.add_argument("--spin", action="store_true", help="the 3D turn-around sample only (samples/spin.mp4)")
    a.add_argument("--body", choices=["male", "female"], help="3D body (the AI plan picks it in the app)")
    a.add_argument("--max-s", type=float, default=18.0, help="trim the web copy to this many seconds")
    args = a.parse_args()
    work = ROOT / "services/worker/out_site" / args.exercise
    work.mkdir(parents=True, exist_ok=True)

    analysis = pipeline.analyse(args.clip, work)
    print("qc", json.dumps(analysis["qc"])[:300])
    # The catalogue plan (what trainers get without the AI step, D45): exact muscles and roles for the exercise.
    plan = pipeline.catalogue_plan(work, load_yaml("packages/catalogue/catalogue.yaml"), args.exercise, analysis["geometry"])
    if args.body:
        plan = plan.model_copy(update={"body": args.body})
    (work / "plan.json").write_text(plan.model_dump_json(indent=1))
    reel = work / f"reel_{args.style}.mp4"
    res = render(work, plan, args.style, str(reel), spin=args.spin)
    print("render", {k: res[k] for k in res if k in ("seconds", "frames", "reps", "pauses", "overlap_violations", "spin")})
    if args.spin:
        if not res["spin"].get("shown"):
            raise SystemExit("no 3D turn-around in this clip (whole body not in shot at a pause?)")
        from musclit_worker.body3d import N_FRAMES
        fps, at = 30.0, res["spin"]["out"]
        t0 = max(0, at - 75) / fps  # the end of the playback and the pause before it
        ff("-ss", f"{t0:.3f}", "-i", reel, "-t", f"{(at + N_FRAMES + 30) / fps - t0:.3f}", "-an", "-vf",
           "scale=720:1280:flags=lanczos", "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p",
           "-movflags", "+faststart", PUBLIC / "spin.mp4")
        cv2.imwrite(str(PUBLIC / "spin.jpg"), cv2.resize(frame_at(reel, at + 95), (720, 1280), interpolation=cv2.INTER_AREA),
                    [cv2.IMWRITE_JPEG_QUALITY, 80])  # mid-turn, on the backdrop
        for p in (PUBLIC / "spin.mp4", PUBLIC / "spin.jpg"):
            print(p.relative_to(ROOT), f"{p.stat().st_size / 1e6:.2f} MB")
        return

    (PUBLIC / "ex").mkdir(parents=True, exist_ok=True)
    ff("-i", reel, "-t", args.max_s, "-an", "-vf", "scale=540:960:flags=lanczos", "-c:v", "libx264", "-preset", "slow",
       "-crf", "30", "-pix_fmt", "yuv420p", "-movflags", "+faststart", PUBLIC / "ex" / f"{args.exercise}.mp4")
    if not args.hero:
        return
    ff("-i", reel, "-t", args.max_s, "-an", "-vf", "scale=720:1280:flags=lanczos", "-c:v", "libx264", "-preset", "slow",
       "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", PUBLIC / "hero.mp4")

    # Before/after at the first pause: the raw frame, and the same frame as the Reel shows it while paused.
    comp = Composer(work, plan, args.style)
    f = int(comp.pauses[0]) if len(comp.pauses) else analysis["frames"] // 2
    raw = frame_at(work / "normalized.mp4", f)
    paths = preview(work, plan, [args.style], raw, f, work / "preview")
    after = cv2.imread(paths[args.style])
    before = cv2.resize(raw, (after.shape[1], after.shape[0]), interpolation=cv2.INTER_AREA)
    cv2.imwrite(str(PUBLIC / "before.jpg"), before, [cv2.IMWRITE_JPEG_QUALITY, 82])
    cv2.imwrite(str(PUBLIC / "after.jpg"), after, [cv2.IMWRITE_JPEG_QUALITY, 82])
    cv2.imwrite(str(PUBLIC / "hero.jpg"), after, [cv2.IMWRITE_JPEG_QUALITY, 80])
    for p in [PUBLIC / "hero.mp4", PUBLIC / "hero.jpg", PUBLIC / "before.jpg", PUBLIC / "after.jpg", PUBLIC / "ex" / f"{args.exercise}.mp4"]:
        print(p.relative_to(ROOT), f"{p.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
