"""Make the filming-guide photos from public-domain fixture footage (media/LICENSES.csv) into media/guide/photo-*.jpg.

Run with the worker venv after the fixtures exist (services/worker/fixtures/clips):
    services/worker/.venv/bin/python scripts/media/guide_photos.py
Real frames show the right and wrong angles; the edited "don't" variants (dark, sideways, shaky, cut off) are made from
the front-on "do" frame, the same way the spec's original guide edited one photo per mistake.
"""
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CLIPS = ROOT / "services/worker/fixtures/clips"
OUT = ROOT / "media/guide"
W, H = 720, 1280

FRAMES = {  # name: (clip, frame at 30 fps, what it shows)
    "photo-do-front": ("kb_press", 60, "Front-on, whole body with room above, phone upright and steady"),
    "photo-do-side": ("kb_snatch", 400, "Side-on for hinges: swings, snatches, deadlifts"),
    "photo-do-snatch-near": ("kb_snatch", 1030, "Snatch side-on, working arm nearest the camera, room above the bell"),
    "photo-dont-floor-camera": ("deadlift_lowcam", 420, "Phone on the floor, plates in the way"),
    "photo-dont-headroom": ("kb_snatch", 52, "The weight leaves the top of the frame"),
}


def grab(clip, f):
    cap = cv2.VideoCapture(str(CLIPS / f"{clip}.mp4"))
    cap.set(cv2.CAP_PROP_POS_FRAMES, f)
    ok, fr = cap.read()
    if not ok:
        raise RuntimeError(f"{clip}@{f}")
    s = min(W / fr.shape[1], H / fr.shape[0])
    fr = cv2.resize(fr, (int(fr.shape[1] * s), int(fr.shape[0] * s)), interpolation=cv2.INTER_AREA)
    out = np.zeros((H, W, 3), np.uint8)
    y, x = (H - fr.shape[0]) // 2, (W - fr.shape[1]) // 2
    out[y:y + fr.shape[0], x:x + fr.shape[1]] = fr
    return out


def edits(do):
    rng = np.random.default_rng(7)
    dark = np.clip(do.astype(np.float32) * 0.28 + rng.normal(0, 4, do.shape), 0, 255).astype(np.uint8)
    rot = cv2.rotate(do, cv2.ROTATE_90_CLOCKWISE)
    s = W / rot.shape[1]
    rot = cv2.resize(rot, (W, int(rot.shape[0] * s)), interpolation=cv2.INTER_AREA)
    sideways = np.zeros_like(do)
    sideways[(H - rot.shape[0]) // 2:(H - rot.shape[0]) // 2 + rot.shape[0]] = rot
    k = np.zeros((41, 41), np.float32)
    cv2.line(k, (4, 30), (36, 10), 1.0, 2)
    shaky = cv2.filter2D(do, -1, k / k.sum())
    top = do[: int(H * 0.52)]
    cut = cv2.resize(top, (int(W * H / top.shape[0]), H), interpolation=cv2.INTER_LINEAR)
    x0 = (cut.shape[1] - W) // 2
    cutoff = cut[:, x0:x0 + W]
    return {"photo-dont-dark": (dark, "Too dark"), "photo-dont-sideways": (sideways, "Filmed sideways"),
            "photo-dont-shaky": (shaky, "Camera moving"), "photo-dont-cutoff": (cutoff, "Body cut off")}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    made = {}
    for name, (clip, f, what) in FRAMES.items():
        made[name] = (grab(clip, f), what)
    made.update(edits(made["photo-do-front"][0]))
    for name, (img, _) in made.items():
        cv2.imwrite(str(OUT / f"{name}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    print("\n".join(f"media/guide/{n}.jpg  {w}" for n, (_, w) in made.items()))


if __name__ == "__main__":
    main()
