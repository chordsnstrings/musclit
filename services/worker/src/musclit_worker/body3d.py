"""3D turn-around (D79). At the first pause where the whole body is in shot, the frame freezes, a 3D body fitted to the
trainer fades in on top as a hologram with glowing muscles, the camera circles it once, and the footage comes back.

The body is MakeHuman's base mesh (CC0), built at image build time by services/worker/body3d/build_body.py with skin
weights on 22 posed bones and a mask per catalogue muscle. Here: MediaPipe (heavy model, 2D + world points) on a short
window around the pause -> fixed bone lengths -> camera by PnP -> limbs re-anchored on the 2D points -> planted feet on
the floor -> one 3x4 transform per bone. cards/spin.cjs draws the frames with three.js in the card renderer's Chromium.
The orbit is a rigid turn of the real camera about the vertical axis through the body, so the first and last frames
line up exactly with the footage. The footage itself is never altered: everything is a layer on top of it.
"""
import json
import math
import os
import subprocess
import tempfile
import threading
from pathlib import Path

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as Rot
from scipy.spatial.transform import Slerp

WORKER = Path(__file__).resolve().parents[2]
ASSETS = WORKER / "body3d" / "assets"
CARDS = WORKER / "cards"
MODEL = WORKER / "models" / "pose_landmarker_heavy.task"
HALF = 36  # frames either side of the pause used for bone lengths and smoothing
FPS = 30
# Segment phases in frames at 30 fps: hologram builds on the frozen frame, backdrop fades in, one full turn,
# backdrop fades out, hologram fades. 4.5 s in all.
# Segment timing in frames (D79). Phases overlap so the move never stops and starts (owner: "make the movements
# better"): the card fades, a scan line sweeps up the trainer and leaves the hologram behind it, the backdrop fades in
# while the camera is already easing into its turn, and on the way back the hologram dissolves top-down into playback.
CARD_OUT = (0, 9)
WIPE_UP = (6, 36)
BG_IN = (35, 60)
ORBIT = (32, 150)
BG_OUT = (132, 150)
WIPE_DOWN = (150, 168)
N_FRAMES = WIPE_DOWN[1]
LEVEL = {"primary": 1.0, "secondary": 0.6, "assist": 0.3}
_NEED_VIS = [0, 11, 12, 23, 24]
_IN_FRAME = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]

nrm = lambda v: v / (np.linalg.norm(v) + 1e-9)  # noqa: E731
orth = lambda v, a: nrm(v - (v @ a) * a)  # noqa: E731


def cores() -> int:
    """CPUs this process may really use: the affinity mask, capped by a cgroup v2 quota (App Platform's 1 vCPU worker
    reports the host's cores to Node, and four software-WebGL pages on one core only add memory)."""
    n = len(os.sched_getaffinity(0))
    try:
        quota, period = Path("/sys/fs/cgroup/cpu.max").read_text().split()
        if quota != "max":
            n = min(n, max(1, math.ceil(int(quota) / int(period))))
    except (OSError, ValueError):
        pass
    return max(1, n)


def memory_gb() -> float:
    """This container's memory limit (cgroup v2), or the machine's memory when there is none."""
    try:
        v = Path("/sys/fs/cgroup/memory.max").read_text().strip()
        if v != "max":
            return int(v) / 2**30
    except (OSError, ValueError):
        pass
    return os.sysconf("SC_PAGE_SIZE") * os.sysconf("SC_PHYS_PAGES") / 2**30


def available():
    return MODEL.exists() and all((ASSETS / f"body_{g}.bin").exists() for g in ("male", "female"))


def ok_at(L, f, margin=0.01):
    """The whole body is in shot and clearly tracked around frame f (L: (N,33,4) normalised landmarks)."""
    win = L[max(0, f - 6):f + 7]
    if not len(win) or np.isnan(win[:, _IN_FRAME]).any():
        return False
    xy = np.median(win[:, _IN_FRAME, :2], axis=0)
    vis = np.median(win[..., 3], axis=0)
    feet = max(vis[27], vis[28]) > 0.5
    return bool((vis[_NEED_VIS] > 0.5).all() and feet and (xy > -margin).all() and (xy < 1 + margin).all())


def pick_frame(L, pauses):
    return next((int(p) for p in pauses if ok_at(L, int(p))), None)


# ---------------------------------------------------------------- landmarks and fit
def landmarks(video, f, W, H, n_frames):
    """MediaPipe 2D (pixels + visibility) and world points on frames f-HALF..f+HALF; also returns frame f (BGR)."""
    import mediapipe as mp
    from mediapipe.tasks.python import BaseOptions, vision
    k0 = max(0, f - HALF)
    n = min(n_frames, f + HALF + 1) - k0
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{k0 / FPS:.4f}", "-i", str(video), "-frames:v", str(n),
                            "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE, bufsize=W * H * 3 * 2)
    opts = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=str(MODEL)), running_mode=vision.RunningMode.VIDEO,
                                        num_poses=1, min_pose_detection_confidence=0.5, min_tracking_confidence=0.5)
    I2, IW, still = [], [], None
    with vision.PoseLandmarker.create_from_options(opts) as det:
        for i in range(n):
            buf = dec.stdout.read(W * H * 3)
            if len(buf) < W * H * 3:
                break
            rgb = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
            if k0 + i == f:
                still = cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
            res = det.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb), int(i * 1000 / FPS))
            if res.pose_landmarks:
                I2.append([[p.x * W, p.y * H, p.visibility] for p in res.pose_landmarks[0]])
                IW.append([[p.x, p.y, p.z] for p in res.pose_world_landmarks[0]])
            else:
                I2.append(np.full((33, 3), np.nan).tolist())
                IW.append(np.full((33, 3), np.nan).tolist())
    dec.stdout.close()
    dec.wait()
    return np.array(I2, float), np.array(IW, float), f - k0, still


def _fill_smooth(a, s):
    a = a.copy()
    flat = a.reshape(len(a), -1)
    for c in range(flat.shape[1]):
        v = flat[:, c]
        ok = ~np.isnan(v)
        if ok.sum() == 0:
            continue
        v[~ok] = np.interp(np.flatnonzero(~ok), np.flatnonzero(ok), v[ok])
        flat[:, c] = gaussian_filter1d(v, s) if s else v
    return flat.reshape(a.shape)


def _sstep(e0, e1, x):
    t = float(np.clip((x - e0) / (e1 - e0), 0, 1))
    return t * t * (3 - 2 * t)


def _frame(y, z):  # columns x, y, z with x = y × z
    y = nrm(y)
    z = orth(z, y)
    return np.c_[np.cross(y, z), y, z]


def _frame_x(y, x):
    y = nrm(y)
    x = orth(x, y)
    return np.c_[x, y, np.cross(x, y)]


def fit(I2, IW, W, H, meta, k, sym=(True, True)):
    """Bone transforms for window frame k. Returns {m: 22 x 12 floats (rest -> OpenCV camera), K, up (GL), J (33,3) GL,
    err (median reprojection px)}. sym = (arms, legs): give both sides one posture (see `symmetric`)."""
    T = len(I2)
    if np.isnan(I2[:, 0, 0]).all():
        raise ValueError("no person found")
    uv = _fill_smooth(I2[:, :, :2], 1.2)
    vis = _fill_smooth(I2[:, :, 2:], 2)[:, :, 0]
    Xw = _fill_smooth(IW, 1.5)
    med = lambda a, b: float(np.median(np.linalg.norm(Xw[:, a] - Xw[:, b], axis=1)))  # noqa: E731
    mid = lambda X, a, b: (X[..., a, :] + X[..., b, :]) / 2  # noqa: E731
    Lw = {"ua": (med(11, 13) + med(12, 14)) / 2, "fa": (med(13, 15) + med(14, 16)) / 2, "th": (med(23, 25) + med(24, 26)) / 2,
          "sh": (med(25, 27) + med(26, 28)) / 2, "torso": float(np.median(np.linalg.norm(mid(Xw, 11, 12) - mid(Xw, 23, 24), axis=1))),
          "shw": med(11, 12), "hipw": med(23, 24),
          "nose": float(np.median(np.linalg.norm(Xw[:, 0] - mid(Xw, 7, 8), axis=1)))}

    # camera: PnP per frame, focal length from a small grid search
    pnp = [11, 12, 23, 24, 13, 14, 25, 26, 15, 16, 27, 28, 0, 7, 8]

    def pnp_all(fl):
        K = np.array([[fl, 0, W / 2], [0, fl, H / 2], [0, 0, 1]])
        R, t, err, prev = [], [], [], None
        for i in range(T):
            sel = [j for j in pnp if vis[i, j] > 0.5]
            if len(sel) < 6:
                sel = pnp
            obj, img = Xw[i, sel].astype(np.float64), uv[i, sel].astype(np.float64)
            if prev is None:
                _, rv, tv = cv2.solvePnP(obj, img, K, None, flags=cv2.SOLVEPNP_SQPNP)
            else:
                _, rv, tv = cv2.solvePnP(obj, img, K, None, rvec=prev[0].copy(), tvec=prev[1].copy(), useExtrinsicGuess=True,
                                         flags=cv2.SOLVEPNP_ITERATIVE)
            prev = (rv, tv)
            pr, _ = cv2.projectPoints(obj, rv, tv, K, None)
            err.append(np.median(np.linalg.norm(pr[:, 0] - img, axis=1)))
            R.append(rv[:, 0])
            t.append(tv[:, 0])
        return K, np.array(R), np.array(t), float(np.median(err))

    K, rv, tv, err = min((pnp_all(m * max(W, H)) for m in (0.7, 0.85, 1.0, 1.2, 1.5, 2.0)), key=lambda r: r[3])
    rv, tv = gaussian_filter1d(rv, 2, axis=0), gaussian_filter1d(tv, 2, axis=0)
    Xc = np.einsum("tij,tkj->tki", Rot.from_rotvec(rv).as_matrix(), Xw) + tv[:, None, :]
    scale, Lw = calibrate(uv, vis, Xc, K[0, 0], Lw)
    Xc *= scale

    # re-anchor joints on their 2D rays at the fixed limb lengths
    Kinv = np.linalg.inv(K)
    ray = lambda i, j: Kinv @ np.array([uv[i, j, 0], uv[i, j, 1], 1.0])  # noqa: E731

    def anchor(i, parent, j, L, est):
        if vis[i, j] < 0.5:
            return parent + L * nrm(est - parent)
        d = ray(i, j)
        a, b, c = d @ d, -2 * d @ parent, parent @ parent - L * L
        disc = b * b - 4 * a * c
        if disc < 0:
            return parent + L * nrm((d @ parent) / a * d - parent)
        return min(((-b + s * np.sqrt(disc)) / (2 * a) * d for s in (1, -1)), key=lambda p: np.linalg.norm(p - est))

    def pick(cost, prefer, size):
        """Index of the best of the real solutions (local minima of cost near the lowest), preferring low `prefer`."""
        c = np.r_[np.inf, cost, np.inf]
        near = np.flatnonzero((cost <= c[:-2]) & (cost <= c[2:]) & (cost <= cost.min() + (0.02 * size) ** 2))
        return near[np.argmin(prefer[near])]

    def pair(i, a, b, width, z):
        """Points a and b on their rays, `width` apart, centred on MediaPipe's depth and as close to its split as fits."""
        es = np.linspace(-0.3, 0.3, 121)
        da, db = ray(i, a), ray(i, b)
        pa = da[None, :] * ((z.mean() + es) / da[2])[:, None]
        pb = db[None, :] * ((z.mean() - es) / db[2])[:, None]
        q = pick((np.linalg.norm(pa - pb, axis=1) - width) ** 2, np.abs(es - (z[0] - z[1]) / 2), width)
        return pa[q], pb[q]

    J = Xc.copy()
    chain = [((11, 13), "ua"), ((13, 15), "fa"), ((12, 14), "ua"), ((14, 16), "fa"), ((23, 25), "th"), ((25, 27), "sh"),
             ((24, 26), "th"), ((26, 28), "sh")]
    for i in range(T):
        # hips and shoulders: each pair at its real width (in a side view the far one's depth is otherwise a guess and
        # the far side drifts), then shoulders and head shifted together in depth to the torso's calibrated length
        J[i, 23], J[i, 24] = pair(i, 23, 24, Lw["hipw"], Xc[i, [23, 24], 2])
        hm = (J[i, 23] + J[i, 24]) / 2
        dz = np.linspace(-0.4, 0.4, 161)
        sh = [pair(i, 11, 12, Lw["shw"], Xc[i, [11, 12], 2] + z) for z in dz]
        cost = np.array([(np.linalg.norm((a + b) / 2 - hm) - Lw["torso"]) ** 2 for a, b in sh])
        q = pick(cost, np.abs(dz), Lw["torso"])
        J[i, 11], J[i, 12] = sh[q]
        for j in (0, 2, 5, 7, 8):
            d = ray(i, j)
            J[i, j] = d * ((Xc[i, j, 2] + dz[q]) / d[2])
        # head: ears in line with the spine (a neutral neck; MediaPipe flattens the face, which pushed the head well
        # forward), the nose in front of them at its own distance
        sm = (J[i, 11] + J[i, 12]) / 2
        ax, r = nrm(sm - hm), nrm(Kinv @ np.r_[(uv[i, 7] + uv[i, 8]) / 2, 1.0])
        b_, d_, e_ = r @ ax, r @ -sm, ax @ -sm
        if 1 - b_ * b_ > 1e-6:
            shift = ((b_ * e_ - d_) / (1 - b_ * b_)) * r[2] - (J[i, 7, 2] + J[i, 8, 2]) / 2
            for j in (7, 8):
                J[i, j] *= (J[i, j, 2] + shift) / J[i, j, 2]
        em = (J[i, 7] + J[i, 8]) / 2
        fwd = nrm(np.cross(J[i, 11] - J[i, 12], [0, -1.0, 0]))
        nose = anchor(i, em, 0, Lw["nose"], em + Lw["nose"] * fwd)
        for j in (2, 5):
            J[i, j] *= (J[i, j, 2] + nose[2] - J[i, 0, 2]) / J[i, j, 2]
        J[i, 0] = nose
        for (p, c), name in chain:
            J[i, c] = anchor(i, J[i, p], c, Lw[name], Xc[i, c])
        for p, kids in ((15, (17, 19, 21)), (16, (18, 20, 22)), (27, (29, 31)), (28, (30, 32))):
            J[i, list(kids)] = J[i, p] + (Xc[i, list(kids)] - Xc[i, p])

    # gravity: floor plane through the feet, unless it disagrees with a level phone by more than 25 degrees
    fp = J[:, 29:33].reshape(-1, 3)
    n_up = np.linalg.svd(fp - fp.mean(0))[2][2]
    n_up[0] = 0
    n_up = nrm(n_up)
    if n_up @ (mid(J, 11, 12) - mid(J, 27, 28)).mean(0) < 0:
        n_up = -n_up
    if n_up @ np.array([0, -1.0, 0]) < np.cos(np.radians(25)):
        n_up = np.array([0, -1.0, 0])
    # standing still on both feet, the centre of mass is over the feet: that gives gravity even when the phone is tilted
    # down and the feet are too few points for a floor plane (a tilt read as a lean made the body stand crooked)
    feet_still = all(np.ptp(np.percentile(uv[:, j, :], [5, 95], axis=0), axis=0).max() < 0.06 * H for j in (27, 28, 29, 30, 31, 32))
    if feet_still:
        com = 0.08 * J[:, 0] + 0.5 * (mid(J, 11, 12) + mid(J, 23, 24)) / 2 + 0.05 * (J[:, 13] + J[:, 14]) + \
            0.2 * (mid(J, 23, 24) + mid(J, 25, 26)) / 2 + 0.12 * (mid(J, 25, 26) + mid(J, 27, 28)) / 2
        g = (com - J[:, 27:33].mean(1)).mean(0)
        g[0] = 0
        g = nrm(g)
        if g @ np.array([0, -1.0, 0]) > np.cos(np.radians(35)):  # upright exercises only (not lying on a bench)
            n_up = g
    planted = {}
    for side, (hp, kn, an, he, to) in {"L": (23, 25, 27, 29, 31), "R": (24, 26, 28, 30, 32)}.items():
        move = np.ptp(np.percentile(uv[:, [an, he, to], :], [5, 95], axis=0), axis=0).max()
        if move > 0.06 * H:
            continue
        # a still foot stays where the leg chain puts it, held in place. Snapping it onto a guessed floor plane put the
        # ankle at the wrong depth when the phone was tilted, and the knees folded to make up the gap.
        for j in (he, to, an):
            J[:, j] = np.median(J[:, j], axis=0)
        planted[side] = True
        for i in range(T):
            d = ray(i, kn)
            pts = (J[i, kn, 2] / d[2] * np.linspace(0.8, 1.2, 81))[:, None] * d
            cost = (np.linalg.norm(pts - J[i, hp], axis=1) - Lw["th"]) ** 2 + (np.linalg.norm(pts - J[i, an], axis=1) - Lw["sh"]) ** 2
            # the 2D point often fits a knee bent forwards or backwards equally well: knees bend forwards (towards the toes)
            toes = nrm(J[i, to] - J[i, he])
            J[i, kn] = pts[pick(cost, -(pts - (J[i, hp] + J[i, an]) / 2) @ toes, Lw["th"])]
    J = gaussian_filter1d(J, 1.0, axis=0)

    Jk = symmetric(J[k], vis[max(0, k - 5):k + 6].mean(0), *sym, up=n_up)
    if sym[1] and planted:
        planted = {"L": True, "R": True}  # both feet share the trusted side's posture

    # bone frames: same recipe for the rest pose and the fitted pose
    RL = {int(a): np.array(v) for a, v in meta["landmarks"].items()}
    ref = {}

    def swing_fallback(y, R_t, r):
        d_rest, z_rest, _ = r
        d_cur = R_t.T @ nrm(y)
        ax = np.cross(d_rest, d_cur)
        s_ = np.linalg.norm(ax)
        if s_ < 1e-6:
            return R_t @ z_rest
        return R_t @ Rot.from_rotvec(ax / s_ * np.arctan2(s_, d_rest @ d_cur)).apply(z_rest)

    def frames(L, rest):
        F = {}
        mh, ms = (L[23] + L[24]) / 2, (L[11] + L[12]) / 2
        RP, RC = _frame_x(ms - mh, L[23] - L[24]), _frame_x(ms - mh, L[11] - L[12])
        F["P"], F["C"] = (mh, RP), (ms, RC)
        ears = (L[7] + L[8]) / 2
        F["HEAD"] = (ears, _frame_x(np.cross(L[0] - ears, L[7] - L[8]), L[7] - L[8]))
        for s, (sh, el, wr, ix, pk, hp, kn, an, he, to) in {"L": (11, 13, 15, 19, 17, 23, 25, 27, 29, 31),
                                                            "R": (12, 14, 16, 20, 18, 24, 26, 28, 30, 32)}.items():
            y = L[el] - L[sh]
            if rest:
                z = RC[:, 2]
            else:
                fore = L[wr] - L[el]
                perp = fore - (fore @ nrm(y)) * nrm(y)
                c = _sstep(0.3, 0.65, np.linalg.norm(perp) / (np.linalg.norm(fore) + 1e-9))
                z = c * nrm(perp) + (1 - c) * orth(swing_fallback(y, RC, ref[f"UA.{s}"]), nrm(y))
            RUA = _frame(y, z)
            F[f"UA.{s}"] = (L[sh], RUA)
            F[f"FA0.{s}"] = (L[el], _frame_x(L[wr] - L[el], RUA[:, 0]))
            F[f"FAH.{s}"] = (L[el], _frame_x(L[wr] - L[el], L[ix] - L[pk]))
            F[f"HAND.{s}"] = (L[wr], _frame_x((L[ix] + L[pk]) / 2 - L[wr], L[ix] - L[pk]))
            yt = L[kn] - L[hp]
            if rest:
                zt = RP[:, 2]
            else:
                shin = L[an] - L[kn]
                perp = shin - (shin @ nrm(yt)) * nrm(yt)
                c = _sstep(0.3, 0.65, np.linalg.norm(perp) / (np.linalg.norm(shin) + 1e-9))
                foot = orth(L[to] - L[he], nrm(yt))
                zt = c * (-nrm(perp)) + (1 - c) * nrm(0.5 * foot + 0.5 * orth(swing_fallback(yt, RP, ref[f"TH.{s}"]), nrm(yt)))
            RTH = _frame(yt, zt)
            F[f"TH.{s}"] = (L[hp], RTH)
            F[f"SH.{s}"] = (L[kn], _frame_x(L[an] - L[kn], RTH[:, 0]))
            if rest:
                F[f"FOOT.{s}"] = (L[an], _frame(np.array([0, 1.0, 0]), RP[:, 2]))
            elif planted.get(s):
                F[f"FOOT.{s}"] = (L[an], _frame(n_up, orth(L[to] - L[he], n_up)))
            else:
                fz = nrm(L[to] - L[he])
                F[f"FOOT.{s}"] = (L[an], _frame(orth(L[an] - L[he], fz), fz))
        return F

    rest_L = dict(RL)
    rest_L[29], rest_L[30] = RL[27] + [0, -0.06, -0.05], RL[28] + [0, -0.06, -0.05]
    rest_L[31], rest_L[32] = RL[27] + [0, -0.07, 0.17], RL[28] + [0, -0.07, 0.17]
    FR = frames(rest_L, True)
    for s in "LR":
        for name, tor in ((f"UA.{s}", "C"), (f"TH.{s}", "P")):
            Rr = FR[tor][1]
            ref[name] = (Rr.T @ FR[name][1][:, 1], Rr.T @ FR[name][1][:, 2], Rr)
    rl = lambda a, b: np.linalg.norm(rest_L[a] - rest_L[b])  # noqa: E731
    rest_len = {"ua": (rl(11, 13) + rl(12, 14)) / 2, "fa": (rl(13, 15) + rl(14, 16)) / 2, "th": (rl(23, 25) + rl(24, 26)) / 2,
                "sh": (rl(25, 27) + rl(26, 28)) / 2, "shw": rl(11, 12), "hipw": rl(23, 24),
                "torso": np.linalg.norm((rest_L[11] + rest_L[12]) / 2 - (rest_L[23] + rest_L[24]) / 2)}
    g = Lw["torso"] / rest_len["torso"]

    def xform(Ot, D, Or, Rr, s):
        A = D @ (Rr @ np.diag(s) @ Rr.T)
        return np.c_[A, Ot - A @ Or]

    Ft = frames({j: Jk[j] for j in range(33)}, False)
    delta = lambda name: Ft[name][1] @ FR[name][1].T  # noqa: E731
    M = {}
    wsh, whp = Lw["shw"] / rest_len["shw"], Lw["hipw"] / rest_len["hipw"]
    sl = Slerp([0, 1], Rot.from_matrix([delta("P"), delta("C")]))
    for name, t in (("P", 0), ("S25", .25), ("S50", .5), ("S75", .75), ("C", 1)):
        Or, Ot = (1 - t) * FR["P"][0] + t * FR["C"][0], (1 - t) * Ft["P"][0] + t * Ft["C"][0]
        sx = np.clip(((1 - t) * whp + t * wsh) / g, 0.85, 1.2) * g
        M[name] = xform(Ot, sl(t).as_matrix(), Or, FR["P"][1] if t < .5 else FR["C"][1], (sx, g, g))
    slh = Slerp([0, 1], Rot.from_matrix([delta("C"), delta("HEAD")]))
    for name, t in (("N1", .33), ("N2", .66), ("HEAD", 1)):
        Or, Ot = (1 - t) * FR["C"][0] + t * FR["HEAD"][0], (1 - t) * Ft["C"][0] + t * Ft["HEAD"][0]
        M[name] = xform(Ot, slh(t).as_matrix(), Or, FR["HEAD"][1], (g, g, g))
    for s in "LR":
        for name, seg in ((f"UA.{s}", "ua"), (f"FA0.{s}", "fa"), (f"TH.{s}", "th"), (f"SH.{s}", "sh")):
            M[name] = xform(Ft[name][0], delta(name), FR[name][0], FR[name][1], (g, Lw[seg] / rest_len[seg], g))
        D1 = Slerp([0, 1], Rot.from_matrix([delta(f"FA0.{s}"), delta(f"FAH.{s}")]))(0.8).as_matrix()
        M[f"FA1.{s}"] = xform(Ft[f"FA0.{s}"][0], D1, FR[f"FA0.{s}"][0], FR[f"FA0.{s}"][1], (g, Lw["fa"] / rest_len["fa"], g))
        for name, parent in ((f"HAND.{s}", f"FA1.{s}"), (f"FOOT.{s}", f"SH.{s}")):  # ride on the end of their limb
            Ot = M[parent][:, :3] @ FR[name][0] + M[parent][:, 3]
            M[name] = xform(Ot, delta(name), FR[name][0], FR[name][1], (g, g, g))
    gl = np.array([1, -1, -1.0])
    return {"m": [np.round(M[b], 5).ravel().tolist() for b in meta["bones"]], "K": K, "up": (n_up * gl).tolist(),
            "J": Jk * gl, "err": err}


def calibrate(uv, vis, Xc, fl, Lw):
    """Distance and limb lengths from what the clip shows (owner: "not really standing right like they should").
    MediaPipe's own 3D guess tends to bend straight limbs and get some lengths wrong (shins often 20% long). A limb pinned
    to its 2D points at a length longer than it ever looks can only fit by tilting towards or away from the camera, which
    bends knees and leans the body. A limb never looks longer than it is, so: (1) scale the distance (about the camera, so
    every 2D point stays put) until the most side-on limb group is at full length, then (2) cap each length at what its
    best views in the window show (90th percentile), allowing it to stay up to 20 degrees off side-on. Never shortened by
    more than 20%. Returns (scale, lengths)."""
    groups = {"ua": [(11, 13), (12, 14)], "fa": [(13, 15), (14, 16)], "th": [(23, 25), (24, 26)], "sh": [(25, 27), (26, 28)],
              "torso": [((11, 12), (23, 24))]}
    pt = lambda X, a: X[:, list(a)].mean(1) if isinstance(a, tuple) else X[:, a]  # noqa: E731
    seen = lambda a: (vis[:, list(a)].min(1) if isinstance(a, tuple) else vis[:, a]) > 0.5  # noqa: E731
    r90 = {}
    for name, segs in groups.items():
        rs = []
        for a, b in segs:
            ok = seen(a) & seen(b)
            if ok.sum() >= 5:
                z = (pt(Xc, a)[ok, 2] + pt(Xc, b)[ok, 2]) / 2
                rs.append(np.percentile(np.linalg.norm(pt(uv, a)[ok] - pt(uv, b)[ok], axis=1) * z / fl / Lw[name], 90))
        if rs:
            r90[name] = float(np.mean(rs))
    if not r90:
        return 1.0, Lw
    scale = float(np.clip(1 / max(r90.values()), 0.8, 1.3))
    out = dict(Lw)
    for name, r in r90.items():
        out[name] = Lw[name] * float(np.clip(r * scale / np.cos(np.radians(10)), 0.8, 1.0))
    return scale, out


ARM = {"root": (11, 12), "chain": [(13, 14), (15, 16)], "ends": [(17, 18), (19, 20), (21, 22)]}
LEG = {"root": (23, 24), "chain": [(25, 26), (27, 28)], "ends": [(29, 30), (31, 32)]}


def symmetric(J, vis, arms=True, legs=True, up=None):
    """One posture for both sides (D79, owner: "follow the best posture for both sides"). The side away from the camera is
    tracked worst and drifts, so for two-sided exercises the better-tracked limb (or the average of both when they are
    tracked about equally) is mirrored across the body's midline onto the other side. Limb lengths are kept. Skipped for
    one-arm (arms) and split-stance (legs) exercises, where the sides really differ. The mirror plane stands upright
    (`up`), through the shoulder line for arms and the hip line for legs. When both are two-sided, shoulders and hips
    are also squared to one level axis (no twist or tilt the clip can't really show)."""
    J0, J = J, J.copy()
    flat = lambda v: nrm(v - (v @ up) * up if up is not None else v)  # noqa: E731
    common = None
    if arms and legs and up is not None:
        common = nrm(flat(J[23] - J[24]) + flat(J[11] - J[12]))
        for a, b in ((11, 12), (23, 24)):
            m, w = (J[a] + J[b]) / 2, np.linalg.norm(J[a] - J[b]) / 2
            J[a], J[b] = m + w * common, m - w * common
    for on, part in ((arms, ARM), (legs, LEG)):
        if not on:
            continue
        (rl, rr), joints = part["root"], part["chain"] + part["ends"]
        ax = common if common is not None else flat(J[rl] - J[rr])
        refl = lambda v: v - 2 * (v @ ax) * ax  # noqa: E731
        offL = np.array([J0[a] - J0[rl] for a, _ in joints])
        offR = np.array([refl(J0[b] - J0[rr]) for _, b in joints])  # right side, mirrored into left-side terms
        vl, vr = vis[[a for a, _ in part["chain"]]].mean(), vis[[b for _, b in part["chain"]]].mean()
        t = 1.0 if vl - vr > 0.1 else 0.0 if vr - vl > 0.1 else 0.5
        off = t * offL + (1 - t) * offR
        # rebuild the chain at the original segment lengths, then hand / foot points relative to the last joint
        n_chain = len(part["chain"])
        for side, root, flip in ((0, rl, False), (1, rr, True)):
            prev_off, prev_pt = np.zeros(3), J[root]
            new = []
            for q in range(n_chain):
                idx = joints[q][side]
                parent = root if q == 0 else joints[q - 1][side]
                length = np.linalg.norm(J0[idx] - J0[parent])
                seg = off[q] - prev_off
                pt = prev_pt + length * nrm(refl(seg) if flip else seg)
                new.append((idx, pt))
                prev_off, prev_pt = off[q], pt
            last_off, last_pt = off[n_chain - 1], prev_pt
            for q in range(n_chain, len(joints)):
                seg = off[q] - last_off
                new.append((joints[q][side], last_pt + (refl(seg) if flip else seg)))
            for idx, pt in new:
                J[idx] = pt
    return J


# ---------------------------------------------------------------- look and camera path
def colors(style):
    """Backdrop, hologram and floor colours from the style's own palette: no extra settings per style."""
    pad = np.array(style["pad_color"], float)
    lum = (0.2126 * pad[0] + 0.7152 * pad[1] + 0.0722 * pad[2]) / 255
    red = np.array(style["overlay"]["color"], float)
    if lum < 0.5:
        line = np.array(style["brackets"]["color"], float)
        bg_in, bg_out, glow = pad + (line - pad) * 0.10, pad * 0.55, 1.35
    else:
        line = pad * 0.22
        bg_in, bg_out, glow = pad + (255 - pad) * 0.45, pad * 0.9, 1.0
    rnd = lambda a: [int(round(v)) for v in np.clip(a, 0, 255)]  # noqa: E731
    return {"line": rnd(line), "muscle": rnd(red), "hot": rnd(red + (255 - red) * 0.45), "bgIn": rnd(bg_in),
            "bgOut": rnd(bg_out), "glow": glow}


def _ease(x):
    x = float(np.clip(x, 0, 1))
    return x * x * (3 - 2 * x)


def _smoother(x):
    x = float(np.clip(x, 0, 1))
    return x * x * x * (x * (6 * x - 15) + 10)


def _phase(i, span):
    return (i - span[0]) / (span[1] - span[0])


def timeline():
    """Per segment frame: hologram, backdrop, floor and muscle strength, turn progress `u`, header card alpha, `hp`
    (hand-over from the paused frame with its card to the playing frame) and the scan-line wipe (`wipe_up` / `wipe_down`
    progress; 3D shows below the line, the 2D frame above it; None = all 3D)."""
    out = []
    for i in range(N_FRAMES):
        bg = _ease(_phase(i, BG_IN)) if i < BG_OUT[0] else 1 - _ease(_phase(i + 1, BG_OUT))
        u = float(np.clip(_phase(i, ORBIT), 0, 1))
        p = {"holo": 1.0, "mus": 1.0, "bg": bg, "floor": bg, "u": u, "hp": _ease(_phase(i + 1, CARD_OUT)),
             "card": float(np.clip(min(i - ORBIT[0], ORBIT[1] - i) / 10, 0, 1)), "wipe_up": None, "wipe_down": None}
        if i < WIPE_UP[1]:
            p["wipe_up"] = _smoother(_phase(i, WIPE_UP))
        elif i >= WIPE_DOWN[0]:
            p["wipe_down"] = _smoother(_phase(i + 1, WIPE_DOWN))
        out.append(p)
    return out


def _rot(axis, ang):
    return Rot.from_rotvec(nrm(np.asarray(axis, float)) * ang).as_matrix()


def views(ft, s, ox, oy, ow_full, oh_full):
    """Camera (camera-to-world, column-major), projection and the screen box of the body for every segment frame.
    The world is the real camera's GL frame (camera at the origin looking down -z)."""
    fx, fy, cx, cy = ft["K"][0, 0] * s, ft["K"][1, 1] * s, ft["K"][0, 2] * s + ox, ft["K"][1, 2] * s + oy
    n, f = 0.05, 100.0
    P = np.array([[2 * fx / ow_full, 0, 1 - 2 * cx / ow_full, 0], [0, 2 * fy / oh_full, 2 * cy / oh_full - 1, 0],
                  [0, 0, -(f + n) / (f - n), -2 * f * n / (f - n)], [0, 0, -1, 0]])
    J, up = ft["J"], nrm(np.array(ft["up"]))
    hip, chest = (J[23] + J[24]) / 2, (J[11] + J[12]) / 2
    target = hip + 0.35 * (chest - hip)
    v0 = -target  # camera (origin) relative to the pivot
    side = nrm(np.cross(up, v0))
    def box(G, C):
        pc = (J - C) @ G  # joints in camera space, OpenCV-style pixels
        z = np.maximum(-pc[:, 2], 1e-3)
        xs, ys = fx * pc[:, 0] / z + cx, -fy * pc[:, 1] / z + cy
        return float(xs.min()), float(ys.min()), float(xs.max()), float(ys.max())

    # the scan line runs from just below the feet to above the top of the frame (so a header card is wiped too)
    low, high = box(np.eye(3), np.zeros(3))[3] + 0.03 * oh_full, -0.03 * oh_full
    out = []
    for p in timeline():
        u = p["u"]
        G = _rot(up, 2 * np.pi * _smoother(u))
        lift = 0.14 * np.sin(np.pi * u) ** 2
        G = _rot(G @ side, -lift) @ G  # a little higher mid-turn
        C = target + G @ v0 * (1 + 0.22 * np.sin(np.pi * u) ** 2)
        M = np.eye(4)
        M[:3, :3], M[:3, 3] = G, C
        w = p["wipe_up"] if p["wipe_up"] is not None else None if p["wipe_down"] is None else 1 - p["wipe_down"]
        out.append({**p, "proj": P.T.ravel().round(6).tolist(), "cam": M.T.ravel().round(6).tolist(), "t": len(out) / FPS,
                    "box": box(G, C), "wipe": None if w is None else low + (high - low) * w})
    return out


def levels(plan):
    lv = {}
    for m in plan.muscles:
        lv[m.id] = max(lv.get(m.id, 0), LEVEL.get(m.role, 0.3))
    return lv


# ---------------------------------------------------------------- rendering
class Spin:
    """Fits and renders the segment in a background thread while the main render runs. `frames` holds JPEG bytes."""

    def __init__(self, video, f, W, H, n_frames, body, levels, style, place, base_of, sym=(True, True)):
        self.args = (video, f, W, H, n_frames, body, levels, style, place, base_of, sym)
        self.frames, self.views, self.error, self.info = [], [], None, {"frame": f}
        self.thread = threading.Thread(target=self._run, daemon=True)
        self.thread.start()

    def _run(self):
        try:
            self._work(*self.args)
        except Exception as e:  # the Reel still renders without the turn-around
            self.error = f"{type(e).__name__}: {e}"

    def _work(self, video, f, W, H, n_frames, body, lv, style, place, base_of, sym):
        import time
        t0 = time.time()
        meta = json.loads((ASSETS / f"body_{body}.meta.json").read_text())
        I2, IW, k, still = landmarks(video, f, W, H, n_frames)
        if still is None:
            raise ValueError("pause frame not decoded")
        ft = fit(I2, IW, W, H, meta, k, sym)
        if ft["err"] > 0.03 * max(W, H):
            raise ValueError(f"fit too loose ({ft['err']:.0f} px)")
        s, ox, oy, OW, OH = place
        self.views = vs = views(ft, s, ox, oy, OW, OH)
        self.info.update(fit_s=round(time.time() - t0, 1), err_px=round(ft["err"], 1), body=body)
        with tempfile.TemporaryDirectory() as td:
            base = Path(td) / "base.png"  # the frozen frame on the Reel canvas, lossless
            cv2.imwrite(str(base), base_of(still), [cv2.IMWRITE_PNG_COMPRESSION, 1])
            job = {"width": OW, "height": OH, "pages": cores(), "body": str(ASSETS / f"body_{body}"), "base": str(base), "colors": colors(style),
                   "pose": {"m": ft["m"], "up": ft["up"], "levels": lv},
                   "views": [{k_: v[k_] for k_ in ("proj", "cam", "holo", "bg", "floor", "mus", "t", "wipe")} for v in vs]}
            (Path(td) / "job.json").write_text(json.dumps(job))
            proc = subprocess.Popen(["node", str(CARDS / "spin.cjs"), str(Path(td) / "job.json")], stdout=subprocess.PIPE,
                                    stderr=subprocess.PIPE)
            for _ in vs:  # length-prefixed JPEGs
                head = proc.stdout.read(4)
                if len(head) < 4:
                    break
                self.frames.append(proc.stdout.read(int.from_bytes(head, "big")))
            err = proc.stderr.read().decode()[-400:]
            if proc.wait() != 0 or len(self.frames) < len(vs):
                raise RuntimeError(f"spin renderer failed: {err}")
        self.info["render_s"] = round(time.time() - t0 - self.info["fit_s"], 1)

    def result(self, tick=lambda: None):
        """Waits for the thread (calling tick about once a second). Returns (views, decoded frames) or None if the
        segment couldn't be made."""
        while self.thread.is_alive():
            self.thread.join(1.0)
            tick()
        if self.error or not self.frames:
            self.info["error"] = self.error or "no frames"
            return None
        return self.views, (cv2.imdecode(np.frombuffer(b, np.uint8), cv2.IMREAD_COLOR) for b in self.frames)
