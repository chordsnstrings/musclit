"""Make the filming-guide photos in media/guide/ (sources and licences: media/LICENSES.csv). Output: 900x1200 JPEG (3:4,
the shape the exercise cards show).

    services/worker/.venv/bin/python scripts/media/guide_photos.py [ORIG_DIR ...]

1. With ORIG_DIR(s) (where `unsplash.py fetch` / `pxhere.py fetch` saved the originals as orig/{id}.jpg), crop each chosen
   photo in CROPS to a 3:4 portrait centred on the lifter. Unsplash originals were fetched 2000 px wide (UNSPLASH_W=2000).
2. The edited "don't" variants (dark, sideways, shaky, cut off) are always rebuilt from photo-do-front.jpg, the same way
   the spec's original guide edited one photo per mistake.
3. If the public-domain fixture clips exist (services/worker/fixtures/clips), the side-on snatch frame is regrabbed: no
   licensed photo shows a one-arm kettlebell lockout side-on with the working arm nearest the camera.
"""
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
CLIPS = ROOT / "services/worker/fixtures/clips"
OUT = ROOT / "media/guide"
W, H = 900, 1200

# name: (source photo id, crop left, top and width as fractions of the original; height = width * 4/3, what it shows)
CROPS = {
    "photo-do-front": ("Hf-ThwxjjVI", 0, 0, 0.9375, "Overhead press front-on, head to feet, room above the hands"),
    "photo-do-side": ("8KMZoU5wO-I", 0, 0.1057, 1.0, "Kettlebell swing side-on, whole body and the bell"),
    "photo-dont-headroom": ("983480", 0.1625, 0.0792, 0.659, "Kettlebell overhead, the bell leaves the top of the frame"),
    "photo-dont-floor-camera": ("QWbdwqepuEw", 0, 0.111, 1.0, "Camera down by the floor, the plate hides the lifter"),
    "us-curl-front": ("csiIO25Oq1Y", 0, 0.0333, 1.0, "Curl front-on, evenly lit, both arms in view"),
    "us-bench-side": ("fGAgXh6QQEU", 0, 0.07, 1.0, "Bench press side-on at bench height, arm path and elbow"),
    "us-deadlift-side": ("VYTv0Bu1Idk", 0.1125, 0.2083, 0.825, "Deadlift side-on, lifter large in the frame"),
}
FRAMES = {  # name: (clip, frame at 30 fps, what it shows)
    "photo-do-snatch-near": ("kb_snatch", 1030, "Snatch side-on, working arm nearest the camera, room above the bell"),
}


def crop(img, x0, y0, wf):
    h0, w0 = img.shape[:2]
    x, y, w = round(x0 * w0), round(y0 * h0), round(wf * w0)
    h = round(w * 4 / 3)
    if x + w > w0 or y + h > h0:
        raise ValueError(f"crop {x},{y} {w}x{h} outside {w0}x{h0}")
    c = img[y:y + h, x:x + w]
    return cv2.resize(c, (W, H), interpolation=cv2.INTER_AREA if w >= W else cv2.INTER_CUBIC)


def grab(clip, f):
    """The whole portrait frame, fitted to the height; the sides are a blurred, darker copy so nothing is cut."""
    cap = cv2.VideoCapture(str(CLIPS / f"{clip}.mp4"))
    cap.set(cv2.CAP_PROP_POS_FRAMES, f)
    ok, fr = cap.read()
    if not ok:
        raise RuntimeError(f"{clip}@{f}")
    s = H / fr.shape[0]
    fg = cv2.resize(fr, (int(fr.shape[1] * s), H), interpolation=cv2.INTER_AREA)
    bs = max(W / fr.shape[1], H / fr.shape[0])
    bg = cv2.resize(fr, (int(fr.shape[1] * bs) + 1, int(fr.shape[0] * bs) + 1))
    by, bx = (bg.shape[0] - H) // 2, (bg.shape[1] - W) // 2
    out = (cv2.GaussianBlur(bg[by:by + H, bx:bx + W], (0, 0), 25) * 0.55).astype(np.uint8)
    x = (W - fg.shape[1]) // 2
    out[:, x:x + fg.shape[1]] = fg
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


def main(orig_dirs):
    OUT.mkdir(parents=True, exist_ok=True)
    made = {}
    for name, (pid, x0, y0, wf, what) in CROPS.items():
        src = next((Path(d) / f"{pid}.jpg" for d in orig_dirs if (Path(d) / f"{pid}.jpg").exists()), None)
        if src:
            made[name] = (crop(cv2.imread(str(src)), x0, y0, wf), what)
        elif orig_dirs:
            print(f"skip {name}: {pid}.jpg not in {orig_dirs}")
    for name, (clip, f, what) in FRAMES.items():
        if (CLIPS / f"{clip}.mp4").exists():
            made[name] = (grab(clip, f), what)
    do = made["photo-do-front"][0] if "photo-do-front" in made else cv2.imread(str(OUT / "photo-do-front.jpg"))
    made.update(edits(do))
    for name, (img, _) in made.items():
        cv2.imwrite(str(OUT / f"{name}.jpg"), img, [cv2.IMWRITE_JPEG_QUALITY, 85])
    print("\n".join(f"media/guide/{n}.jpg  {w}" for n, (_, w) in made.items()))


if __name__ == "__main__":
    main(sys.argv[1:])
