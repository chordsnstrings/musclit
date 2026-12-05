"""Composite rendered overlay frames on the clip, hidden wherever something is in front of the person
(a plate, a bar, a bench): MediaPipe's person mask, widened only slightly so nothing spills past the outline when the fit runs a little off.
Usage: comp.py CLIP anim.json FRAMES_DIR OUT.mp4 [--start S] [--no-mask]"""
import argparse, json, subprocess
from pathlib import Path
import cv2, numpy as np

ap = argparse.ArgumentParser()
ap.add_argument("clip"); ap.add_argument("anim"); ap.add_argument("frames"); ap.add_argument("out")
ap.add_argument("--start", type=float, default=0); ap.add_argument("--no-mask", action="store_true")
args = ap.parse_args()
a = json.load(open(args.anim)); W, H, fps = a["width"], a["height"], a["fps"]
frames = sorted(Path(args.frames).glob("*.png"))
T = len(frames)

masks = None
if not args.no_mask:
    cache = Path(args.anim).with_suffix(".masks.npz")
    if cache.exists():
        masks = np.load(cache)["m"]
    else:
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision
        opts = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path="/home/user/musclit/services/worker/models/pose_landmarker_heavy.task"),
                                            running_mode=vision.RunningMode.VIDEO, num_poses=1, output_segmentation_masks=True)
        cap = cv2.VideoCapture(args.clip); cap.set(cv2.CAP_PROP_POS_MSEC, args.start * 1000)
        out = []
        with vision.PoseLandmarker.create_from_options(opts) as det:
            for k in range(T):
                ok, fr = cap.read()
                if not ok: break
                res = det.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)), int(k * 1000 / fps))
                m = res.segmentation_masks[0].numpy_view()[..., 0] if res.segmentation_masks else np.ones(fr.shape[:2], np.float32)
                out.append((cv2.resize(m, (W, H)) * 255).astype(np.uint8))
        masks = np.array(out); np.savez_compressed(cache, m=masks)

cap = cv2.VideoCapture(args.clip); cap.set(cv2.CAP_PROP_POS_MSEC, args.start * 1000)
enc = subprocess.Popen(["ffmpeg", "-nostdin", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(fps),
                        "-i", "-", "-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", args.out], stdin=subprocess.PIPE)
r = max(2, int(0.006 * W)); ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1))
for k, f in enumerate(frames):
    ok, fr = cap.read()
    if not ok: break
    base = cv2.resize(fr, (W, H), interpolation=cv2.INTER_AREA if fr.shape[1] > W else cv2.INTER_LANCZOS4).astype(np.float32)
    ov = cv2.imread(str(f), cv2.IMREAD_UNCHANGED).astype(np.float32)
    al = ov[..., 3:4] / 255
    if masks is not None and k < len(masks):
        m = cv2.dilate(masks[k], ker)
        m = cv2.GaussianBlur(m, (0, 0), r * 1.2).astype(np.float32) / 255
        al = al * m[..., None]
    out = base * (1 - al) + ov[..., :3] * al
    enc.stdin.write(np.clip(out, 0, 255).astype(np.uint8).tobytes())
enc.stdin.close(); enc.wait()
print("wrote", args.out, T)
