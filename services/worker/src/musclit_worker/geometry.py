"""Camera view and foreshortening from body points: the basis of the wrong-angle guard.

Measured on the fixtures (docs/spike-results.md):
- foreshortening = 2D torso length / 3D torso length (MediaPipe z is roughly in x units).
  Upright bodies: 0.84-1.0. A push-up filmed head-on: 0.05-0.24. Below 0.5 the 2D templates are wrong.
- side view: the two shoulders differ a lot in depth (|z_L - z_R| / torso: front 0.07, side 1.6).
- front vs back: in a front view the person's left shoulder appears on the image right.
"""
import numpy as np

from .templates import clip_geometry

FORE_MIN = 0.5         # below this a frame is too foreshortened for overlays
SIDE_DEPTH = 0.8       # shoulder depth gap / torso length above this = side view
MIN_RUN = 8            # ignore on/off flickers shorter than this many frames


def _runs_filter(mask, min_run=MIN_RUN):
    """Remove True/False runs shorter than min_run (stops overlays flickering on and off)."""
    m = mask.copy()
    for val in (True, False):
        i = 0
        while i < len(m):
            j = i
            while j < len(m) and m[j] == m[i]:
                j += 1
            if m[i] == val and (j - i) < min_run and i > 0 and j < len(m):
                m[i:j] = not val
            i = j
    return m


def analyse(L, W, H):
    S, Hm = (L[:, 11] + L[:, 12]) / 2, (L[:, 23] + L[:, 24]) / 2
    d = Hm - S
    dx, dy, dz = d[:, 0] * W, d[:, 1] * H, d[:, 2] * W
    tl = np.hypot(dx, dy)
    fore = tl / np.sqrt(dx ** 2 + dy ** 2 + dz ** 2 + 1e-9)
    ok = _runs_filter(fore >= FORE_MIN)
    use = ok if ok.mean() > 0.1 else np.ones_like(ok)
    depth_gap = np.abs(L[:, 11, 2] - L[:, 12, 2]) * W / (tl + 1e-9)
    side = float(np.median(depth_gap[use])) > SIDE_DEPTH
    left_on_right = float((L[use, 11, 0] > L[use, 12, 0]).mean())
    nose = float(np.median(L[use, 0, 3]))
    if side:
        view = "side"
    else:
        view = "front" if (left_on_right >= 0.5 and nose >= 0.5) else "back"  # back view: untested (no fixture yet)
    cg = clip_geometry(L)
    return {"view": view, "facing": cg["facing"], "near": cg["near"],
            "camera_angle": ("side_right" if cg["facing"] > 0 else "side_left") if side else view,
            "overlay_ok": ok, "foreshortened_share": round(float(1 - ok.mean()), 3),
            "metrics": {"fore_median": round(float(np.median(fore)), 3),
                        "shoulder_depth_gap": round(float(np.median(depth_gap[use])), 3),
                        "left_on_right": round(left_on_right, 3), "nose_vis": round(nose, 3)}}


def overlay_alpha(ok, ramp=6):
    """Per-frame overlay strength 0..1, fading in and out over `ramp` frames instead of popping."""
    k = np.ones(2 * ramp + 1) / (2 * ramp + 1)
    return np.clip(np.convolve(ok.astype(float), k, mode="same") * 1.0, 0, 1) * ok


def far_arm_share(L, peaks, gap=0.2):
    """One-arm lifts: share of reps whose working (higher) wrist is clearly farther from the camera than the other
    (MediaPipe z grows away from the camera). Measured on the snatch fixture: far-arm reps +0.4..+1.0, near-arm -0.7..-1.2."""
    if len(peaks) == 0:
        return 0.0
    far = 0
    for p in peaks:
        top, other = (15, 16) if L[p, 15, 1] < L[p, 16, 1] else (16, 15)
        far += (L[p, top, 2] - L[p, other, 2]) > gap
    return round(far / len(peaks), 3)
