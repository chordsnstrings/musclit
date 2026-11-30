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
