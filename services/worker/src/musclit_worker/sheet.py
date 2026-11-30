"""Inputs for the AI plan: a 7x4 contact sheet with frame numbers, and the body-point motion curves."""
import cv2
import numpy as np

from .reps import signals

CURVES = ["shoulder_y", "elbow_y", "wrist_y", "hip_y", "knee_y"]
COLORS = {"shoulder_y": (200, 120, 0), "elbow_y": (0, 160, 0), "wrist_y": (0, 0, 220), "hip_y": (160, 0, 160),
          "knee_y": (0, 140, 200)}


def contact_sheet(video, n_frames, out, cols=7, rows=4, tw=220):
    cap = cv2.VideoCapture(video)
    W, H = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    th = int(round(tw * H / W))
    idx = np.linspace(0, n_frames - 1, cols * rows).round().astype(int)
    want, tiles, i = set(idx.tolist()), {}, 0
    while i <= idx[-1]:
        ok, f = cap.read()
        if not ok:
            break
        if i in want:
            tiles[i] = cv2.resize(f, (tw, th), interpolation=cv2.INTER_AREA)
        i += 1
    sheet = np.zeros((rows * th, cols * tw, 3), np.uint8)
    for k, fi in enumerate(idx):
        r, c = divmod(k, cols)
        if fi in tiles:
            sheet[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = tiles[fi]
        for col, wgt in (((0, 0, 0), 4), ((255, 255, 255), 1)):
            cv2.putText(sheet, f"f{fi}", (c * tw + 6, r * th + 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, col, wgt, cv2.LINE_AA)
    cv2.imwrite(out, sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return idx.tolist()


def sheet_from_tiles(tiles, factor, out, cols=7, rows=4):
    """Contact sheet from tiles kept during pose tracking (no second decode). Labels use 30 fps frame numbers."""
    keys = sorted(tiles)[: cols * rows]
    th, tw = tiles[keys[0]].shape[:2]
    sheet = np.zeros((rows * th, cols * tw, 3), np.uint8)
    frames = []
    for k, i in enumerate(keys):
        r, c = divmod(k, cols)
        sheet[r * th:(r + 1) * th, c * tw:(c + 1) * tw] = tiles[i]
        fi = int(round(i * factor))
        frames.append(fi)
        for col, wgt in (((0, 0, 0), 4), ((255, 255, 255), 1)):
            cv2.putText(sheet, f"f{fi}", (c * tw + 6, r * th + 24), cv2.FONT_HERSHEY_SIMPLEX, 0.6, col, wgt, cv2.LINE_AA)
    cv2.imwrite(out, sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
    return frames


def curves(L, out_png, fps=30.0, n_points=60):
    sig = signals(L)
    T = len(L)
    Wc, Hc, m = 1200, 520, 50
    img = np.full((Hc, Wc, 3), 255, np.uint8)
    for s in range(0, T, int(fps)):
        x = m + int(s / max(1, T - 1) * (Wc - 2 * m))
        cv2.line(img, (x, Hc - m), (x, Hc - m + (10 if s % int(5 * fps) == 0 else 5)), (120, 120, 120), 1)
        if s % int(5 * fps) == 0:
            cv2.putText(img, f"f{s}", (x - 14, Hc - m + 28), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (80, 80, 80), 1, cv2.LINE_AA)
    text = {}
    for k, name in enumerate(CURVES):
        y = sig[name]
        pts = np.stack([m + np.arange(T) / max(1, T - 1) * (Wc - 2 * m), m + y * (Hc - 2 * m)], 1).astype(np.int32)
        cv2.polylines(img, [pts], False, COLORS[name], 2, cv2.LINE_AA)
        cv2.putText(img, name, (m + k * 200, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.6, COLORS[name], 2, cv2.LINE_AA)
        ds = np.interp(np.linspace(0, T - 1, n_points), np.arange(T), y)
        text[name] = [int(round(v * 100)) for v in ds]
    cv2.putText(img, "image y (top of frame = up)", (Wc - 330, Hc - 8), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (80, 80, 80), 1)
    cv2.imwrite(out_png, img)
    return {"frames": T, "sample_every": round((T - 1) / (n_points - 1), 2), "unit": "% of frame height from top",
            "series": text}
