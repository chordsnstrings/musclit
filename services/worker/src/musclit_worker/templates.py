"""Evaluate landmark-anchored muscle templates (packages/catalogue/templates.yaml) into pixel polygons."""
import cv2
import numpy as np

JOINT = {"shoulder": (11, 12), "elbow": (13, 14), "wrist": (15, 16), "hip": (23, 24), "knee": (25, 26),
         "ankle": (27, 28), "heel": (29, 30), "toe": (31, 32)}
SIDE = {"L": 0, "R": 1}


def clip_geometry(L):
    """Per-clip constants for side views: which side is nearer the camera, and which way the person faces."""
    vis_l = np.nanmean(L[:, [11, 23, 25], 3])
    vis_r = np.nanmean(L[:, [12, 24, 26], 3])
    if abs(vis_l - vis_r) < 0.05:
        near = "L" if np.nanmean(L[:, [11, 23], 2]) < np.nanmean(L[:, [12, 24], 2]) else "R"
    else:
        near = "L" if vis_l > vis_r else "R"
    i = SIDE[near]
    toe, heel = L[:, JOINT["toe"][i], 0], L[:, JOINT["heel"][i], 0]
    d = np.nanmedian(toe - heel)
    if abs(d) < 0.005:
        d = np.nanmedian(L[:, 0, 0] - (L[:, 7, 0] + L[:, 8, 0]) / 2)
    return {"near": near, "facing": 1 if d >= 0 else -1}


LEG_MUSCLES = {"quads", "hamstrings", "glutes", "calves"}


def lead_sides(P_all, facing, near, torso, k=0.15):
    """Split-stance lifts (catalogue `lead_leg: true`, e.g. the lunge): per frame, the leg that is forward in the
    direction the person faces, which is the working leg whether or not it's the one nearer the camera.
    The ankles must be clearly apart (k x torso length) to switch, so feet-together frames keep the last choice;
    frames before the first clear step use the first clear choice. Falls back to `near` if the feet never split."""
    fwd = P_all[:, [JOINT["ankle"][0], JOINT["ankle"][1]], 0] * facing
    d = fwd[:, 0] - fwd[:, 1]  # > 0: the left ankle is further forward
    thr = k * np.asarray(torso)
    clear = np.where(np.abs(d) > thr)[0]
    cur = ("L" if d[clear[0]] > 0 else "R") if len(clear) else near
    out = []
    for f in range(len(d)):
        if d[f] > thr[f]:
            cur = "L"
        elif d[f] < -thr[f]:
            cur = "R"
        out.append(cur)
    return out


def _frame(P, side, facing):
    S, Hm = (P[11] + P[12]) / 2, (P[23] + P[24]) / 2
    d = Hm - S
    T = float(np.linalg.norm(d)) + 1e-6
    down = d / T
    perp = np.array([-down[1], down[0]])
    i = SIDE[side]
    sh = P[JOINT["shoulder"][i]]
    s = np.sign(np.dot(sh - S, perp)) or (1.0 if side == "L" else -1.0)
    fv = perp if perp[0] * facing > 0 else -perp
    return S, Hm, T, down, perp * s, fv, i


def polygons(P, spec, view_geom, facing):
    """P: (33,2) pixel points. spec: one muscle/view entry. Returns a list of int32 polygons."""
    sides = [view_geom] if spec["sides"] == "near" else ["L", "R"]
    out = []
    for side in sides:
        S, Hm, T, down, outv, fv, i = _frame(P, side, facing)
        kind = spec["shape"]
        if kind == "poly":
            sh, hp = P[JOINT["shoulder"][i]], P[JOINT["hip"][i]]
            pts = []
            for base, t, o, f in spec["pts"]:
                b = sh + (hp - sh) * t if base == "side" else S + (Hm - S) * t
                pts.append(b + outv * o * T + fv * f * T)
            out.append(np.array(pts))
        elif kind == "limb":
            A, B = P[JOINT[spec["a"]][i]], P[JOINT[spec["b"]][i]]
            seg = B - A
            n_len = float(np.linalg.norm(seg)) + 1e-6
            u = seg / n_len
            n = np.array([-u[1], u[0]])
            nf = n if np.dot(n, fv) > 0 else -n
            left, right = [], []
            for k in range(13):
                q = k / 12
                t = spec["t0"] + (spec["t1"] - spec["t0"]) * q
                c = A + seg * t + nf * spec.get("front", 0) * T
                w = (spec["w0"] + (spec["w1"] - spec["w0"]) * q + spec.get("bulge", 0) * np.sin(np.pi * q)) * T / 2
                left.append(c + n * w)
                right.append(c - n * w)
            out.append(np.array(left + right[::-1]))
        elif kind == "blob":
            c = P[JOINT[spec["at"]][i]] + outv * spec.get("out", 0) * T + down * spec.get("down", 0) * T \
                + fv * spec.get("front", 0) * T
            ang = np.degrees(np.arctan2(down[1], down[0])) - 90
            poly = cv2.ellipse2Poly((int(c[0]), int(c[1])), (max(1, int(spec["rx"] * T)), max(1, int(spec["ry"] * T))),
                                    int(ang), 0, 360, 12)
            out.append(poly.astype(float))
    return [p.astype(np.int32) for p in out]


def view_key(camera_angle):
    return "side" if camera_angle.startswith("side") else camera_angle
