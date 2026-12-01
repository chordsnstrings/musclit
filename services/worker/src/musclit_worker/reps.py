"""Body-point signals and rep detection."""
import numpy as np
from scipy.signal import find_peaks, savgol_filter


def signals(L):
    y = L[..., 1]
    sh = (y[:, 11] + y[:, 12]) / 2
    return {"shoulder_y": sh, "elbow_y": (y[:, 13] + y[:, 14]) / 2, "wrist_y": (y[:, 15] + y[:, 16]) / 2,
            "hip_y": (y[:, 23] + y[:, 24]) / 2, "knee_y": (y[:, 25] + y[:, 26]) / 2,
            "shoulder_minus_wrist": sh - (y[:, 15] + y[:, 16]) / 2,
            "top_wrist_y": np.minimum(y[:, 15], y[:, 16])}  # one-arm lifts: follow the working arm


def find_reps(sig, pause_at, fps=30.0, valid=None):
    """Frames of the 'pause' extreme of each rep (e.g. lockout or bottom). Frames where valid is False
    (foreshortened, overlay off) are never chosen."""
    n = len(sig)
    s = savgol_filter(sig, min(15, n - (1 - n % 2)), 2) if n >= 7 else sig
    x = -s if pause_at == "min" else s
    rng = np.percentile(s, 95) - np.percentile(s, 5)
    if rng <= 1e-6:
        return np.array([], int)
    pad = int(0.3 * fps)  # lets a rep that peaks in the last (or first) frames count
    xp = np.concatenate([np.full(pad, x.min()), x, np.full(pad, x.min())])
    peaks, _ = find_peaks(xp, prominence=0.35 * rng, distance=max(1, int(0.6 * fps)))
    peaks = np.clip(peaks - pad, 0, n - 1)
    if valid is not None:
        peaks = peaks[valid[peaks]]
    return peaks


def choose_pauses(ai_pauses, peaks, fps=30.0, max_n=3, tol_s=0.6):
    """Snap the plan's pause frames to real rep extremes; fall back to first / middle / last rep.
    Never pause in the last half second (the end card follows)."""
    peaks = [p for p in peaks]
    if not peaks:
        return []
    snapped = []
    for p in ai_pauses:
        q = min(peaks, key=lambda k: abs(k - p))
        if abs(q - p) <= tol_s * fps * 3:  # generous: the contact sheet only shows every few frames
            snapped.append(int(q))
    snapped = sorted(set(snapped))
    if not snapped:
        idx = sorted({0, len(peaks) // 2, len(peaks) - 1})
        snapped = [int(peaks[i]) for i in idx]
    return snapped[:max_n]


def activation(sig, pause_at, peaks, start=0.5, full=0.9):
    """How hard the working muscles are working, 0..1 per frame, for the overlay's strength during playback.

    1 at each rep's key point (the pause extreme: where the catalogue says the muscle works hardest), 0 at the
    opposite end of the rep, eased so the red appears on the way into the key point and fades on the way out.
    Normalised rep by rep, so a shallow rep still reaches full. Frames before the first rep and after the last stay
    off. With no reps found the overlay stays fully on, as before."""
    n = len(sig)
    peaks = sorted({int(p) for p in peaks if 0 <= int(p) < n})
    if n == 0 or not peaks:
        return np.ones(n)
    s = savgol_filter(sig, min(15, n - (1 - n % 2)), 2) if n >= 7 else np.asarray(sig, float)
    x = s if pause_at == "max" else -s
    pts, prev = [], 0  # alternating valley, key point, valley, ...
    for p in peaks:
        pts += [prev + int(np.argmin(x[prev:p + 1])), p]
        prev = p
    pts.append(prev + int(np.argmin(x[prev:])))
    level = np.zeros(n)
    for f0, f1 in zip(pts, pts[1:]):
        if f1 <= f0:
            continue
        lo, hi = min(x[f0], x[f1]), max(x[f0], x[f1])
        seg = np.clip((x[f0:f1 + 1] - lo) / max(hi - lo, 1e-9), 0, 1)
        level[f0:f1 + 1] = np.maximum(level[f0:f1 + 1], seg)
    t = np.clip((level - start) / (full - start), 0, 1)
    out = t * t * (3 - 2 * t)  # smoothstep: no hard edges
    out[peaks] = 1.0
    return out
