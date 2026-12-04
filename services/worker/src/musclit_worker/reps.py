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


def rep_curve(L, ex, min_share=0.35):
    """The curve that marks reps for this exercise. Catalogue exercises use their tuned curve. For an AI-described
    exercise (D74), if the chosen curve barely moves next to the body point that moves most (under min_share of its
    travel) or shows no reps, the most-moving curve is used instead, so the Reel still pauses on real reps."""
    sig = signals(L)
    s = sig.get(ex["rep_signal"], sig["wrist_y"])
    if not ex.get("custom"):
        return s
    spread = {k: float(np.nanpercentile(v, 95) - np.nanpercentile(v, 5)) for k, v in sig.items()}
    best = max((k for k in spread if k != "top_wrist_y"), key=spread.get)
    mine = spread.get(ex["rep_signal"], spread["wrist_y"])
    if mine < min_share * spread[best] or not len(find_reps(s, ex["pause_at"])):
        return sig[best]
    return s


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


def rep_level(sig, pause_at, peaks):
    """How far along the rep the body is, per frame: 1 at each key point (the pause extreme), 0 at the opposite end,
    normalised rep by rep so a shallow rep still reaches 1. NaN before the first rep and after the last (setting up,
    racking), None when no reps were found."""
    n = len(sig)
    peaks = sorted({int(p) for p in peaks if 0 <= int(p) < n})
    if n == 0 or not peaks:
        return None
    s = savgol_filter(sig, min(15, n - (1 - n % 2)), 2) if n >= 7 else np.asarray(sig, float)
    x = s if pause_at == "max" else -s
    pts, prev = [], 0  # alternating valley, key point, valley, ...
    for p in peaks:
        pts += [prev + int(np.argmin(x[prev:p + 1])), p]
        prev = p
    pts.append(prev + int(np.argmin(x[prev:])))
    level = np.full(n, np.nan)
    for f0, f1 in zip(pts, pts[1:]):
        if f1 <= f0:
            continue
        lo, hi = min(x[f0], x[f1]), max(x[f0], x[f1])
        seg = np.clip((x[f0:f1 + 1] - lo) / max(hi - lo, 1e-9), 0, 1)
        level[f0:f1 + 1] = np.fmax(level[f0:f1 + 1], seg)
    level[peaks] = 1.0
    return level


def strength(level, peak=1.0, full=0.1, zero=0.5):
    """Overlay strength 0..1 for a muscle that works hardest at `peak` (a rep_level position, from the catalogue's
    peaks.yaml): full within `full` of it, off from `zero` away, smoothstep between. NaN (outside the reps) is off."""
    d = np.abs(np.asarray(level, float) - peak)
    t = np.clip((zero - d) / (zero - full), 0, 1)
    return np.nan_to_num(t * t * (3 - 2 * t), nan=0.0)


def activation(sig, pause_at, peaks, start=0.5, full=0.9):
    """Strength of a muscle that peaks at the key point (the default timing): full near it, off at the other end of
    the rep. With no reps found the overlay stays fully on, as before."""
    level = rep_level(sig, pause_at, peaks)
    if level is None:
        return np.ones(len(sig))
    return strength(level, 1.0, 1 - full, 1 - start)
