"""Compose the Reel: footage (scaled and padded only, never altered), muscle overlays, brackets, cards, audio."""
import json
import subprocess
import time
from pathlib import Path

import cv2
import numpy as np
import yaml

from . import cards as cardlib
from .geometry import overlay_alpha
from .media import SR, read_audio
from .plan import Plan
from .reps import choose_pauses, find_reps, signals
from .templates import polygons, view_key

REPO = Path(__file__).resolve().parents[4]
OW, OH, FPS = 1080, 1920, 30
SAFE_TOP, SAFE_BOTTOM = 150, 330  # keep cards clear of Instagram's own UI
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


def render(job_dir, plan: Plan, style_id, out_path, preset="veryfast"):
    t_start = time.time()
    job = Path(job_dir)
    analysis = json.loads((job / "analysis.json").read_text())
    npz = np.load(job / "landmarks.npz")
    Ls = npz["smooth"]
    N = len(Ls)
    ok = npz["overlay_ok"] if "overlay_ok" in npz.files else np.ones(N, bool)
    amul = overlay_alpha(ok)
    cat = load_yaml("packages/catalogue/catalogue.yaml")
    tpl = load_yaml("packages/catalogue/templates.yaml")
    style = load_yaml(f"packages/styles/{style_id}/style.yaml")
    ex = cat["exercises"].get(plan.exercise_id, {"name": plan.display_name, "group": "Training",
                                                  "rep_signal": "wrist_y", "pause_at": "min", "views": []})
    geo = analysis.get("geometry") or {}
    view = geo.get("view") or view_key(plan.camera_angle)  # body points decide the template view
    near, facing = geo.get("near", "L"), geo.get("facing", 1)
    W, H = analysis["norm"]["w"], analysis["norm"]["h"]
    s = min(OW / W, OH / H)
    ow, oh = int(round(W * s)) // 2 * 2, int(round(H * s)) // 2 * 2
    ox, oy = (OW - ow) // 2, (OH - oh) // 2
    same_size = (ow, oh, ox, oy) == (W, H, 0, 0)
    P_all = Ls[..., :2] * [ow, oh] + [ox, oy]
    torso = np.linalg.norm((P_all[:, 23] + P_all[:, 24]) / 2 - (P_all[:, 11] + P_all[:, 12]) / 2, axis=1)

    peaks = find_reps(signals(Ls)[ex["rep_signal"]], ex["pause_at"])
    pauses = choose_pauses(plan.pause_frames, [p for p in peaks if ok[p] and p < N - FPS // 2])
    reps_total = max(1, len(peaks))
    order = {"primary": 0, "secondary": 1, "assist": 2}
    picks = sorted(plan.muscles, key=lambda m: order[m.role])
    drawable = [m for m in picks if view in tpl.get(m.id, {})]
    skipped = [m.id for m in picks if m not in drawable]
    focus_seq = [m for m in drawable if m.role != "assist"] or drawable
    play = [m for m in drawable if m.role == "primary"] or focus_seq[:1]

    # cards
    c_vals = {"group": ex.get("group", "Training"), "exercise": plan.display_name,
              "exercise_upper": plan.display_name.upper(), "reps": reps_total}
    snippets = {f"header_{r}": cardlib.fill(style["cards"]["header"], {**c_vals, "rep": r}) for r in range(1, reps_total + 1)}
    for m in focus_seq:
        mm = cat["muscles"][m.id]
        snippets[f"muscle_{m.id}"] = cardlib.fill(style["cards"]["muscle"], {
            **c_vals, "muscle": mm["name"], "short": mm["short"], "short_upper": mm["short"].upper(),
            "role": ROLE[m.role], "cue": m.cue})
    items = "".join(cardlib.fill(style["cards"]["end_item"], {"muscle": cat["muscles"][m.id]["name"],
                                                              "short_upper": cat["muscles"][m.id]["short"].upper(),
                                                              "role": ROLE[m.role]}) for m in picks)
    snippets["end"] = cardlib.fill(style["cards"]["end"], {**c_vals, "items": items})
    t0 = time.time()
    imgs = {k: Card(v) for k, v in cardlib.render(style, snippets, job / "cards" / style_id).items()}
    t_cards = time.time() - t0

    ov, br = style["overlay"], style["brackets"]
    red = _bgr(ov["color"])
    pad_color = np.array(style["pad_color"][::-1], np.uint8)
    hx, hy = style["slots"]["header"]["x"], style["slots"]["header"]["y"]
    log = {"header_hidden_frames": 0, "card_slots": {}, "overlap_violations": 0}
    ema = {"box": None}

    # Free space around the whole body (hands, held weights, feet), measured once per clip so cards don't jump.
    vis = Ls[..., 3] > 0.5
    ys = np.where(vis, P_all[..., 1], np.nan)
    body_top = float(np.nanpercentile(np.nanmin(ys, 1), 5)) - 0.06 * OH
    body_bot = float(np.nanpercentile(np.nanmax(ys, 1), 95)) + 0.02 * OH
    xs = np.where(vis, P_all[..., 0], np.nan)
    body_box = (float(np.nanpercentile(np.nanmin(xs, 1), 5)), body_top,
                float(np.nanpercentile(np.nanmax(xs, 1), 95)), body_bot)
    h_h = imgs["header_1"].h
    if body_top - SAFE_TOP >= h_h:
        hy = SAFE_TOP
    elif (OH - SAFE_BOTTOM) - body_bot >= h_h:
        hy = int(body_bot) + 10
    log["header_y"] = int(hy)

    def area(a, b):
        return max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))

    pad_canvas = np.empty((OH, OW, 3), np.uint8)
    pad_canvas[:] = pad_color

    def base(frame):
        if same_size:
            return frame.copy()
        canvas = pad_canvas.copy()
        canvas[oy:oy + oh, ox:ox + ow] = frame if (W, H) == (ow, oh) else \
            cv2.resize(frame, (ow, oh), interpolation=cv2.INTER_LINEAR)
        return canvas

    def muscle_polys(f, ids):
        P = P_all[f]
        return [polygons(P, tpl[mid][view], near, facing) for mid in ids]

    def box_of(polys, f):
        allp = np.concatenate(polys)
        mg = br["margin"] * torso[f]
        return np.array([allp[:, 0].min() - mg, allp[:, 1].min() - mg, allp[:, 0].max() + mg, allp[:, 1].max() + mg])

    def compose(frame, f, mode, focus=None):
        c = base(frame)
        rep = int(np.clip(np.searchsorted(peaks, f, side="right"), 1, reps_total))
        box = None
        if mode in ("play", "hold") and amul[f] > 0.01:  # overlays off where the body faces the camera (D33)
            ids = [m.id for m in play] if mode == "play" else [focus.id]
            per = muscle_polys(f, ids)
            polys = [p for ps in per for p in ps]
            alpha = ov["alpha_play" if mode == "play" else "alpha_focus"] * amul[f]
            draw_overlay(c, polys, alpha, red, ov["feather"] * torso[f])
            bpolys = per[0] if per else []  # brackets frame one muscle
            if bpolys and amul[f] > 0.5:
                box = box_of(bpolys, f)
                if mode == "play":
                    ema["box"] = box if ema["box"] is None else 0.65 * ema["box"] + 0.35 * box
                    box = ema["box"]
                draw_brackets(c, box, br["color"], br["thickness"], br["length"])
        elif mode == "play":
            ema["box"] = None
        header = imgs.get(f"header_{rep}")
        hrect = None
        if header is not None and mode != "end":
            hxx = (OW - header.w) // 2 if hx == 0 and header.w < OW else hx
            hrect = (hxx, hy, hxx + header.w, hy + header.h)
            hh = [0, 15, 16, 17, 18, 19, 20]  # head and hands only
            pts = P_all[f, hh][Ls[f, hh, 3] > 0.5]
            hand_or_head = mode == "hold" and np.any((pts[:, 0] > hrect[0]) & (pts[:, 0] < hrect[2]) &
                                                     (pts[:, 1] > hrect[1] - 0.04 * OH) & (pts[:, 1] < hrect[3] + 0.04 * OH))
            if (box is not None and overlaps(hrect, box)) or hand_or_head:
                log["header_hidden_frames"] += 1  # never cover the red area, its brackets, the head or the hands
                hrect = None
            else:
                header.paste(c, hxx, hy)
        if mode == "hold":
            card = imgs[f"muscle_{focus.id}"]
            x = (OW - card.w) // 2
            ys_c = {"bottom": OH - SAFE_BOTTOM - card.h, "middle": (OH - card.h) // 2}
            if hrect:
                ys_c["below_header"] = hrect[3] + 24
                ys_c["above_header"] = hrect[1] - 24 - card.h
            best, best_score = None, None
            for name, y in ys_c.items():
                r = (x, y, x + card.w, y + card.h)
                if y < SAFE_TOP or r[3] > OH - SAFE_BOTTOM + 2 or (box is not None and overlaps(r, box)) \
                        or (hrect and overlaps(r, hrect)):
                    continue
                score = area(r, body_box)  # prefer free space; never the red area or brackets
                if best_score is None or score < best_score:
                    best, best_score = (name, r), score
            if best is None:
                log["overlap_violations"] += 1
                best = ("bottom", (x, ys_c["bottom"], x + card.w, ys_c["bottom"] + card.h))
            log["card_slots"][focus.id] = best[0]
            card.paste(c, best[1][0], best[1][1])
        if mode == "end":
            card = imgs["end"]
            card.paste(c, (OW - card.w) // 2, max(SAFE_TOP, (OH - card.h) // 2))
        return c

    hold_n, end_n = int(style["hold_s"] * FPS), int(style["end_s"] * FPS)
    tmp_video = job / f"_{style_id}_video.mp4"
    enc = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{OW}x{OH}",
                            "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", preset, "-crf", "20",
                            "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(tmp_video)], stdin=subprocess.PIPE)
    dec = subprocess.Popen(["ffmpeg", "-v", "error", "-i", str(job / "normalized.mp4"), "-f", "rawvideo",
                            "-pix_fmt", "bgr24", "-"], stdout=subprocess.PIPE, bufsize=W * H * 3 * 2)
    fsize = W * H * 3
    src_map = []  # source frame for each output frame (drives the audio)
    pause_set = {p: k for k, p in enumerate(pauses)}
    preview, last, last_f = None, None, 0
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
            if preview is None:
                preview = held
            for k in range(hold_n):
                enc.stdin.write(held.data)
                src_map.append(max(0, f - hold_n + k))
    dec.stdout.close()
    dec.wait()
    endf = compose(last, last_f, "end")
    for k in range(end_n):
        enc.stdin.write(endf.data)
        src_map.append(max(0, N - 1 - end_n + k))
    enc.stdin.close()
    enc.wait()
    t_video = time.time() - t0 - t_cards

    # audio: replay the moment before each pause (with short crossfades), then loudness-normalise to -14 LUFS
    audio = read_audio(str(job / "normalized.mp4"))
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
    else:
        a_in = ["-f", "lavfi", "-i", f"anullsrc=r={SR}:cl=stereo"]
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(tmp_video), *a_in, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
                    "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-ar", str(SR), "-shortest", "-movflags", "+faststart",
                    str(out_path)], check=True)
    for p in (tmp_video, job / f"_{style_id}_audio.f32"):
        p.unlink(missing_ok=True)
    if preview is not None:
        cv2.imwrite(str(Path(out_path).with_suffix(".preview.jpg")), preview, [cv2.IMWRITE_JPEG_QUALITY, 88])
    return {"style": style_id, "out": str(out_path), "frames_out": len(src_map), "seconds_out": round(len(src_map) / FPS, 1),
            "reps_found": int(len(peaks)), "rep_frames": [int(p) for p in peaks], "pauses": pauses,
            "focus": [m.id for m in focus_seq], "no_template_for_view": skipped, "view": view,
            "geometry": {"near": near, "facing": facing}, "overlay_off_share": round(float(1 - ok.mean()), 3),
            "angle_recommended": view in ex.get("views", [view]), "has_audio": audio is not None, "preset": preset, **log,
            "timing_s": {"cards": round(t_cards, 1), "video": round(t_video, 1), "total": round(time.time() - t_start, 1)}}
