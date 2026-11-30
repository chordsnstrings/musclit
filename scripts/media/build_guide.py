"""Draw the filming-guide diagrams (our own work, dedicated CC0) and render them to media/guide/*.png.

Run with the worker venv:  services/worker/.venv/bin/python scripts/media/build_guide.py
Diagrams: phone setup (do / don't), camera angle per view (side / behind / front, exercises listed from the catalogue),
floor exercises head-on (don't), whole body + headroom (do / don't).
"""
import json
import subprocess
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "services/worker/src"))
from musclit_worker.cards import _font_css  # noqa: E402

OUT = ROOT / "media/guide"
INK, MUTED, RED, GREEN, BG = "#232323", "#9a9a96", "#ff2d2d", "#1f9d55", "#f5f5f2"
S = f'stroke="{INK}" stroke-linecap="round" stroke-linejoin="round" fill="none"'


def badge(ok, x=40, y=40):
    col, txt = (GREEN, "DO") if ok else (RED, "DON'T")
    w = 150 if ok else 200
    mark = (f'<path d="M{x+22} {y+38} l14 14 l26 -30" {S.replace(INK, "#fff")} stroke-width="9"/>' if ok else
            f'<path d="M{x+22} {y+22} l28 28 M{x+50} {y+22} l-28 28" {S.replace(INK, "#fff")} stroke-width="9"/>')
    return (f'<rect x="{x}" y="{y}" width="{w}" height="72" rx="36" fill="{col}"/>{mark}'
            f'<text x="{x + 72}" y="{y + 49}" font-size="34" font-weight="800" fill="#fff">{txt}</text>')


def person_side(x, floor, h=560, arms_up=False):
    """Standing stick figure (side elevation). Returns svg and key heights."""
    head_r = h * 0.07
    head_y = floor - h + head_r
    sh = floor - h * 0.80
    hip = floor - h * 0.50
    chest = floor - h * 0.70
    arms = (f'<path d="M{x} {sh} L{x - h * 0.13} {sh - h * 0.30}"/><path d="M{x} {sh} L{x + h * 0.13} {sh - h * 0.30}"/>' if arms_up else
            f'<path d="M{x} {sh} L{x - 22} {hip - 6}"/><path d="M{x} {sh} L{x + 22} {hip - 6}"/>')
    svg = (f'<g {S} stroke-width="26"><circle cx="{x}" cy="{head_y}" r="{head_r}" fill="{INK}" stroke="none"/>'
           f'<path d="M{x} {head_y + head_r + 10} L{x} {hip}"/>{arms}'
           f'<path d="M{x} {hip} L{x - 26} {floor}"/><path d="M{x} {hip} L{x + 26} {floor}"/></g>')
    return svg, {"head": head_y - head_r, "chest": chest, "hip": hip, "hands_y": sh - h * 0.30, "hands_dx": h * 0.13}


def tripod(x, floor, phone_cy, landscape=False, tilt=0):
    pw, ph = (110, 62) if landscape else (62, 110)
    legs = (f'<g {S} stroke-width="10"><path d="M{x} {phone_cy + ph / 2 + 10} L{x} {floor - 120}"/>'
            f'<path d="M{x} {floor - 120} L{x - 70} {floor}"/><path d="M{x} {floor - 120} L{x + 70} {floor}"/>'
            f'<path d="M{x} {floor - 120} L{x} {floor}"/></g>')
    phone = (f'<g transform="rotate({tilt} {x} {phone_cy})"><rect x="{x - pw / 2}" y="{phone_cy - ph / 2}" width="{pw}" '
             f'height="{ph}" rx="12" fill="{INK}"/><circle cx="{x + pw / 2 - 2 if not landscape else x + pw / 2 - 2}" '
             f'cy="{phone_cy}" r="7" fill="{RED}"/></g>')
    return legs + phone


def page(svg, w=1080, h=1080):
    return f'<div id="card"><svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" ' \
           f'font-family="Inter, sans-serif"><rect width="{w}" height="{h}" rx="48" fill="{BG}"/>{svg}</svg></div>'


def setup_do():
    floor = 880
    fig, k = person_side(800, floor, 580)
    cam_x, cam_y = 230, (k["hip"] + k["chest"]) / 2
    fov = (f'<path d="M{cam_x + 30} {cam_y} L{800 + 120} {k["head"] - 40} L{800 + 120} {floor + 10} Z" '
           f'fill="{RED}" fill-opacity="0.08" stroke="{RED}" stroke-opacity="0.5" stroke-dasharray="10 10" stroke-width="3"/>')
    dims = (f'<g {S} stroke-width="4" stroke="{MUTED}"><path d="M{cam_x} {floor + 60} L800 {floor + 60}"/>'
            f'<path d="M{cam_x} {floor + 45} v30 M800 {floor + 45} v30"/></g>'
            f'<text x="{(cam_x + 800) / 2}" y="{floor + 110}" font-size="40" font-weight="700" fill="{INK}" text-anchor="middle">2 to 3 m away</text>'
            f'<g {S} stroke-width="4" stroke="{MUTED}" stroke-dasharray="8 8"><path d="M{cam_x + 40} {k["chest"]} L{800 - 40} {k["chest"]}"/>'
            f'<path d="M{cam_x + 40} {k["hip"]} L{800 - 40} {k["hip"]}"/></g>'
            f'<text x="{(cam_x + 800) / 2 - 20}" y="{k["chest"] - 18}" font-size="30" fill="{MUTED}" text-anchor="middle">chest</text>'
            f'<text x="{(cam_x + 800) / 2 - 20}" y="{k["hip"] + 44}" font-size="30" fill="{MUTED}" text-anchor="middle">hips</text>'
            f'<text x="{cam_x}" y="{cam_y - 90}" font-size="32" font-weight="700" fill="{INK}" text-anchor="middle">Upright, on a stand</text>')
    floor_line = f'<path d="M40 {floor} H1040" stroke="{MUTED}" stroke-width="4"/>'
    return page(badge(True) + floor_line + fov + tripod(cam_x, floor, cam_y) + fig + dims)


def setup_dont():
    """Three common mistakes: phone on the floor, hand-held, sideways."""
    out = [badge(False)]
    labels = ["On the floor", "Hand-held", "Sideways"]
    for i, lab in enumerate(labels):
        cx = 180 + i * 360
        floor = 860
        fig, k = person_side(cx + 70, floor, 420)
        if i == 0:
            cam = (f'<g transform="rotate(-35 {cx - 80} {floor - 30})"><rect x="{cx - 111}" y="{floor - 85}" width="62" '
                   f'height="110" rx="12" fill="{INK}"/></g>')
        elif i == 1:
            cam = (f'<rect x="{cx - 111}" y="{k["chest"] - 55}" width="62" height="110" rx="12" fill="{INK}" '
                   f'transform="rotate(-12 {cx - 80} {k["chest"]})"/>'
                   f'<path d="M{cx - 140} {k["chest"] - 70} q-14 30 0 60 M{cx - 20} {k["chest"] - 70} q14 30 0 60" {S} '
                   f'stroke-width="5" stroke="{RED}"/>')
        else:
            cam = tripod(cx - 80, floor, (k["hip"] + k["chest"]) / 2, landscape=True)
        out.append(f'<path d="M{cx - 160} {floor} H{cx + 160}" stroke="{MUTED}" stroke-width="4"/>{cam}{fig}'
                   f'<path d="M{cx + 100} {floor + 40} l40 40 M{cx + 140} {floor + 40} l-40 40" {S} stroke="{RED}" stroke-width="9"/>'
                   f'<text x="{cx}" y="{floor + 150}" font-size="38" font-weight="700" fill="{INK}" text-anchor="middle">{lab}</text>')
    return page("".join(out))


def top_person(cx, cy, facing="up", lying=False):
    if lying:  # push-up / plank seen from above: long body, head at the top
        return (f'<g><ellipse cx="{cx}" cy="{cy + 40}" rx="70" ry="230" fill="{MUTED}" fill-opacity="0.55"/>'
                f'<ellipse cx="{cx}" cy="{cy - 150}" rx="120" ry="44" fill="{INK}"/>'
                f'<circle cx="{cx}" cy="{cy - 215}" r="40" fill="{INK}"/></g>')
    nose = {"up": (0, -1)}[facing]
    return (f'<g><ellipse cx="{cx}" cy="{cy}" rx="130" ry="52" fill="{INK}"/><circle cx="{cx}" cy="{cy - 4}" r="42" fill="#5c5c58"/>'
            f'<path d="M{cx - 14} {cy - 42} L{cx} {cy - 72} L{cx + 14} {cy - 42} Z" fill="#5c5c58"/>'
            f'<path d="M{cx} {cy - 110} L{cx} {cy - 210}" {S} stroke-width="6" stroke="{MUTED}"/>'
            f'<path d="M{cx - 18} {cy - 186} L{cx} {cy - 212} L{cx + 18} {cy - 186}" {S} stroke-width="6" stroke="{MUTED}"/>'
            f'<text x="{cx + 28}" y="{cy - 176}" font-size="28" fill="{MUTED}">facing</text>'
            f'<ellipse cx="{nose[0]}" cy="0" rx="0" ry="0"/></g>')


def top_phone(x, y, aim_x, aim_y, ok=True):
    import math
    ang = math.degrees(math.atan2(aim_y - y, aim_x - x))
    col = RED if ok else RED
    return (f'<g transform="rotate({ang} {x} {y})"><path d="M{x} {y} L{x + 330} {y - 150} L{x + 330} {y + 150} Z" fill="{col}" '
            f'fill-opacity="0.10" stroke="{col}" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="10 10"/>'
            f'<rect x="{x - 18}" y="{y - 46}" width="36" height="92" rx="10" fill="{INK}"/>'
            f'<circle cx="{x + 12}" cy="{y}" r="7" fill="{RED}"/></g>')


def angle_card(view, exercises):
    person, cam = {"side": ((620, 470), (190, 470)), "behind": ((540, 360), (540, 740)),
                   "front": ((540, 620), (540, 250))}[view]
    title = {"side": "From the side", "behind": "From behind", "front": "From the front"}[view]
    lines, line = [], ""
    for e in exercises:
        add = (" · " if line else "") + e
        if len(line + add) > 34:
            lines.append(line)
            line = e
        else:
            line += add
    lines.append(line)
    y0 = 1010 - 50 * (len(lines) - 1)
    text = "".join(f'<text x="540" y="{y0 + i * 50}" font-size="38" font-weight="600" fill="{INK}" '
                   f'text-anchor="middle">{t}</text>' for i, t in enumerate(lines))
    head = f'<text x="1040" y="100" font-size="54" font-weight="800" fill="{RED}" text-anchor="end">{title}</text>'
    return page(badge(True) + top_person(*person) + top_phone(cam[0], cam[1], *person) + text + head)


def floor_dont():
    cx, cy = 540, 560
    return page(badge(False) + top_person(cx, cy, lying=True) + top_phone(cx, 140, cx, cy) +
                f'<text x="540" y="930" font-size="40" font-weight="700" fill="{INK}" text-anchor="middle">Push-ups and planks head-on</text>'
                f'<text x="540" y="985" font-size="34" fill="{MUTED}" text-anchor="middle">The body is hidden. Turn side-on.</text>')


def screen(x, y, w, h, inner, ok):
    col = GREEN if ok else RED
    return (f'<rect x="{x - 14}" y="{y - 14}" width="{w + 28}" height="{h + 28}" rx="44" fill="{INK}"/>'
            f'<svg x="{x}" y="{y}" width="{w}" height="{h}" viewBox="0 0 {w} {h}"><rect width="{w}" height="{h}" rx="30" '
            f'fill="#e9e9e4"/>{inner}</svg><rect x="{x - 14}" y="{y - 14}" width="{w + 28}" height="{h + 28}" rx="44" '
            f'fill="none" stroke="{col}" stroke-width="10"/>')


def frame_card():
    w, h = 300, 534
    do_fig, k = person_side(w / 2, h - 50, 300, arms_up=True)
    bells = "".join(f'<circle cx="{w / 2 + d * k["hands_dx"]}" cy="{k["hands_y"] - 16}" r="22" fill="{RED}"/>' for d in (-1, 1))
    room = (f'<path d="M24 {k["hands_y"] - 64} H{w - 24}" stroke="{GREEN}" stroke-width="4" stroke-dasharray="8 8"/>'
            f'<path d="M24 {h - 30} H{w - 24}" stroke="{GREEN}" stroke-width="4" stroke-dasharray="8 8"/>')
    bad_fig, kb = person_side(w / 2, h + 140, 560, arms_up=True)
    bad_bells = "".join(f'<circle cx="{w / 2 + d * kb["hands_dx"]}" cy="{kb["hands_y"] - 24}" r="34" fill="{RED}"/>'
                        for d in (-1, 1))
    return page(screen(150, 220, w, h, do_fig + bells + room, True) + screen(630, 220, w, h, bad_fig + bad_bells, False) +
                badge(True, 150, 80) + badge(False, 630, 80) +
                f'<text x="300" y="860" font-size="34" font-weight="700" fill="{INK}" text-anchor="middle">Head to feet,</text>'
                f'<text x="300" y="905" font-size="34" font-weight="700" fill="{INK}" text-anchor="middle">room above the weight</text>'
                f'<text x="780" y="860" font-size="34" font-weight="700" fill="{INK}" text-anchor="middle">Feet and weight</text>'
                f'<text x="780" y="905" font-size="34" font-weight="700" fill="{INK}" text-anchor="middle">cut off</text>')


HEIGHT_TXT = {"low": "Phone low, about knee height", "bench": "Phone at bench height", "hip": "Phone at hip height",
              "chest": "Phone at chest height", "shoulder_seated": "Phone at shoulder height (seated)"}
VIEW_TXT = {"side": "Film from the side", "back": "Film from behind", "front": "Film from the front"}


def pose(kind, x, floor, h=430):
    """Exercise position for the height panel: standing, lying on the floor or a bench, hanging, seated."""
    g = f'<g {S} stroke-width="22">'
    if kind == "lying_floor":
        y = floor - 60
        return (g + f'<circle cx="{x - 140}" cy="{y - 34}" r="28" fill="{INK}" stroke="none"/>'
                f'<path d="M{x - 108} {y - 26} L{x + 135} {y + 24}"/><path d="M{x - 86} {y - 20} L{x - 94} {floor}"/></g>')
    if kind == "lying_bench":
        top = floor - 150
        return (f'<rect x="{x - 170}" y="{top}" width="300" height="26" rx="8" fill="{MUTED}"/>'
                f'<path d="M{x - 120} {top + 26} V{floor} M{x + 80} {top + 26} V{floor}" stroke="{MUTED}" stroke-width="16"/>'
                + g + f'<circle cx="{x - 150}" cy="{top - 26}" r="28" fill="{INK}" stroke="none"/>'
                f'<path d="M{x - 118} {top - 18} L{x + 90} {top - 18}"/><path d="M{x - 90} {top - 18} L{x - 90} {top - 150}"/>'
                f'<path d="M{x + 90} {top - 18} L{x + 150} {floor}"/></g>'
                f'<path d="M{x - 160} {top - 150} H{x - 20}" stroke="{INK}" stroke-width="12"/>')
    if kind == "hanging":
        bar = floor - h - 160
        body, k = person_side(x, floor - 120, h, arms_up=True)
        return f'<path d="M{x - 150} {bar} H{x + 150}" stroke="{INK}" stroke-width="14" stroke-linecap="round"/>' + body
    if kind == "seated":
        seat = floor - 170
        return (f'<rect x="{x - 70}" y="{seat}" width="160" height="26" rx="8" fill="{MUTED}"/>'
                f'<path d="M{x + 10} {seat + 26} V{floor}" stroke="{MUTED}" stroke-width="16"/>'
                + g + f'<circle cx="{x}" cy="{seat - 250}" r="30" fill="{INK}" stroke="none"/>'
                f'<path d="M{x} {seat - 214} L{x} {seat}"/><path d="M{x} {seat - 180} L{x - 60} {seat - 330}"/>'
                f'<path d="M{x} {seat - 180} L{x + 60} {seat - 330}"/><path d="M{x} {seat} L{x + 90} {seat}"/>'
                f'<path d="M{x + 90} {seat} L{x + 90} {floor}"/></g>'
                f'<path d="M{x - 110} {seat - 340} H{x + 110}" stroke="{INK}" stroke-width="12" stroke-linecap="round"/>')
    body, _ = person_side(x, floor, h, arms_up=False)
    return body


def exercise_card(ex):
    f = ex["filming"]
    view = f["view"]
    kind = {"low": "lying_floor", "bench": "lying_bench"}.get(f["height"], "standing")
    if ex["name"] in ("Pull-Up",):
        kind = "hanging"
    if f["height"] == "shoulder_seated":
        kind = "seated"
    # top-down: person faces up; camera at their side, behind (below) or in front (above)
    person, cam = {"side": ((310, 560), (90, 560)), "back": ((310, 470), (310, 800)), "front": ((310, 690), (310, 360))}[view]
    top = top_person(*person, lying=kind == "lying_floor") + top_phone(cam[0], cam[1], *person)
    floor = 900
    hfrac = {"low": 0.16, "bench": 0.30, "hip": 0.50, "chest": 0.70, "shoulder_seated": 0.56}[f["height"]]
    cam_y = floor - 430 * hfrac
    px = 900 if kind in ("lying_floor", "lying_bench") else 880
    side = (f'<path d="M560 {floor} H1040" stroke="{MUTED}" stroke-width="4"/>' + tripod(625, floor, cam_y) +
            pose(kind, px, floor) +
            f'<path d="M680 {cam_y} H780" stroke="{RED}" stroke-width="4" stroke-dasharray="10 8"/>')
    head = (f'<text x="60" y="130" font-size="64" font-weight="800" fill="{INK}">{ex["name"]}</text>'
            f'<rect x="60" y="165" width="{36 + 24 * len(VIEW_TXT[view])}" height="64" rx="32" fill="{RED}"/>'
            f'<text x="84" y="208" font-size="36" font-weight="800" fill="#fff">{VIEW_TXT[view]}</text>')
    foot = (f'<text x="540" y="1000" font-size="38" font-weight="700" fill="{INK}" text-anchor="middle">'
            f'{HEIGHT_TXT[f["height"]]} · {f["distance_m"].replace("-", " to ")} m away</text>')
    divider = '<path d="M540 300 V930" stroke="#ddddd8" stroke-width="3"/>'
    return page(head + top + divider + side + foot)


def main():
    cat = yaml.safe_load((ROOT / "packages/catalogue/catalogue.yaml").read_text())
    by_view = {"side": [], "back": [], "front": []}
    for e in cat["exercises"].values():
        by_view[e["filming"]["view"]].append(e["name"])
    cards = {"setup-do": setup_do(), "setup-dont": setup_dont(), "angle-side": angle_card("side", by_view["side"]),
             "angle-behind": angle_card("behind", by_view["back"]), "angle-front": angle_card("front", by_view["front"]),
             "angle-floor-dont": floor_dont(), "frame-do-dont": frame_card()}
    for k, e in cat["exercises"].items():
        cards[f"exercises/{k}"] = exercise_card(e)
    (OUT / "exercises").mkdir(parents=True, exist_ok=True)
    OUT.mkdir(parents=True, exist_ok=True)
    head = f"<html><head><meta charset='utf-8'><style>{_font_css(['inter-400', 'inter-600', 'inter-700', 'inter-800'])}" \
           f"html,body{{margin:0;background:transparent}}</style></head><body>"
    jobs = [{"html": head + html + "</body></html>", "out": str(OUT / f"{name}.png")} for name, html in cards.items()]
    jf = OUT / "_jobs.json"
    jf.write_text(json.dumps(jobs))
    subprocess.run(["node", str(ROOT / "services/worker/cards/render.cjs"), str(jf)], check=True)
    jf.unlink()
    print("\n".join(sorted(str(p.relative_to(ROOT)) for p in OUT.rglob("*.png"))))


if __name__ == "__main__":
    main()
