"""Compose the Reel: footage (scaled and padded only, never altered), muscle overlays, brackets, cards, audio."""
import json
import os
import subprocess
import time
from pathlib import Path

import cv2
import numpy as np
import yaml

from . import body3d
from . import cards as cardlib
from .geometry import overlay_alpha
from .media import BT709, SR, read_audio
from .plan import Plan, exercise_of  # noqa: F401 (exercise_of is re-exported for queue_worker)
from .reps import choose_pauses, find_reps, rep_curve, rep_level, signals, strength
from .templates import LEG_MUSCLES, lead_sides, polygons, view_key

REPO = Path(__file__).resolve().parents[4]
OW, OH, FPS = 1080, 1920, 30
# Instagram draws its own UI over every Reel (top bar; caption, profile and audio at the bottom; buttons down the
# right). Meta's Reels spec: keep the top 14%, bottom 35% and 6% each side free of text and logos. Our own guide
# (packages/content/site/guides.yaml) tells trainers the same.
SAFE_TOP, SAFE_BOTTOM, SAFE_SIDE = 270, 672, 65
# Fallback band for a pause card only when nothing inside the safe zone avoids the red area (the no-cover rule wins).
RELAX_TOP, RELAX_BOTTOM = 150, 360
ROLE = {"primary": "Primary mover", "secondary": "Secondary", "assist": "Assisting"}


def load_yaml(rel):
    return yaml.safe_load((REPO / rel).read_text())


def _bgr(rgb):
    return np.array(rgb[::-1], np.float32)


def draw_overlay(canvas, polys, alpha, color, feather):
    """Soft-edged transparent red, no outline. The mask is blurred at half resolution (4x cheaper, same look)."""
    if not polys or alpha <= 0.01:
        return
    allp = np.concatenate(polys)
    pad = int(3 * feather) + 2
    x0, y0 = np.maximum(allp.min(0) - pad, 0)
    x1, y1 = np.minimum(allp.max(0) + pad, [OW, OH])
    if x1 - x0 < 4 or y1 - y0 < 4:
        return
    w2, h2 = (x1 - x0) // 2, (y1 - y0) // 2
    mask = np.zeros((h2, w2), np.uint8)
    cv2.fillPoly(mask, [((p - [x0, y0]) // 2).astype(np.int32) for p in polys], 255, cv2.LINE_AA)
    mask = cv2.GaussianBlur(mask, (0, 0), sigmaX=max(1.0, feather / 2))
    mask = cv2.resize(mask, (x1 - x0, y1 - y0), interpolation=cv2.INTER_LINEAR)
    a = mask.astype(np.float32)[..., None] * (alpha / 255.0)
    roi = canvas[y0:y1, x0:x1].astype(np.float32)
    canvas[y0:y1, x0:x1] = (roi + (color - roi) * a).astype(np.uint8)


def draw_brackets(canvas, box, color, thick, frac):
    x0, y0, x1, y1 = [int(v) for v in box]
    ln = int(frac * min(x1 - x0, y1 - y0))
    c = tuple(int(v) for v in color)
    for (x, y, dx, dy) in ((x0, y0, 1, 1), (x1, y0, -1, 1), (x0, y1, 1, -1), (x1, y1, -1, -1)):
        cv2.line(canvas, (x, y), (x + dx * ln, y), c, thick, cv2.LINE_AA)
        cv2.line(canvas, (x, y), (x, y + dy * ln), c, thick, cv2.LINE_AA)


def fit_safe(bgra):
    """Scale a card down (never up) so it fits inside Instagram's safe zone: 6% clear each side, and between the
    top 14% and the bottom 35% for tall cards like the end summary."""
    h, w = bgra.shape[:2]
    s = min(1.0, (OW - 2 * SAFE_SIDE) / w, (OH - SAFE_TOP - SAFE_BOTTOM) / h)
    return bgra if s >= 0.999 else cv2.resize(bgra, (int(w * s), int(h * s)), interpolation=cv2.INTER_AREA)


class Card:
    """A card PNG with its alpha blend precomputed once (it is pasted on hundreds of frames)."""

    def __init__(self, bgra):
        self.h, self.w = bgra.shape[:2]
        a = bgra[..., 3:4].astype(np.float32) / 255.0
        self.inv = 1.0 - a
        self.pre = bgra[..., :3].astype(np.float32) * a

    def paste(self, canvas, x, y):
        x0, y0, x1, y1 = max(x, 0), max(y, 0), min(x + self.w, OW), min(y + self.h, OH)
        if x1 <= x0 or y1 <= y0:
            return
        sl = (slice(y0 - y, y1 - y), slice(x0 - x, x1 - x))
        roi = canvas[y0:y1, x0:x1].astype(np.float32)
        canvas[y0:y1, x0:x1] = (roi * self.inv[sl] + self.pre[sl]).astype(np.uint8)


def overlaps(a, b):
    return not (a[2] <= b[0] or b[2] <= a[0] or a[3] <= b[1] or b[3] <= a[1])


LOGO_MAX, LOGO_MARGIN = 150, 48
CORNERS = ("top_left", "top_right", "bottom_left", "bottom_right")


# Where style folders live. Previews of draft styles point this at packages/styles-draft (not live in the app).
STYLES_DIR = os.environ.get("MUSCLIT_STYLES_DIR", "packages/styles")
SECONDARY = 0.75  # secondary muscles are drawn at 75% of a primary's strength during playback
INTRO_FRAMES = int(2.5 * FPS)  # the header introduces the exercise for the first 2.5 s, then shows only in pauses


def load_peaks():
    """packages/catalogue/peaks.yaml: where in each rep a muscle works hardest (missing file or entry: the key point)."""
    try:
        return load_yaml("packages/catalogue/peaks.yaml") or {}
    except FileNotFoundError:
        return {}



def pause_options(Ls, ok, ex, ai_pauses=()):
    """Rep extremes the trainer can pause on (valid overlay, not in the first or last half second: a clip that starts
    mid-rep would open on a freeze, and the end card follows the last) and the default pauses."""
    N = len(Ls)
    peaks = find_reps(rep_curve(Ls, ex), ex["pause_at"])
    valid = [int(p) for p in peaks if ok[p] and p < N - FPS // 2]
    valid = [p for p in valid if p >= FPS // 2] or valid
    return [int(p) for p in peaks], valid, choose_pauses(list(ai_pauses), valid)


def load_logo(path):
    img = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
    if img is None:
        return None
    if img.ndim == 2:
        img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGRA)
    elif img.shape[2] == 3:
        img = cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)
    s = LOGO_MAX / max(img.shape[:2])
    return Card(cv2.resize(img, (max(1, int(img.shape[1] * s)), max(1, int(img.shape[0] * s))), interpolation=cv2.INTER_AREA))


def logo_rect(logo, corner):
    m = max(LOGO_MARGIN, SAFE_SIDE)
    x = m if corner.endswith("left") else OW - m - logo.w
    y = SAFE_TOP if corner.startswith("top") else OH - SAFE_BOTTOM - logo.h
    return (x, y, x + logo.w, y + logo.h)


class Composer:
    """Everything needed to draw any output frame of one Reel in one style. Used for the full render and for the
    single-frame style previews on the Check and choose screen."""

    def __init__(self, job_dir, plan: Plan, style_id, logo_path=None, logo_corner="top_right"):
        self.job = job = Path(job_dir)
        self.plan, self.style_id = plan, style_id
        self.analysis = analysis = json.loads((job / "analysis.json").read_text())
        npz = np.load(job / "landmarks.npz")
        self.Ls = Ls = npz["smooth"]
        self.N = N = len(Ls)
        self.ok = ok = npz["overlay_ok"] if "overlay_ok" in npz.files else np.ones(N, bool)
        self.amul = overlay_alpha(ok)
        self.cat = cat = load_yaml("packages/catalogue/catalogue.yaml")
        self.tpl = tpl = load_yaml("packages/catalogue/templates.yaml")
        self.style = load_yaml(f"{STYLES_DIR}/{style_id}/style.yaml")
        self.ex = ex = exercise_of(cat, plan)
        geo = analysis.get("geometry") or {}
        self.view = view = geo.get("view") or view_key(plan.camera_angle)  # body points decide the template view
        self.near, self.facing = geo.get("near", "L"), geo.get("facing", 1)
        self.W, self.H = W, H = analysis["norm"]["w"], analysis["norm"]["h"]
        s = min(OW / W, OH / H)
        self.ow, self.oh = ow, oh = int(round(W * s)) // 2 * 2, int(round(H * s)) // 2 * 2
        self.ox, self.oy = ox, oy = (OW - ow) // 2, (OH - oh) // 2
        self.same_size = (ow, oh, ox, oy) == (W, H, 0, 0)
        self.P_all = P_all = Ls[..., :2] * [ow, oh] + [ox, oy]
        self.torso = np.linalg.norm((P_all[:, 23] + P_all[:, 24]) / 2 - (P_all[:, 11] + P_all[:, 12]) / 2, axis=1)
        # Split-stance lifts: leg overlays follow the front (working) leg, not just the leg nearer the camera.
        self.lead = lead_sides(P_all, self.facing, self.near, self.torso) if view == "side" and ex.get("lead_leg") else None
        peaks, valid, self.pauses = pause_options(Ls, ok, ex, plan.pause_frames)
        self.peaks = np.array(peaks, int)
        # Overlay timing during playback (D68, D69): each muscle is lit around the point of the rep where it works
        # hardest (packages/catalogue/peaks.yaml; default: the key point), and off for the rest of the rep.
        self.level = rep_level(rep_curve(Ls, ex), ex["pause_at"], peaks)
        # catalogue exercises: researched peaks (peaks.yaml); AI-described ones: the AI's estimate (D74)
        peak_src = load_peaks().get(plan.exercise_id) or ex.get("peaks") or {}
        self.peak_of = {mid: float(v.get("peak", 1.0)) for mid, v in peak_src.items()}
        self.reps_total = max(1, len(peaks))
        order = {"primary": 0, "secondary": 1, "assist": 2}
        self.picks = picks = sorted(plan.muscles, key=lambda m: order[m.role])
        self.drawable = drawable = [m for m in picks if view in tpl.get(m.id, {})]
        self.skipped = [m.id for m in picks if m not in drawable]
        self.focus_seq = focus_seq = [m for m in drawable if m.role != "assist"] or drawable
        # Playback shows the primary and secondary muscles, each on its own timing, so the work visibly moves through
        # the rep; secondaries are drawn a little lighter.
        self.play = [m for m in drawable if m.role in ("primary", "secondary")] or focus_seq[:1]
        self.logo = load_logo(logo_path) if logo_path else None
        self.logo_corner = logo_corner if logo_corner in CORNERS else "top_right"
        self.imgs = None
        self.log = {"header_hidden_frames": 0, "logo_hidden_frames": 0, "card_slots": {}, "overlap_violations": 0}
        self.ema = {"box": None}
        self.pad_canvas = np.empty((OH, OW, 3), np.uint8)
        self.pad_canvas[:] = np.array(self.style["pad_color"][::-1], np.uint8)

    def card_snippets(self):
        style, cat, plan = self.style, self.cat, self.plan
        c_vals = {"group": self.ex.get("group", "Training"), "exercise": plan.display_name,
                  "exercise_upper": plan.display_name.upper(), "reps": self.reps_total}
        snippets = {f"header_{r}": cardlib.fill(style["cards"]["header"], {**c_vals, "rep": r})
                    for r in range(1, self.reps_total + 1)}
        for m in self.focus_seq:
            mm = cat["muscles"][m.id]
            snippets[f"muscle_{m.id}"] = cardlib.fill(style["cards"]["muscle"], {
                **c_vals, "muscle": mm["name"], "short": mm["short"], "short_upper": mm["short"].upper(),
                "role": ROLE[m.role], "cue": m.cue, "muscle_id": m.id})
        items = "".join(cardlib.fill(style["cards"]["end_item"], {"muscle": cat["muscles"][m.id]["name"],
                                                                  "short_upper": cat["muscles"][m.id]["short"].upper(),
                                                                  "role": ROLE[m.role], "muscle_id": m.id})
                        for m in self.picks)
        snippets["end"] = cardlib.fill(style["cards"]["end"], {**c_vals, "items": items})
        return snippets

    def set_cards(self, bgra):
        """bgra: {name: image} from cards.render / render_many. Also fixes the header position once per clip."""
        self.imgs = imgs = {k: Card(fit_safe(v)) for k, v in bgra.items()}
        Ls, P_all = self.Ls, self.P_all
        hx, hy = self.style["slots"]["header"]["x"], self.style["slots"]["header"]["y"]
        self.hx, self.hy = (0 if hx == 0 else max(hx, SAFE_SIDE)), max(hy, SAFE_TOP)  # inside Instagram's safe zone
        # Free space around the whole body (hands, held weights, feet), measured once per clip so cards don't jump.
        vis = Ls[..., 3] > 0.5
        ys = np.where(vis, P_all[..., 1], np.nan)
        body_top = float(np.nanpercentile(np.nanmin(ys, 1), 5)) - 0.06 * OH
        body_bot = float(np.nanpercentile(np.nanmax(ys, 1), 95)) + 0.02 * OH
        xs = np.where(vis, P_all[..., 0], np.nan)
        self.body_box = (float(np.nanpercentile(np.nanmin(xs, 1), 5)), body_top,
                         float(np.nanpercentile(np.nanmax(xs, 1), 95)), body_bot)
        h_h, h_w = imgs["header_1"].h, imgs["header_1"].w
        if body_top - SAFE_TOP >= h_h:
            self.hy = SAFE_TOP
        elif (OH - SAFE_BOTTOM) - body_bot >= h_h:
            self.hy = int(body_bot) + 10
        self.log["header_y"] = int(self.hy)
        # Intro header only if it never covers the head or hands in those frames (no flicker on and off).
        hx0 = (OW - h_w) // 2 if self.hx == 0 and h_w < OW else self.hx
        hh = [0, 15, 16, 17, 18, 19, 20]
        n = min(INTRO_FRAMES, len(Ls))
        pts, vis = P_all[:n, hh], Ls[:n, hh, 3] > 0.5
        inside = (pts[..., 0] > hx0) & (pts[..., 0] < hx0 + h_w) & (pts[..., 1] > self.hy - 0.04 * OH) & \
                 (pts[..., 1] < self.hy + h_h + 0.04 * OH) & vis
        self.intro_header_ok = not bool(inside.any())

    def render_cards(self):
        self.set_cards(cardlib.render(self.style, self.card_snippets(), self.job / "cards" / self.style_id))

    def base(self, frame):
        if self.same_size:
            return frame.copy()
        canvas = self.pad_canvas.copy()
        canvas[self.oy:self.oy + self.oh, self.ox:self.ox + self.ow] = frame if (self.W, self.H) == (self.ow, self.oh) else \
            cv2.resize(frame, (self.ow, self.oh), interpolation=cv2.INTER_LINEAR)
        return canvas

    def strength_at(self, m, f):
        """Overlay strength of muscle m at frame f during playback (1 if no reps were found, as before)."""
        if self.level is None:
            return 1.0
        s = float(strength(self.level[f], self.peak_of.get(m.id, 1.0)))
        return s if m.role == "primary" else SECONDARY * s

    def muscle_polys(self, f, ids):
        P = self.P_all[f]
        side = lambda mid: self.lead[f] if self.lead is not None and mid in LEG_MUSCLES else self.near
        return [polygons(P, self.tpl[mid][self.view], side(mid), self.facing) for mid in ids]

    def box_of(self, polys, f):
        allp = np.concatenate(polys)
        mg = self.style["brackets"]["margin"] * self.torso[f]
        return np.array([allp[:, 0].min() - mg, allp[:, 1].min() - mg, allp[:, 0].max() + mg, allp[:, 1].max() + mg])

    def compose(self, frame, f, mode, focus=None):
        imgs, log, ov, br, P_all, Ls = self.imgs, self.log, self.style["overlay"], self.style["brackets"], self.P_all, self.Ls
        c = self.base(frame)
        rep = int(np.clip(np.searchsorted(self.peaks, f, side="right"), 1, self.reps_total))
        box = None
        if mode == "play":
            items = [(m, self.strength_at(m, f)) for m in self.play]
            items = [(m, s) for m, s in items if s > 0.02]
        else:
            items = [(focus, 1.0)] if mode == "hold" else []  # pauses always show the muscle at full strength
        if items and self.amul[f] > 0.01:  # overlays off where the body faces the camera (D33)
            per = self.muscle_polys(f, [m.id for m, _ in items])
            base = ov["alpha_play" if mode == "play" else "alpha_focus"] * self.amul[f]
            groups = {}
            for (m, s), ps in zip(items, per):  # one blend per strength level: same cost as before when timings match
                groups.setdefault(round(s, 2), []).extend(ps)
            for s, polys in groups.items():
                draw_overlay(c, polys, base * s, _bgr(ov["color"]), ov["feather"] * self.torso[f])
            j = max(range(len(items)), key=lambda k: items[k][1])  # brackets frame the muscle working hardest now
            bpolys, act = per[j], items[j][1]
            if bpolys and self.amul[f] > 0.5 and act > 0.5:
                box = self.box_of(bpolys, f)
                if mode == "play":
                    self.ema["box"] = box if self.ema["box"] is None else 0.65 * self.ema["box"] + 0.35 * box
                    box = self.ema["box"]
                draw_brackets(c, box, tuple(int(v) for v in br["color"][::-1]), br["thickness"], br["length"])  # RGB in YAML, BGR for OpenCV
        elif mode == "play":
            self.ema["box"] = None
        taken = [box] if box is not None else []
        header = imgs.get(f"header_{rep}")
        hrect = None
        # The header (exercise + rep count) shows during pauses and for a short intro only, so normal playback leaves
        # the person clear apart from the red overlay. In the intro it shows only if it stays off the head and hands.
        show_header = mode == "hold" or (mode == "play" and f < INTRO_FRAMES and self.intro_header_ok)
        if header is not None and show_header:
            hx, hy = self.hx, self.hy
            hxx = (OW - header.w) // 2 if hx == 0 and header.w < OW else hx
            hrect = (hxx, hy, hxx + header.w, hy + header.h)
            hh = [0, 15, 16, 17, 18, 19, 20]  # head and hands only
            pts = P_all[f, hh][Ls[f, hh, 3] > 0.5]
            hand_or_head = np.any((pts[:, 0] > hrect[0]) & (pts[:, 0] < hrect[2]) &
                                                     (pts[:, 1] > hrect[1] - 0.04 * OH) & (pts[:, 1] < hrect[3] + 0.04 * OH))
            if (box is not None and overlaps(hrect, box)) or hand_or_head:
                log["header_hidden_frames"] += 1  # never cover the red area, its brackets, the head or the hands
                hrect = None
            else:
                header.paste(c, hxx, hy)
                taken.append(hrect)
        if mode == "hold":
            card = imgs[f"muscle_{focus.id}"]
            x = (OW - card.w) // 2
            best = None
            # Instagram's safe zone first; if every slot there would cover the red area, use a slightly relaxed band
            # (still clear of the very top and the caption line) before ever breaking the no-cover rule.
            for tier, (top, bottom) in enumerate(((SAFE_TOP, SAFE_BOTTOM), (RELAX_TOP, RELAX_BOTTOM))):
                ys_c = {"bottom": OH - bottom - card.h, "middle": (OH - card.h) // 2, "top": top}
                if hrect:
                    ys_c["below_header"] = hrect[3] + 24
                    ys_c["above_header"] = hrect[1] - 24 - card.h
                best_score = None
                for name, y in ys_c.items():
                    r = (x, y, x + card.w, y + card.h)
                    if y < top or r[3] > OH - bottom + 2 or (box is not None and overlaps(r, box)) \
                            or (hrect and overlaps(r, hrect)):
                        continue
                    score = max(0, min(r[2], self.body_box[2]) - max(r[0], self.body_box[0])) * \
                        max(0, min(r[3], self.body_box[3]) - max(r[1], self.body_box[1]))  # prefer free space
                    if best_score is None or score < best_score:
                        best, best_score = (name if tier == 0 else f"{name}_relaxed", r), score
                if best is not None:
                    break
            if best is None:
                log["overlap_violations"] += 1
                y = OH - SAFE_BOTTOM - card.h
                best = ("bottom", (x, y, x + card.w, y + card.h))
            log["card_slots"][focus.id] = best[0]
            card.paste(c, best[1][0], best[1][1])
            taken.append(best[1])
        if mode == "end":
            card = imgs["end"]
            r = ((OW - card.w) // 2, SAFE_TOP + max(0, (OH - SAFE_TOP - SAFE_BOTTOM - card.h) // 2))  # centred in the safe band
            card.paste(c, *r)
            taken.append((r[0], r[1], r[0] + card.w, r[1] + card.h))
        if self.logo is not None:  # the logo never covers the red area, brackets or a card: it steps aside that frame
            lr = logo_rect(self.logo, self.logo_corner)
            if any(overlaps(lr, t) for t in taken):
                log["logo_hidden_frames"] += 1
            else:
                self.logo.paste(c, lr[0], lr[1])
        return c

    def spin_frames(self, frame, f, held, views, imgs):
        """The 3D turn-around after the pause at f (D79): hand-over from the paused frame, the 3D frames with the style's
        header card while the camera turns (only where it stays off the body), the logo as usual, then hand-over to
        playback. The 3D frames already hold the frozen footage underneath. At both ends a scan line hands over between
        the 2D frame (above it) and the 3D frame (below it), so the hologram grows out of the trainer and back."""
        rep = int(np.clip(np.searchsorted(self.peaks, f, side="right"), 1, self.reps_total))
        header, play = self.imgs.get(f"header_{rep}"), None
        rows = np.arange(OH, dtype=np.float32)
        for k, (v, img) in enumerate(zip(views, imgs)):
            pad = 0.04 * OH
            box = (v["box"][0] - pad, v["box"][1] - pad, v["box"][2] + pad, v["box"][3] + pad)
            taken = [box]
            a = v.get("card", 0.0)
            if header is not None and a > 0:
                hxx = (OW - header.w) // 2 if self.hx == 0 and header.w < OW else self.hx
                hrect = (hxx, self.hy, hxx + header.w, self.hy + header.h)
                if overlaps(hrect, box):
                    self.log["header_hidden_frames"] += 1
                else:
                    with_card = img.copy()
                    header.paste(with_card, hxx, self.hy)
                    img = with_card if a >= 1 else cv2.addWeighted(img, 1 - a, with_card, a, 0)
                    taken.append(hrect)
            if self.logo is not None:
                lr = logo_rect(self.logo, self.logo_corner)
                if any(overlaps(lr, t) for t in taken):
                    self.log["logo_hidden_frames"] += 1
                else:
                    self.logo.paste(img, lr[0], lr[1])
            if v["wipe"] is not None:  # 3D below the scan line, the paused / playing frame above it
                play = self.compose(frame, f, "play") if play is None else play
                flat = play if v["hp"] >= 1 else cv2.addWeighted(held, 1 - v["hp"], play, v["hp"], 0)
                feather = 0.012 * OH
                a3 = np.clip((rows - v["wipe"] + feather) / (2 * feather), 0, 1)[:, None, None]
                img = (flat * (1 - a3) + img * a3).astype(np.uint8)
            yield img

    def hold_frame(self, frame, f):
        """The paused look at frame f with the first focus muscle (the style preview)."""
        return self.compose(frame, f, "hold", self.focus_seq[0]) if self.focus_seq else self.compose(frame, f, "play")


def preview(job_dir, plan: Plan, style_ids, frame_bgr, f, out_dir, logo_path=None, logo_corner="top_right"):
    """One paused frame per style, all cards rasterised in a single Chromium run. Returns {style_id: jpg path}."""
    comps = [Composer(job_dir, plan, sid, logo_path, logo_corner) for sid in style_ids]
    out = Path(out_dir)
    for comp, imgs in zip(comps, cardlib.render_many([(c.style, c.card_snippets(), out / "cards" / c.style_id) for c in comps])):
        comp.set_cards(imgs)
    paths = {}
    for comp in comps:
        p = out / f"{comp.style_id}.jpg"
        cv2.imwrite(str(p), cv2.resize(comp.hold_frame(frame_bgr, f), (540, 960), interpolation=cv2.INTER_AREA),
                    [cv2.IMWRITE_JPEG_QUALITY, 82])
        paths[comp.style_id] = str(p)
    return paths


def render(job_dir, plan: Plan, style_id, out_path, preset="veryfast", logo_path=None, logo_corner="top_right",
           sound=True, spin=False, on_progress=lambda frac: None):
    t_start = time.time()
    comp = Composer(job_dir, plan, style_id, logo_path, logo_corner)
    job, N, W, H, style = comp.job, comp.N, comp.W, comp.H, comp.style
    t0 = time.time()
    comp.render_cards()
    t_cards = time.time() - t0
    focus_seq, pauses, compose = comp.focus_seq, comp.pauses, comp.compose

    hold_n, end_n = int(style["hold_s"] * FPS), int(style["end_s"] * FPS)
    # 3D turn-around (D79): fitted and drawn in the background while the rest renders
    spin_f = body3d.pick_frame(comp.Ls, pauses) if spin and focus_seq and body3d.available() else None
    sp = body3d.Spin(job / "normalized.mp4", spin_f, W, H, N, plan.body, body3d.levels(plan), style,
                     (comp.ow / W, comp.ox, comp.oy, OW, OH), comp.base,
                     sym=(not (comp.ex.get("filming") or {}).get("one_arm"), not comp.ex.get("lead_leg"))) if spin_f is not None else None
    spin_log = {"asked": bool(spin), "frame": spin_f, "shown": False}
    w3d = 3 * body3d.N_FRAMES if sp is not None else 0  # a 3D frame costs about three normal ones

    def done_frac(f):
        return (f + (3 * len(sp.frames) if sp is not None else 0)) / (N + w3d)
    tmp_video = job / f"_{style_id}_video.mp4"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{OW}x{OH}",
                            "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", preset, "-crf", "18",
                            "-profile:v", "high", "-pix_fmt", "yuv420p", *BT709, "-movflags", "+faststart", str(tmp_video)], stdin=subprocess.PIPE)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(job / "normalized.mp4"), "-f", "rawvideo",
                            "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE, bufsize=W * H * 3 * 2)
    fsize = W * H * 3
    src_map = []  # source frame for each output frame (drives the audio)
    pause_set = {p: k for k, p in enumerate(pauses)}
    preview_img, last, last_f = None, None, 0
    for f in range(N):
        buf = dec.stdout.read(fsize)
        if len(buf) < fsize:
            break
        frame = np.frombuffer(buf, np.uint8).reshape(H, W, 3)
        last, last_f = frame, f
        enc.stdin.write(compose(frame, f, "play").data)
        src_map.append(f)
        if f in pause_set and focus_seq:
            focus = focus_seq[pause_set[f] % len(focus_seq)]
            held = compose(frame, f, "hold", focus)
            if preview_img is None:
                preview_img = held
            for k in range(hold_n):
                enc.stdin.write(held.data)
                src_map.append(max(0, f - hold_n + k))
            got = sp.result(lambda: on_progress(done_frac(f))) if sp is not None and f == spin_f else None
            if got:
                span = max(15, min(f, body3d.N_FRAMES))  # the sound loops over the moments before the pause
                spin_log["out"] = len(src_map)  # the Reel frame where the turn-around starts
                for k, img in enumerate(comp.spin_frames(frame, f, held, *got)):
                    enc.stdin.write(np.ascontiguousarray(img).data)
                    src_map.append(max(0, f - span + k % span))
                spin_log["shown"] = True
        if f % 30 == 0:
            on_progress(done_frac(f))
    dec.stdout.close()
    dec.wait()
    endf = compose(last, last_f, "end")
    for k in range(end_n):
        enc.stdin.write(endf.data)
        src_map.append(max(0, N - 1 - end_n + k))
    enc.stdin.close()
    enc.wait()
    t_video = time.time() - t0 - t_cards
    on_progress(1.0)

    # audio: replay the moment before each pause (with short crossfades), then loudness-normalise to -14 LUFS
    audio = read_audio(str(job / "normalized.mp4")) if sound else None
    spf, xf = SR // FPS, 384
    if audio is not None and len(audio):
        chunks, prev = [], None
        ramp = np.linspace(0, 1, xf, dtype=np.float32)[:, None]
        for sf in src_map:
            a0 = sf * spf
            if prev is not None and sf != prev + 1 and chunks and a0 >= xf:
                seg = audio[a0 - xf:a0 + spf]
                if len(seg) == spf + xf:
                    chunks[-1][-xf:] = chunks[-1][-xf:] * (1 - ramp) + seg[:xf] * ramp
                    chunks.append(seg[xf:].copy())
                    prev = sf
                    continue
            seg = audio[a0:a0 + spf]
            chunks.append(np.pad(seg, ((0, spf - len(seg)), (0, 0))).copy())
            prev = sf
        raw = job / f"_{style_id}_audio.f32"
        np.concatenate(chunks).astype(np.float32).tofile(raw)
        a_in = ["-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", str(raw)]
        a_filter = ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"]
    else:
        a_in, a_filter = ["-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=stereo"], []
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp_video), *a_in, *a_filter,
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", str(SR), "-shortest", "-movflags", "+faststart",
                    str(out_path)], check=True)
    for p in (tmp_video, job / f"_{style_id}_audio.f32"):
        p.unlink(missing_ok=True)
    if preview_img is not None:
        cv2.imwrite(str(Path(out_path).with_suffix(".preview.jpg")), preview_img, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return {"style": style_id, "out": str(out_path), "frames_out": len(src_map), "seconds_out": round(len(src_map) / FPS, 1),
            "reps_found": int(len(comp.peaks)), "rep_frames": [int(p) for p in comp.peaks], "pauses": pauses,
            "focus": [m.id for m in focus_seq], "no_template_for_view": comp.skipped, "view": comp.view,
            "geometry": {"near": comp.near, "facing": comp.facing}, "overlay_off_share": round(float(1 - comp.ok.mean()), 3),
            "angle_recommended": comp.view in comp.ex.get("views", [comp.view]), "has_audio": audio is not None,
            "logo": comp.logo is not None, "preset": preset, **comp.log, "spin": {**spin_log, **(sp.info if sp else {})},
            "timing_s": {"cards": round(t_cards, 1), "video": round(t_video, 1), "total": round(time.time() - t_start, 1)}}
