"""Build the 3D body for the prototype: MakeHuman CC0 base mesh + athletic targets, skin weights
collapsed onto the bones we pose, and soft muscle regions per vertex. Writes body.json."""
import json, re, sys
from pathlib import Path
import numpy as np

H = Path(__file__).parent
MH = H / "mh"
GENDER = sys.argv[1] if len(sys.argv) > 1 else "male"
MUSCLE = float(sys.argv[2]) if len(sys.argv) > 2 else 0.6   # 0 = average, 1 = max


def load_obj(p):
    V, F, grp = [], [], None
    for line in open(p):
        if line.startswith("v "):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("g "):
            grp = line.split()[1]
        elif line.startswith("f ") and grp == "body":
            F.append([int(t.split("/")[0]) - 1 for t in line.split()[1:]])
    return np.array(V, np.float64), F


def target(name):
    d = {}
    for line in open(MH / f"{name}.target"):
        if line[:1].isdigit():
            i, x, y, z = line.split()
            d[int(i)] = (float(x), float(y), float(z))
    return d


V, F = load_obj(MH / "base.obj")
def apply(name, w):
    for i, dv in target(name).items():
        V[i] += w * np.array(dv)
for race in ("african", "asian", "caucasian"):
    apply(f"{race}-{GENDER}-young", 1 / 3)
apply(f"universal-{GENDER}-young-maxmuscle-averageweight", MUSCLE)

skel = json.load(open(MH / "default.mhskel"))
J = {k: V[v].mean(0) for k, v in skel["joints"].items()}
def jp(bone, end="head"):
    return J[f"{bone}____{end}"]

# --- mesh: keep body faces, triangulate, remap -------------------------------------------------
used = sorted({i for f in F for i in f})
remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
tris = []
for f in F:
    f = [remap[i] for i in f]
    tris += [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] if len(f) == 4 else [f[:3]]
P = V[used] / 10.0  # MakeHuman decimetres -> metres
J = {k: v / 10.0 for k, v in J.items()}
tris = np.array(tris, np.int32)


def loop_subdivide(P, T, A):
    """One Loop subdivision step. A: per-vertex attributes interpolated like positions (skin weights)."""
    nV = len(P)
    E = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1)
    opp = np.concatenate([T[:, 2], T[:, 0], T[:, 1]])
    key = E[:, 0].astype(np.int64) * nV + E[:, 1]
    uk, inv, cnt = np.unique(key, return_inverse=True, return_counts=True)
    ea, eb = (uk // nV).astype(int), (uk % nV).astype(int)
    osum = np.zeros((len(uk), 3)); np.add.at(osum, inv, P[opp])
    interior = cnt == 2
    EP = np.where(interior[:, None], 0.375 * (P[ea] + P[eb]) + 0.125 * osum, 0.5 * (P[ea] + P[eb]))
    EA = 0.5 * (A[ea] + A[eb])
    nb = np.zeros((nV, 3)); deg = np.zeros(nV)
    np.add.at(nb, ea, P[eb]); np.add.at(nb, eb, P[ea]); np.add.at(deg, ea, 1); np.add.at(deg, eb, 1)
    bnd = np.zeros(nV, bool); bnd[ea[~interior]] = True; bnd[eb[~interior]] = True
    beta = np.where(deg > 3, 3 / (8 * np.maximum(deg, 1)), 3 / 16)
    VP = np.where(bnd[:, None], P, (1 - deg * beta)[:, None] * P + beta[:, None] * nb)
    e = inv.reshape(3, -1).T + nV  # edge ids per triangle: (01, 12, 20)
    a, b, c = T[:, 0], T[:, 1], T[:, 2]
    e01, e12, e20 = e[:, 0], e[:, 1], e[:, 2]
    T2 = np.concatenate([np.c_[a, e01, e20], np.c_[b, e12, e01], np.c_[c, e20, e12], np.c_[e01, e12, e20]])
    return np.vstack([VP, EP]), T2.astype(np.int32), np.vstack([A, EA])

# --- bones we pose, and which MakeHuman bones follow each --------------------------------------
POSED = ["P", "S25", "S50", "S75", "C", "N1", "N2", "HEAD"]
for s in "LR":
    POSED += [f"UA.{s}", f"FA0.{s}", f"FA1.{s}", f"HAND.{s}", f"TH.{s}", f"SH.{s}", f"FOOT.{s}"]
DIRECT = {"root": "P", "pelvis.L": "P", "pelvis.R": "P", "spine05": "P", "spine04": "S25", "spine03": "S50",
          "spine02": "S75", "breast.L": "S75", "breast.R": "S75", "spine01": "C", "clavicle.L": "C", "clavicle.R": "C",
          "shoulder01.L": "C", "shoulder01.R": "C", "neck01": "N1", "neck02": "N2", "neck03": "HEAD", "head": "HEAD"}
for s in "LR":
    DIRECT.update({f"upperarm01.{s}": f"UA.{s}", f"upperarm02.{s}": f"UA.{s}", f"lowerarm01.{s}": f"FA0.{s}",
                   f"lowerarm02.{s}": f"FA1.{s}", f"wrist.{s}": f"HAND.{s}", f"upperleg01.{s}": f"TH.{s}",
                   f"upperleg02.{s}": f"TH.{s}", f"lowerleg01.{s}": f"SH.{s}", f"lowerleg02.{s}": f"SH.{s}",
                   f"foot.{s}": f"FOOT.{s}"})
def posed_of(b):
    while b not in DIRECT:
        b = skel["bones"][b]["parent"]
    return DIRECT[b]

wts = json.load(open(MH / "default_weights.mhw"))["weights"]
W = np.zeros((len(V), len(POSED)))
for b, lst in wts.items():
    k = POSED.index(posed_of(b))
    for i, w in lst:
        W[i, k] += w
W = W[used]
W /= W.sum(1, keepdims=True) + 1e-12
for _ in range(int(sys.argv[3]) if len(sys.argv) > 3 else 2):
    P, tris, W = loop_subdivide(P, tris, W)
N = np.zeros_like(P)
fn = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
for k in range(3):
    np.add.at(N, tris[:, k], fn)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
idx = np.argsort(-W, 1)[:, :4]
sw = np.take_along_axis(W, idx, 1)
sw /= sw.sum(1, keepdims=True)

# --- rest-pose landmarks (MediaPipe numbering) ------------------------------------------------
LM = {11: jp("upperarm01.L"), 12: jp("upperarm01.R"), 13: jp("lowerarm01.L"), 14: jp("lowerarm01.R"),
      15: jp("wrist.L"), 16: jp("wrist.R"), 19: jp("finger2-1.L"), 20: jp("finger2-1.R"), 17: jp("finger5-1.L"),
      18: jp("finger5-1.R"), 23: jp("upperleg01.L"), 24: jp("upperleg01.R"), 25: jp("lowerleg01.L"),
      26: jp("lowerleg01.R"), 27: jp("foot.L"), 28: jp("foot.R"), 2: jp("eye.L"), 5: jp("eye.R")}

midHip, midSh = (LM[23] + LM[24]) / 2, (LM[11] + LM[12]) / 2
up = midSh - midHip; torso = np.linalg.norm(up); up /= torso
side = LM[11] - LM[12]; halfSh = np.linalg.norm(side) / 2; side /= np.linalg.norm(side)
fwd = np.cross(side, up)
halfHip = np.linalg.norm(LM[23] - LM[24]) / 2
print("forward", fwd.round(2), "left", side.round(2), "torso m", round(torso, 3), "height m", round(P[:, 1].max() - P[:, 1].min(), 3))

# --- muscle regions ----------------------------------------------------------------------------
def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

seg = np.array(POSED)[np.argmax(W, 1)]
rel = P - midHip
u = rel @ side            # + = character's left
h = (rel @ up) / torso    # 0 hips, 1 shoulders
z = rel @ fwd
nz, nup = N @ fwd, N @ up
lat = np.abs(u) / halfSh
on_torso = np.isin(seg, ["P", "S25", "S50", "S75", "C", "N1", "N2"]) | np.char.startswith(seg.astype(str), "UA") & (h > 0.9)


def poly_mask(px, py, poly, feather):
    """Soft inside-ness of points in a polygon: 1 inside, fading to 0 over `feather` outside/inside the edge."""
    pts = np.c_[px, py]
    poly = np.asarray(poly, float)
    inside = np.zeros(len(pts), bool)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        cross = (a[1] > pts[:, 1]) != (b[1] > pts[:, 1])
        xint = a[0] + (pts[:, 1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1] + 1e-12)
        inside ^= cross & (pts[:, 0] < xint)
    d = np.full(len(pts), np.inf)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        ab = b - a
        t = np.clip(((pts - a) @ ab) / (ab @ ab), 0, 1)
        d = np.minimum(d, np.linalg.norm(pts - (a + t[:, None] * ab), axis=1))
    sd = np.where(inside, d, -d)  # signed distance, + inside
    return ss(-feather * 0.15, feather, sd)


def limb(seg_prefix, a, b, t0, t1, phi0, wmax, peak=0.5, lateral_sign=True, extra=None):
    out = np.zeros(len(P))
    for s in "LR":
        A, B = LM[a[s]], LM[b[s]]
        ax = B - A; L = np.linalg.norm(ax); ax /= L
        t = (P - A) @ ax / L
        r = (P - A) - np.outer((P - A) @ ax, ax)
        f = fwd - (fwd @ ax) * ax; f /= np.linalg.norm(f)
        l = np.cross(ax, f)  # lateral axis
        if (l @ side) * (1 if s == "L" else -1) < 0:
            l = -l
        phi = np.degrees(np.arctan2(r @ l, r @ f))  # 0 = front, +90 = lateral, 180 = back
        mine = np.isin(seg, [f"{p}.{s}" for p in seg_prefix])
        if extra is not None:
            mine |= extra(s, t, phi)
        tt = np.clip((t - t0) / (t1 - t0), 0, 1)
        shape = np.where(tt < peak, np.sin(np.pi / 2 * tt / peak), np.sin(np.pi / 2 * (1 - tt) / (1 - peak))) ** 0.6
        w = wmax * shape + 1e-3
        dphi = np.abs((phi - phi0 + 180) % 360 - 180)
        m = ss(1.0, 0.55, dphi / w) * ss(t0 - 0.02, t0 + 0.06, t) * ss(t1 + 0.02, t1 - 0.06, t)
        out = np.maximum(out, np.where(mine, m, 0))
    return out


S = lambda l, r: {"L": l, "R": r}
arm, fore = S(11, 12), S(13, 14)
elb, wri = S(13, 14), S(15, 16)
hip, kne, ank = S(23, 24), S(25, 26), S(27, 28)
def cap(s, t, phi):  # shoulder-cap vertices weighted to the chest, close to the arm's axis
    A, B = LM[arm[s]], LM[elb[s]]; ax = (B - A) / np.linalg.norm(B - A)
    rad = np.linalg.norm((P - A) - np.outer((P - A) @ ax, ax), axis=1)
    return (t > -0.25) & (t < 0.4) & (seg == "C") & (rad < 0.07)

M = {}
M["biceps"] = limb(["UA"], arm, elb, 0.22, 0.9, 0, 52, peak=0.6)
M["triceps"] = limb(["UA"], arm, elb, 0.12, 0.88, 170, 68, peak=0.4)
M["front_delts"] = limb(["UA"], arm, elb, -0.18, 0.42, 25, 70, peak=0.35, extra=cap)
M["rear_delts"] = limb(["UA"], arm, elb, -0.15, 0.4, 150, 62, peak=0.35, extra=cap)
M["forearms"] = np.maximum(limb(["FA0", "FA1"], elb, wri, 0.02, 0.72, 25, 95, peak=0.25),
                           limb(["FA0", "FA1"], elb, wri, 0.02, 0.72, 205, 95, peak=0.25))
M["quads"] = limb(["TH"], hip, kne, 0.1, 0.95, 12, 80, peak=0.55)
M["hamstrings"] = limb(["TH"], hip, kne, 0.2, 0.9, 168, 78, peak=0.45)
M["calves"] = limb(["SH"], kne, ank, 0.06, 0.6, 180, 80, peak=0.4)

front, back = (nz > -0.15) & on_torso, (nz < 0.25) & on_torso
pec = [(0.02, 0.97), (0.5, 1.0), (0.85, 0.96), (0.98, 0.86), (0.78, 0.78), (0.45, 0.70), (0.18, 0.69), (0.02, 0.72)]
M["pecs"] = poly_mask(lat, h, pec, 0.08) * front * (z > 0)
absz = [(0.0, 0.66), (0.28, 0.64), (0.32, 0.4), (0.3, 0.12), (0.18, 0.04), (0.0, 0.03)]
M["abs"] = poly_mask(lat, h, absz, 0.06) * front * (z > 0)
lats = [(0.66, 0.83), (0.88, 0.84), (0.97, 0.7), (0.88, 0.48), (0.6, 0.28), (0.32, 0.15), (0.17, 0.18), (0.19, 0.5), (0.38, 0.66)]
M["lats"] = poly_mask(lat, h, lats, 0.08) * back * (z < 0.06)
traps = [(0.0, 1.22), (0.14, 1.2), (0.28, 1.05), (0.68, 0.99), (0.42, 0.86), (0.15, 0.6), (0.0, 0.5)]
M["traps"] = poly_mask(lat, h, traps, 0.07) * ((nz < 0.3) | (nup > 0.4)) * on_torso * (z < 0.05)
ere = [(0.025, 0.58), (0.15, 0.58), (0.19, 0.3), (0.17, 0.02), (0.025, 0.0)]
M["erectors"] = poly_mask(lat, h, ere, 0.05) * back * (z < 0)
gl_u = np.abs(u) / halfHip
glute_zone = (nz < 0.4) & (z < 0.03) & (h < 0.2) & (h > -0.6)
M["glutes"] = poly_mask(gl_u, h, [(0.05, 0.12), (0.6, 0.16), (1.25, 0.05), (1.65, -0.1), (1.55, -0.3), (0.9, -0.4), (0.4, -0.42), (0.05, -0.3)], 0.07) * glute_zone

hv = np.flatnonzero(seg == "HEAD"); E = (LM[2] + LM[5]) / 2
band = hv[(P[hv, 1] > E[1] - 0.07) & (P[hv, 1] < E[1]) & (P[hv, 2] < E[2] - 0.05) & (P[hv, 2] > E[2] - 0.14)]
LM[7] = P[band[np.argmax(P[band, 0])]]; LM[8] = P[band[np.argmin(P[band, 0])]]
LM[0] = P[hv[np.argmax(P[hv, 2])]]
print("ears", LM[7].round(3), LM[8].round(3), "nose", LM[0].round(3), "eyes", E.round(3))
names = list(M)
out = {
    "positions": P.astype(np.float32).round(5).ravel().tolist(),
    "index": tris.ravel().tolist(),
    "skinIndex": idx.astype(int).ravel().tolist(),
    "skinWeight": sw.astype(np.float32).round(4).ravel().tolist(),
    "bones": POSED,
    "muscles": names,
    "mask": {k: (np.clip(M[k], 0, 1) * 255).astype(np.uint8).tolist() for k in names},
    "landmarks": {str(k): v.round(5).tolist() for k, v in LM.items()},
}
json.dump(out, open(H / f"body_{GENDER}.json", "w"))
print("verts", len(P), "tris", len(tris), {k: int((M[k] > 0.5).sum()) for k in names})
