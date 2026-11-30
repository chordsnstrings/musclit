"""MediaPipe pose tracking plus the per-frame stats the quality check needs (one decode pass)."""
import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks.python import BaseOptions, vision
from scipy.signal import savgol_filter

KEY = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]


def _bbox(a, vis=0.3):
    m = a[:, 3] > vis
    pts = a[m, :2] if m.sum() >= 4 else a[:, :2]
    return pts.min(0), pts.max(0)


def _center(a):
    return a[[11, 12, 23, 24], :2].mean(0)


def track(video, model_path):
    cap = cv2.VideoCapture(video)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    W, H = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    sw, sh = 160, max(2, int(160 * H / W))
    opts = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=model_path),
                                        running_mode=vision.RunningMode.VIDEO, num_poses=2,
                                        min_pose_detection_confidence=0.5, min_pose_presence_confidence=0.5,
                                        min_tracking_confidence=0.5)
    lms, counts, l_person, l_frame, shifts = [], [], [], [], []
    prev_c, prev_small = None, None
    with vision.PoseLandmarker.create_from_options(opts) as det:
        i = 0
        while True:
            ok, bgr = cap.read()
            if not ok:
                break
            rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
            res = det.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), int(i * 1000 / fps))
            poses = [np.array([[p.x, p.y, p.z, p.visibility] for p in pl], np.float32) for pl in res.pose_landmarks]
            counts.append(len(poses))
            pick = None
            if poses:
                if prev_c is None:
                    pick = max(poses, key=lambda a: np.prod(_bbox(a)[1] - _bbox(a)[0]))
                else:
                    pick = min(poses, key=lambda a: np.linalg.norm(_center(a) - prev_c))
                prev_c = _center(pick)
            lms.append(pick if pick is not None else np.full((33, 4), np.nan, np.float32))
            gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
            l_frame.append(float(gray.mean()))
            small = cv2.resize(gray, (sw, sh), interpolation=cv2.INTER_AREA).astype(np.float32)
            if pick is not None:
                (x0, y0), (x1, y1) = _bbox(pick)
                X0, Y0 = int(np.clip(x0, 0, 1) * W), int(np.clip(y0, 0, 1) * H)
                X1, Y1 = int(np.clip(x1, 0, 1) * W), int(np.clip(y1, 0, 1) * H)
                l_person.append(float(gray[Y0:Y1, X0:X1].mean()) if (Y1 - Y0 > 4 and X1 - X0 > 4) else np.nan)
                pad = 0.08
                sx0, sy0 = int(max(0, x0 - pad) * sw), int(max(0, y0 - pad) * sh)
                sx1, sy1 = int(min(1, x1 + pad) * sw), int(min(1, y1 + pad) * sh)
                small[sy0:sy1, sx0:sx1] = small.mean()
            else:
                l_person.append(np.nan)
            if prev_small is not None:
                (dx, dy), _ = cv2.phaseCorrelate(prev_small, small)
                shifts.append(float(np.hypot(dx, dy)) * W / sw)
            prev_small = small
            i += 1
    L = np.stack(lms) if lms else np.zeros((0, 33, 4), np.float32)
    stats = {"fps": fps, "w": W, "h": H, "counts": np.array(counts), "luma_person": np.array(l_person),
             "luma_frame": np.array(l_frame), "shift_px": np.array(shifts)}
    return L, stats


def smooth(L, win=9):
    """Fill frames with no detection by interpolation, then zero-lag Savitzky-Golay smoothing (offline)."""
    T = len(L)
    Ls = L.copy()
    t = np.arange(T)
    valid = ~np.isnan(L[:, 0, 0])
    if valid.sum() < 2:
        return Ls
    for j in range(33):
        for c in range(4):
            Ls[:, j, c] = np.interp(t, t[valid], L[valid, j, c])
    if T >= win:
        Ls[..., :3] = savgol_filter(Ls[..., :3], win, 2, axis=0)
    return Ls
