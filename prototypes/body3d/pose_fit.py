"""Fit the 3D body to a clip: MediaPipe 2D + world landmarks -> fixed bone lengths -> camera (PnP)
-> limbs re-anchored on the 2D points -> one 3x4 transform per posed bone per frame. Writes anim.json.
Usage: pose_fit.py VIDEO body.json OUT.json [--max-seconds 12] [--levels lats=1,traps=.6]"""
import argparse, json
from pathlib import Path
import cv2, numpy as np
from scipy.ndimage import gaussian_filter1d
from scipy.spatial.transform import Rotation as Rot, Slerp
nrm = lambda v: v / (np.linalg.norm(v) + 1e-9)

ap = argparse.ArgumentParser()
ap.add_argument("video"); ap.add_argument("body"); ap.add_argument("out")
ap.add_argument("--max-seconds", type=float, default=12); ap.add_argument("--start", type=float, default=0)
ap.add_argument("--levels", default="lats=1,traps=.6,rear_delts=.6,biceps=.5")
ap.add_argument("--pulse", default="wrist_up", help="wrist_up | hip_up | hip_down | none")
ap.add_argument("--scale", type=float, default=1.0, help="render scale vs the video")
args = ap.parse_args()
MODEL = "/home/user/musclit/services/worker/models/pose_landmarker_heavy.task"

# ---------------- 1. landmarks ----------------
import mediapipe as mp
from mediapipe.tasks.python import BaseOptions, vision
cap = cv2.VideoCapture(args.video)
fps = cap.get(cv2.CAP_PROP_FPS) or 30
W0, H0 = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
opts = vision.PoseLandmarkerOptions(base_options=BaseOptions(model_asset_path=MODEL), running_mode=vision.RunningMode.VIDEO,
                                    num_poses=1, min_pose_detection_confidence=0.5, min_tracking_confidence=0.5)
I2, IW = [], []
start = int(args.start * fps); n_max = int(args.max_seconds * fps)
cache = Path(args.out).with_suffix(f".lm{start}-{n_max}.npz")
if cache.exists():
    z_ = np.load(cache); I2, IW = list(z_["I2"]), list(z_["IW"])
else:
  with vision.PoseLandmarker.create_from_options(opts) as det:
      i = 0
      while True:
          ok, fr = cap.read()
          if not ok or i >= start + n_max: break
          if i >= start:
              res = det.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB, data=cv2.cvtColor(fr, cv2.COLOR_BGR2RGB)), int(i * 1000 / fps))
              if res.pose_landmarks:
                  I2.append([[p.x * W0, p.y * H0, p.visibility] for p in res.pose_landmarks[0]])
                  IW.append([[p.x, p.y, p.z] for p in res.pose_world_landmarks[0]])
              else:
                  I2.append(np.full((33, 3), np.nan).tolist()); IW.append(np.full((33, 3), np.nan).tolist())
          i += 1
I2, IW = np.array(I2), np.array(IW)
np.savez(cache, I2=I2, IW=IW)
T = len(I2)
print("frames", T, "size", W0, H0, "fps", fps, "missing", int(np.isnan(I2[:, 0, 0]).sum()))

def fill_smooth(a, s):
    a = a.copy()
    flat = a.reshape(len(a), -1)
    for c in range(flat.shape[1]):
        v = flat[:, c]; ok = ~np.isnan(v)
        if ok.sum() == 0: continue
        v[~ok] = np.interp(np.flatnonzero(~ok), np.flatnonzero(ok), v[ok])
        flat[:, c] = gaussian_filter1d(v, s) if s else v
    return flat.reshape(a.shape)

uv = fill_smooth(I2[:, :, :2], 1.2); vis = fill_smooth(I2[:, :, 2:], 2)[:, :, 0]
Xw = fill_smooth(IW, 1.5)

# ---------------- 2. fixed lengths ----------------
def med(a, b): return float(np.median(np.linalg.norm(Xw[:, a] - Xw[:, b], axis=1)))
mid = lambda X, a, b: (X[..., a, :] + X[..., b, :]) / 2
Lw = {"ua": (med(11, 13) + med(12, 14)) / 2, "fa": (med(13, 15) + med(14, 16)) / 2, "th": (med(23, 25) + med(24, 26)) / 2,
      "sh": (med(25, 27) + med(26, 28)) / 2, "torso": float(np.median(np.linalg.norm(mid(Xw, 11, 12) - mid(Xw, 23, 24), axis=1))),
      "shw": med(11, 12), "hipw": med(23, 24)}
print("lengths", {k: round(v, 3) for k, v in Lw.items()})

# ---------------- 3. camera ----------------
PNP = [11, 12, 23, 24, 13, 14, 25, 26, 15, 16, 27, 28, 0, 7, 8]
def pnp_all(f):
    K = np.array([[f, 0, W0 / 2], [0, f, H0 / 2], [0, 0, 1]])
    R, t, err = [], [], []
    prev = None
    for k in range(T):
        sel = [j for j in PNP if vis[k, j] > 0.5]
        if len(sel) < 6: sel = PNP
        obj, img = Xw[k, sel].astype(np.float64), uv[k, sel].astype(np.float64)
        if prev is None:
            ok, rv, tv = cv2.solvePnP(obj, img, K, None, flags=cv2.SOLVEPNP_SQPNP)
        else:
            ok, rv, tv = cv2.solvePnP(obj, img, K, None, rvec=prev[0].copy(), tvec=prev[1].copy(), useExtrinsicGuess=True, flags=cv2.SOLVEPNP_ITERATIVE)
        prev = (rv, tv)
        pr, _ = cv2.projectPoints(obj, rv, tv, K, None)
        err.append(np.median(np.linalg.norm(pr[:, 0] - img, axis=1)))
        R.append(rv[:, 0]); t.append(tv[:, 0])
    return K, np.array(R), np.array(t), float(np.median(err))
best = min((pnp_all(m * max(W0, H0)) for m in (0.7, 0.85, 1.0, 1.2, 1.5, 2.0)), key=lambda r: r[3])
K, rv, tv, err = best
print("focal", round(K[0, 0]), "median reprojection px", round(err, 1))
rv = gaussian_filter1d(rv, 2, axis=0); tv = gaussian_filter1d(tv, 2, axis=0)
Xc = np.einsum("tij,tkj->tki", Rot.from_rotvec(rv).as_matrix(), Xw) + tv[:, None, :]

# ---------------- 4. re-anchor limbs on the 2D points ----------------
Kinv = np.linalg.inv(K)
def ray(k, j):
    d = Kinv @ np.array([uv[k, j, 0], uv[k, j, 1], 1.0]); return d
def on_ray(k, j, depth_point):
    d = ray(k, j); return d * (depth_point[2] / d[2])
def anchor(k, parent, j, L, est):
    if vis[k, j] < 0.5:
        v = est - parent; return parent + L * v / np.linalg.norm(v)
    d = ray(k, j); a = d @ d; b = -2 * d @ parent; c = parent @ parent - L * L
    disc = b * b - 4 * a * c
    if disc < 0:
        lam = (d @ parent) / a; p = lam * d; v = p - parent
        return parent + L * v / np.linalg.norm(v)
    cands = [(-b + s * np.sqrt(disc)) / (2 * a) * d for s in (1, -1)]
    return min(cands, key=lambda p: np.linalg.norm(p - est))
J = Xc.copy()
CH = [((11, 13), "ua"), ((13, 15), "fa"), ((12, 14), "ua"), ((14, 16), "fa"), ((23, 25), "th"), ((25, 27), "sh"), ((24, 26), "th"), ((26, 28), "sh")]
for k in range(T):
    for j in (11, 12, 23, 24, 0, 2, 5, 7, 8):
        J[k, j] = on_ray(k, j, Xc[k, j])
    for (p, c), name in CH:
        J[k, c] = anchor(k, J[k, p], c, Lw[name], Xc[k, c])
    for p, kids in ((15, (17, 19, 21)), (16, (18, 20, 22)), (27, (29, 31)), (28, (30, 32))):
        off = Xc[k, list(kids)] - Xc[k, p]
        J[k, list(kids)] = J[k, p] + off
# gravity "up" for the 3D replay: floor plane through the feet, camera roll assumed level
fp = J[:, 29:33].reshape(-1, 3)
_, _, vt = np.linalg.svd(fp - fp.mean(0)); n_up = vt[2]
n_up[0] = 0; n_up = nrm(n_up)
if n_up @ (mid(J, 11, 12) - mid(J, 27, 28)).mean(0) < 0: n_up = -n_up
cam_up = np.array([0, -1.0, 0])
if n_up @ cam_up < np.cos(np.radians(25)):  # floor estimate disagrees with a level phone: trust the phone
    n_up = cam_up
UP = (n_up * [1, -1, -1]).round(4).tolist()
print("up (GL)", UP)
PLANTED = {}
# feet that stay planted: on the floor plane, held still; the knee is solved from both ends
for side_, (hp, kn, an, he, to) in {"L": (23, 25, 27, 29, 31), "R": (24, 26, 28, 30, 32)}.items():
    move = np.ptp(np.percentile(uv[:, [an, he, to], :], [5, 95], axis=0), axis=0).max()
    print("foot motion", side_, round(move / H0, 3))
    if move > 0.06 * H0: continue
    floor = np.median(J[:, [29, 30, 31, 32]] @ n_up)
    for j, lift in ((he, 0.0), (to, 0.0), (an, 0.075)):
        pts = []
        for k in range(T):
            d = ray(k, j); den = n_up @ d
            pts.append(d * (floor + lift) / den if abs(den) > 1e-3 else J[k, j])
        J[:, j] = np.median(np.array(pts), axis=0)
    PLANTED[side_] = True
    for k in range(T):
        d = ray(k, kn); Hh, A = J[k, hp], J[k, an]
        lam0 = J[k, kn, 2] / d[2]
        lams = lam0 * np.linspace(0.8, 1.2, 81)
        cost = (np.linalg.norm(lams[:, None] * d - Hh, axis=1) - Lw["th"]) ** 2 + (np.linalg.norm(lams[:, None] * d - A, axis=1) - Lw["sh"]) ** 2
        J[k, kn] = lams[np.argmin(cost)] * d
    print("feet held still:", side_)
J = gaussian_filter1d(J, 1.0, axis=0)

# ---------------- 5. bone transforms ----------------
body = json.load(open(args.body))
RL = {int(k): np.array(v) for k, v in body["landmarks"].items()}
BONES = body["bones"]
nrm = lambda v: v / (np.linalg.norm(v) + 1e-9)
orth = lambda v, a: nrm(v - (v @ a) * a)
sstep = lambda e0, e1, x: float(np.clip((x - e0) / (e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((x - e0) / (e1 - e0), 0, 1)))

def frame(y, z):  # columns x, y, z ; x = y × z
    y = nrm(y); z = orth(z, y); return np.c_[np.cross(y, z), y, z]
def frame_x(y, x):
    y = nrm(y); x = orth(x, y); return np.c_[x, y, np.cross(x, y)]

def swing_fallback(y, R_t, ref):
    """Rest limb axis z carried to the current limb direction y by the shortest swing, in the torso frame."""
    d_rest, z_rest, R_r = ref
    d_cur = R_t.T @ nrm(y)
    ax = np.cross(d_rest, d_cur); s_ = np.linalg.norm(ax); c_ = d_rest @ d_cur
    if s_ < 1e-6: return R_t @ z_rest
    q = Rot.from_rotvec(ax / s_ * np.arctan2(s_, c_))
    return R_t @ q.apply(z_rest)

REF = {}
def frames(L, rest):
    """origin, rotation (columns x,y,z), length per bone recipe; same recipe for rest and target."""
    F = {}
    mh, ms = (L[23] + L[24]) / 2, (L[11] + L[12]) / 2
    upv = ms - mh
    RP = frame_x(upv, L[23] - L[24]); RC = frame_x(upv, L[11] - L[12])
    fwdP, fwdC = RP[:, 2], RC[:, 2]
    F["P"] = (mh, RP); F["C"] = (ms, RC)
    eyes = (L[2] + L[5]) / 2
    ears = (L[7] + L[8]) / 2
    F["HEAD"] = (ears, frame_x(np.cross(L[0] - ears, L[7] - L[8]), L[7] - L[8]))
    for s, (sh, el, wr, ix, pk, hp, kn, an, he, to) in {"L": (11, 13, 15, 19, 17, 23, 25, 27, 29, 31), "R": (12, 14, 16, 20, 18, 24, 26, 28, 30, 32)}.items():
        y = L[el] - L[sh]
        if rest:
            z = fwdC
        else:
            fore = L[wr] - L[el]; perp = fore - (fore @ nrm(y)) * nrm(y)
            c = sstep(0.3, 0.65, np.linalg.norm(perp) / (np.linalg.norm(fore) + 1e-9))
            z = c * nrm(perp) + (1 - c) * orth(swing_fallback(y, RC, REF[f"UA.{s}"]), nrm(y))
        RUA = frame(y, z); F[f"UA.{s}"] = (L[sh], RUA)
        yf = L[wr] - L[el]
        F[f"FA0.{s}"] = (L[el], frame_x(yf, RUA[:, 0]))
        F[f"FAH.{s}"] = (L[el], frame_x(yf, L[ix] - L[pk]))
        hm = (L[ix] + L[pk]) / 2
        F[f"HAND.{s}"] = (L[wr], frame_x(hm - L[wr], L[ix] - L[pk]))
        yt = L[kn] - L[hp]
        if rest:
            zt = fwdP
        else:
            shin = L[an] - L[kn]; perp = shin - (shin @ nrm(yt)) * nrm(yt)
            c = sstep(0.3, 0.65, np.linalg.norm(perp) / (np.linalg.norm(shin) + 1e-9))
            foot = orth(L[to] - L[he], nrm(yt))
            zt = c * (-nrm(perp)) + (1 - c) * nrm(0.5 * foot + 0.5 * orth(swing_fallback(yt, RP, REF[f"TH.{s}"]), nrm(yt)))
        RTH = frame(yt, zt); F[f"TH.{s}"] = (L[hp], RTH)
        F[f"SH.{s}"] = (L[kn], frame_x(L[an] - L[kn], RTH[:, 0]))
        if rest:
            F[f"FOOT.{s}"] = (L[an], frame(np.array([0, 1.0, 0]), fwdP))
        else:
            if PLANTED.get(s):
                F[f"FOOT.{s}"] = (L[an], frame(n_up, orth(L[to] - L[he], n_up)))
            else:
                fz = nrm(L[to] - L[he]); F[f"FOOT.{s}"] = (L[an], frame(orth(L[an] - L[he], fz), fz))
    return F

rest_L = dict(RL)
rest_L[29] = RL[27] + np.array([0, -0.06, -0.05]); rest_L[30] = RL[28] + np.array([0, -0.06, -0.05])
rest_L[31] = RL[27] + np.array([0, -0.07, 0.17]); rest_L[32] = RL[28] + np.array([0, -0.07, 0.17])
FR = frames(rest_L, True)
for s_ in "LR":
    for nm, tor in ((f"UA.{s_}", "C"), (f"TH.{s_}", "P")):
        Rr = FR[tor][1]; REF[nm] = (Rr.T @ FR[nm][1][:, 1], Rr.T @ FR[nm][1][:, 2], Rr)
rl = lambda a, b: np.linalg.norm(rest_L[a] - rest_L[b])
rest_len = {"ua": (rl(11, 13) + rl(12, 14)) / 2, "fa": (rl(13, 15) + rl(14, 16)) / 2, "th": (rl(23, 25) + rl(24, 26)) / 2,
            "sh": (rl(25, 27) + rl(26, 28)) / 2, "torso": np.linalg.norm((rest_L[11] + rest_L[12]) / 2 - (rest_L[23] + rest_L[24]) / 2),
            "shw": rl(11, 12), "hipw": rl(23, 24)}
g = Lw["torso"] / rest_len["torso"]
print("body scale vs model", round(g, 3))

def xform(Ot, D, Or, Rr, s):
    S = Rr @ np.diag(s) @ Rr.T
    A = D @ S
    return np.c_[A, Ot - A @ Or]

def delta(name, Ft):
    return Ft[name][1] @ FR[name][1].T

frames_out = []
for k in range(T):
    L = {j: J[k, j] for j in range(33)}
    Ft = frames(L, False)
    M = {}
    wsh, whp = Lw["shw"] / rest_len["shw"], Lw["hipw"] / rest_len["hipw"]
    DP, DC = delta("P", Ft), delta("C", Ft)
    sl = Slerp([0, 1], Rot.from_matrix([DP, DC]))
    for name, t in (("P", 0), ("S25", .25), ("S50", .5), ("S75", .75), ("C", 1)):
        Or = (1 - t) * FR["P"][0] + t * FR["C"][0]; Ot = (1 - t) * Ft["P"][0] + t * Ft["C"][0]
        Rr = FR["P"][1] if t < .5 else FR["C"][1]
        sx = np.clip(((1 - t) * whp + t * wsh) / g, 0.85, 1.2) * g
        M[name] = xform(Ot, sl(t).as_matrix(), Or, Rr, (sx, g, g))
    DH = delta("HEAD", Ft)
    slh = Slerp([0, 1], Rot.from_matrix([DC, DH]))
    for name, t in (("N1", .33), ("N2", .66), ("HEAD", 1)):
        Or = (1 - t) * FR["C"][0] + t * FR["HEAD"][0]; Ot = (1 - t) * Ft["C"][0] + t * Ft["HEAD"][0]
        M[name] = xform(Ot, slh(t).as_matrix(), Or, FR["HEAD"][1], (g, g, g))
    for s in "LR":
        for name, seg in ((f"UA.{s}", "ua"), (f"FA0.{s}", "fa"), (f"TH.{s}", "th"), (f"SH.{s}", "sh")):
            sy = Lw[seg] / rest_len[seg]
            M[name] = xform(Ft[name][0], delta(name, Ft), FR[name][0], FR[name][1], (g, sy, g))
        sfa = Lw["fa"] / rest_len["fa"]
        D1 = Slerp([0, 1], Rot.from_matrix([delta(f"FA0.{s}", Ft), delta(f"FAH.{s}", Ft)]))(0.8).as_matrix()
        M[f"FA1.{s}"] = xform(Ft[f"FA0.{s}"][0], D1, FR[f"FA0.{s}"][0], FR[f"FA0.{s}"][1], (g, sfa, g))
        # hand and foot ride on the end of their limb, so they stay attached
        for name, parent in ((f"HAND.{s}", f"FA1.{s}"), (f"FOOT.{s}", f"SH.{s}")):
            Ot = M[parent][:, :3] @ FR[name][0] + M[parent][:, 3]
            M[name] = xform(Ot, delta(name, Ft), FR[name][0], FR[name][1], (g, g, g))
    frames_out.append({"m": [np.round(M[b], 5).ravel().tolist() for b in BONES],
                       "hip": np.round(((J[k, 23] + J[k, 24]) / 2) * [1, -1, -1], 4).tolist()})


# "front_delts=^.7" = this muscle peaks in the opposite phase (e.g. the press at the top of a thruster)
levels = {kv.split("=")[0]: kv.split("=")[1] for kv in args.levels.split(",") if kv}
flip = {m for m, v in levels.items() if v.startswith("^")}
levels = {m: float(v.lstrip("^")) for m, v in levels.items()}
if args.pulse == "none":
    curve = np.ones(T)
else:
    yv = uv[:, [15, 16], 1].mean(1) if args.pulse == "wrist_up" else uv[:, [23, 24], 1].mean(1)
    lo, hi = np.percentile(yv, 5), np.percentile(yv, 95)
    curve = np.clip((hi - yv) / (hi - lo + 1e-6), 0, 1)
    if args.pulse == "hip_down":
        curve = 1 - curve
lv = lambda k: {m: round(float(v * (0.55 + 0.45 * ((1 - curve[k]) if m in flip else curve[k]))), 3) for m, v in levels.items()}
sc = args.scale
w, h = int(W0 * sc) // 2 * 2, int(H0 * sc) // 2 * 2
Ks = [K[0, 0] * sc, K[1, 1] * sc, K[0, 2] * sc, K[1, 2] * sc]
jobs = [{"name": "overlay", "views": [{"mode": "overlay", "frame": k, "t": k / fps, "holo": 0.14, "levels": lv(k)} for k in range(T)]},
        {"name": "ghost", "views": [{"mode": "holo", "frame": k, "t": k / fps, "holo": 0.9, "levels": lv(k)} for k in range(T)]},
        {"name": "replay3d", "width": 720, "height": 1280, "views": [
            {"mode": "replay", "frame": k, "t": k / fps, "holo": 1.0, "levels": lv(k),
             "orbit": {"yaw": -2 * np.pi * k / T, "pitch": 0.12, "dist": 4.6, "fov": 30,
                       "target": (np.array(frames_out[k]["hip"]) + 0.12 * np.array(UP)).round(4).tolist(), "up": UP}}
            for k in range(T)]}]
json.dump({"width": w, "height": h, "K": Ks, "fps": fps, "frames": frames_out, "jobs": jobs,
           "uv": np.round(uv * sc, 1).tolist()}, open(args.out, "w"))
print("wrote", args.out, w, h)
