"""Build the 3D body: MakeHuman CC0 base mesh + athletic targets, skin weights collapsed onto the
bones we pose, and anatomical muscle regions per vertex. Writes body_<gender>.bin + .meta.json.
Usage: build_body.py male|female [muscle 0..1] [subdivisions]"""
import json, sys
from pathlib import Path
import numpy as np

H = Path(__file__).parent / "assets"
MH = Path(__file__).parent / "mh"
H.mkdir(exist_ok=True)
GENDER = sys.argv[1] if len(sys.argv) > 1 else "male"
MUSCLE = float(sys.argv[2]) if len(sys.argv) > 2 else 0.6
SUBDIV = int(sys.argv[3]) if len(sys.argv) > 3 else 1  # once is enough at Reel size and halves the draw time (D79)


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


def shaped(gender, muscle):
    V, F = load_obj(MH / "base.obj")
    for race in ("african", "asian", "caucasian"):
        for i, dv in target(f"{race}-{gender}-young").items():
            V[i] += np.array(dv) / 3
    for i, dv in target(f"universal-{gender}-young-maxmuscle-averageweight").items():
        V[i] += muscle * np.array(dv)
    return V, F


V, F = shaped(GENDER, MUSCLE)
skel = json.load(open(MH / "default.mhskel"))
wts = json.load(open(MH / "default_weights.mhw"))["weights"]
if GENDER == "female":
    # Keep the chest understated: pull the breast region partway towards the male chest.
    Vm, _ = shaped("male", MUSCLE)
    wb = np.zeros(len(V))
    for b in ("breast.L", "breast.R"):
        for i, w in wts[b]:
            wb[i] += w
    wb = np.clip(wb * 1.6, 0, 1)
    V += (0.55 * wb)[:, None] * (Vm - V)

def grip(V):
    """Hands closed into a relaxed grip (owner: "make the movements better"; open, spread fingers looked wrong on someone
    holding a bar or dumbbell). Fingers come together a little and curl towards the palm; the knuckles, which the fit
    uses, stay where they are. Linear blend skinning over the finger bones, rotations about each joint in rest space."""
    hd = lambda b: V[skel["joints"][f"{b}____head"]].mean(0)  # noqa: E731
    tl = lambda b: V[skel["joints"][f"{b}____tail"]].mean(0)  # noqa: E731
    unit = lambda v: v / np.linalg.norm(v)  # noqa: E731

    def rot(axis, deg):
        a, t = unit(axis), np.radians(deg)
        K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
        return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K

    out = V.copy()
    for s in "LR":
        w0, ib, pb = hd(f"wrist.{s}"), hd(f"finger2-1.{s}"), hd(f"finger5-1.{s}")
        n = unit(np.cross(ib - w0, pb - w0))
        if (tl(f"finger1-3.{s}") - w0) @ n < 0:  # the thumb sits on the palm side
            n = -n
        mid = unit(tl(f"finger3-1.{s}") - hd(f"finger3-1.{s}"))
        G = {}
        for f, curl in ((1, (30, 28, 22)), (2, (32, 48, 30)), (3, (36, 52, 32)), (4, (40, 55, 34)), (5, (44, 58, 36))):
            M, o = np.eye(3), np.zeros(3)  # running affine x -> M x + o
            for seg in (1, 2, 3):
                b = f"finger{f}-{seg}.{s}"
                h, d = hd(b), unit(tl(b) - hd(b))
                R = rot(np.cross(d, n), curl[seg - 1])
                if seg == 1 and f != 1:  # bring the spread fingers 60% of the way towards the middle finger
                    R = R @ rot(n, 0.6 * np.degrees(np.arctan2(np.cross(d, mid) @ n, d @ mid)))
                if seg == 1 and f == 1:  # the thumb folds in across towards the index finger
                    to = unit(hd(f"finger2-2.{s}") - h)
                    R = R @ rot(np.cross(d, to), 0.45 * np.degrees(np.arccos(np.clip(d @ to, -1, 1))))
                M, o = M @ R, M @ (h - R @ h) + o
                G[b] = (M.copy(), o.copy())
        acc, tot = np.zeros_like(V), np.zeros(len(V))
        for b, (M, o) in G.items():
            for i, w in wts.get(b, []):
                acc[i] += w * (M @ V[i] + o)
                tot[i] += w
        moved = tot > 0
        out[moved] = acc[moved] + (1 - tot[moved])[:, None] * V[moved]
    return out


V = grip(V)
J = {k: V[v].mean(0) / 10.0 for k, v in skel["joints"].items()}
jp = lambda bone, end="head": J[f"{bone}____{end}"]

used = sorted({i for f in F for i in f})
remap = -np.ones(len(V), int); remap[used] = np.arange(len(used))
tris = []
for f in F:
    f = [remap[i] for i in f]
    tris += [[f[0], f[1], f[2]], [f[0], f[2], f[3]]] if len(f) == 4 else [f[:3]]
P = V[used] / 10.0  # decimetres -> metres
tris = np.array(tris, np.int32)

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

W = np.zeros((len(V), len(POSED)))
for b, lst in wts.items():
    k = POSED.index(posed_of(b))
    for i, w in lst:
        W[i, k] += w
W = W[used]
W /= W.sum(1, keepdims=True) + 1e-12


def loop_subdivide(P, T, A):
    """One Loop subdivision step; A holds per-vertex attributes (skin weights)."""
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
    e = inv.reshape(3, -1).T + nV
    a, b, c = T[:, 0], T[:, 1], T[:, 2]
    T2 = np.concatenate([np.c_[a, e[:, 0], e[:, 2]], np.c_[b, e[:, 1], e[:, 0]], np.c_[c, e[:, 2], e[:, 1]], np.c_[e[:, 0], e[:, 1], e[:, 2]]])
    return np.vstack([VP, EP]), T2.astype(np.int32), np.vstack([A, EA])


for _ in range(SUBDIV):
    P, tris, W = loop_subdivide(P, tris, W)
N = np.zeros_like(P)
fn = np.cross(P[tris[:, 1]] - P[tris[:, 0]], P[tris[:, 2]] - P[tris[:, 0]])
for k in range(3):
    np.add.at(N, tris[:, k], fn)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
idx = np.argsort(-W, 1)[:, :4]
sw = np.take_along_axis(W, idx, 1); sw /= sw.sum(1, keepdims=True)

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


# --- muscles -----------------------------------------------------------------------------------
def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

seg = np.array(POSED)[np.argmax(W, 1)]
rel = P - midHip
u = rel @ side
h = (rel @ up) / torso
z = rel @ fwd
nz, nup = N @ fwd, N @ up
lat = np.abs(u) / halfSh
on_torso = np.isin(seg, ["P", "S25", "S50", "S75", "C", "N1", "N2"])


def poly_mask(px, py, poly, feather):
    pts = np.c_[px, py]
    poly = np.asarray(poly, float)
    inside = np.zeros(len(pts), bool)
    d = np.full(len(pts), np.inf)
    for a, b in zip(poly, np.roll(poly, -1, 0)):
        cross = (a[1] > pts[:, 1]) != (b[1] > pts[:, 1])
        xint = a[0] + (pts[:, 1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1] + 1e-12)
        inside ^= cross & (pts[:, 0] < xint)
        ab = b - a
        t = np.clip(((pts - a) @ ab) / (ab @ ab), 0, 1)
        d = np.minimum(d, np.linalg.norm(pts - (a + t[:, None] * ab), axis=1))
    return ss(-feather * 0.15, feather, np.where(inside, d, -d))


S = lambda l, r: {"L": l, "R": r}
arm, elb, wri = S(11, 12), S(13, 14), S(15, 16)
hip, kne, ank = S(23, 24), S(25, 26), S(27, 28)
LIMB = {}


def limb_coords(a, b, s):
    key = (a[s], b[s])
    if key not in LIMB:
        A, B = LM[a[s]], LM[b[s]]
        ax = B - A; L = np.linalg.norm(ax); ax /= L
        t = (P - A) @ ax / L
        r = (P - A) - np.outer((P - A) @ ax, ax)
        f = fwd - (fwd @ ax) * ax; f /= np.linalg.norm(f)
        l = np.cross(ax, f)
        if (l @ side) * (1 if s == "L" else -1) < 0:
            l = -l
        LIMB[key] = (t, np.degrees(np.arctan2(r @ l, r @ f)), np.linalg.norm(r, axis=1))
    return LIMB[key]


def head(segs, a, b, t0, t1, phi0, w, peak=0.5, shift=0.0, extra=None, power=0.6):
    """One muscle head: a spindle on a limb in (t along the bone, angle around it: 0 front, 90 outer side,
    180 back). `shift` moves the head's centre angle between t0 and t1 (diagonal or converging heads)."""
    out = np.zeros(len(P))
    for s in "LR":
        t, phi, rad = limb_coords(a, b, s)
        mine = np.isin(seg, [f"{p}.{s}" for p in segs])
        if extra is not None:
            mine |= extra(s, t, rad)
        tt = np.clip((t - t0) / (t1 - t0), 0, 1)
        shape = np.where(tt < peak, np.sin(np.pi / 2 * tt / peak), np.sin(np.pi / 2 * (1 - tt) / (1 - peak))) ** power
        c = phi0 + shift * tt
        dphi = np.abs((phi - c + 180) % 360 - 180)
        m = ss(1.0, 0.5, dphi / (w * shape + 1e-3)) * ss(t0 - 0.01, t0 + 0.05, t) * ss(t1 + 0.01, t1 - 0.05, t)
        out = np.maximum(out, np.where(mine, m, 0))
    return out


def cap(s, t, rad):  # shoulder-cap vertices skinned to the chest
    return (t > -0.3) & (t < 0.45) & (seg == "C") & (rad < 0.075)

U = lambda *ms: np.maximum.reduce(ms)
M = {}
M["biceps"] = U(head(["UA"], arm, elb, 0.2, 0.86, 18, 30, 0.6), head(["UA"], arm, elb, 0.24, 0.84, -28, 28, 0.58))
M["triceps"] = U(head(["UA"], arm, elb, 0.12, 0.66, 128, 36, 0.42), head(["UA"], arm, elb, 0.08, 0.74, 195, 38, 0.42),
                 head(["UA"], arm, elb, 0.5, 0.82, 165, 26, 0.35) * 0.55)
M["front_delts"] = head(["UA"], arm, elb, -0.2, 0.46, 30, 44, 0.3, shift=45, extra=cap)
M["rear_delts"] = head(["UA"], arm, elb, -0.18, 0.44, 152, 40, 0.3, shift=-50, extra=cap)
M["forearms"] = U(head(["FA0", "FA1"], elb, wri, -0.02, 0.62, 70, 42, 0.22), head(["FA0", "FA1"], elb, wri, 0.0, 0.64, -40, 48, 0.25),
                  head(["FA0", "FA1"], elb, wri, 0.02, 0.6, 160, 34, 0.25))
M["quads"] = U(head(["TH"], hip, kne, 0.12, 0.86, 72, 42, 0.5), head(["TH"], hip, kne, 0.04, 0.84, 4, 24, 0.5),
               head(["TH"], hip, kne, 0.45, 0.94, -52, 36, 0.72, power=0.8))
M["hamstrings"] = U(head(["TH"], hip, kne, 0.16, 0.9, 150, 32, 0.5, shift=22), head(["TH"], hip, kne, 0.16, 0.88, 205, 34, 0.5, shift=-18))
M["calves"] = U(head(["SH"], kne, ank, 0.05, 0.52, 212, 46, 0.36), head(["SH"], kne, ank, 0.03, 0.44, 150, 40, 0.3))

# every gate is a smooth step, so no muscle region ever ends in a hard line (soft-edged, no outline)
front, back = ss(-0.3, -0.05, nz) * on_torso, ss(0.4, 0.15, nz) * on_torso
pec = [(0.03, 0.97), (0.45, 1.0), (0.8, 0.97), (1.0, 0.89), (0.92, 0.8), (0.7, 0.75), (0.45, 0.70), (0.18, 0.69), (0.03, 0.72)]
M["pecs"] = poly_mask(lat, h, pec, 0.08) * front * ss(-0.03, 0.02, z)
absz = [(0.035, 0.66), (0.26, 0.64), (0.31, 0.42), (0.29, 0.12), (0.17, 0.03), (0.035, 0.02)]
ab = poly_mask(lat, h, absz, 0.05)
for hl in (0.53, 0.41, 0.29):  # tendinous lines as soft dips: the six-pack reads without hard lines
    ab *= 1 - 0.6 * np.exp(-((h - hl) / 0.018) ** 2)
M["abs"] = ab * front * ss(-0.03, 0.02, z)
lats = [(0.66, 0.84), (0.9, 0.85), (0.98, 0.7), (0.88, 0.47), (0.62, 0.27), (0.34, 0.14), (0.18, 0.17), (0.2, 0.48), (0.4, 0.66)]
M["lats"] = poly_mask(lat, h, lats, 0.08) * back * ss(0.1, 0.03, z)
traps = [(0.0, 1.22), (0.13, 1.2), (0.27, 1.05), (0.68, 0.99), (0.42, 0.87), (0.16, 0.6), (0.0, 0.5)]
M["traps"] = poly_mask(lat, h, traps, 0.07) * np.maximum(ss(0.25, 0.0, nz), ss(0.35, 0.6, nup) * ss(0.1, 0.25, lat)) * on_torso * \
    ss(0.06, 0.0, z) * ss(0.0, 0.03, lat)
ere = [(0.03, 0.58), (0.12, 0.58), (0.2, 0.25), (0.19, 0.03), (0.03, 0.0)]
M["erectors"] = poly_mask(lat, h, ere, 0.05) * back * ss(0.04, -0.02, z)
gl_u = np.abs(u) / halfHip
glute_zone = ss(0.55, 0.25, nz) * ss(0.08, -0.02, z) * ss(0.3, 0.12, h) * ss(-0.72, -0.5, h)
M["glutes"] = poly_mask(gl_u, h, [(0.06, 0.1), (0.6, 0.15), (1.25, 0.04), (1.62, -0.12), (1.45, -0.32), (0.9, -0.42), (0.4, -0.43), (0.06, -0.3)], 0.07) * glute_zone

hv = np.flatnonzero(seg == "HEAD"); E = (LM[2] + LM[5]) / 2
band = hv[(P[hv, 1] > E[1] - 0.07) & (P[hv, 1] < E[1]) & (P[hv, 2] < E[2] - 0.05) & (P[hv, 2] > E[2] - 0.14)]
LM[7] = P[band[np.argmax(P[band, 0])]]; LM[8] = P[band[np.argmin(P[band, 0])]]
LM[0] = P[hv[np.argmax(P[hv, 2])]]

names = list(M)
parts = [("positions", P.astype(np.float32)), ("normals", N.astype(np.float32)), ("index", tris.astype(np.uint32)),
         ("skinIndex", idx.astype(np.uint8)), ("skinWeight", sw.astype(np.float32))]
parts += [(f"mask:{k}", (np.clip(M[k], 0, 1) * 255).astype(np.uint8)) for k in names]
meta = {"bones": POSED, "muscles": names, "vertices": len(P), "triangles": len(tris), "gender": GENDER,
        "landmarks": {str(k): v.round(5).tolist() for k, v in LM.items()}, "arrays": {}}
off, blobs = 0, []
for name, arr in parts:
    b = np.ascontiguousarray(arr).tobytes()
    pad = (-len(b)) % 4
    meta["arrays"][name] = {"offset": off, "length": int(arr.size), "type": arr.dtype.name}
    blobs.append(b + b"\0" * pad); off += len(b) + pad
(H / f"body_{GENDER}.bin").write_bytes(b"".join(blobs))
json.dump(meta, open(H / f"body_{GENDER}.meta.json", "w"))
print(GENDER, "verts", len(P), "tris", len(tris), "MB", round(off / 1e6, 1), {k: int((M[k] > 0.5).sum()) for k in names})
