"""Fill a style's HTML card templates and rasterise them to transparent PNGs (headless Chromium via Node)."""
import base64
import html
import json
import os
import subprocess
from pathlib import Path

import cv2

WORKER = Path(__file__).resolve().parents[2]
FONTS = WORKER / "cards" / "node_modules" / "@fontsource"
FONT_FILES = {
    "inter-400": ("Inter", 400, "inter/files/inter-latin-400-normal.woff2"),
    "inter-600": ("Inter", 600, "inter/files/inter-latin-600-normal.woff2"),
    "inter-700": ("Inter", 700, "inter/files/inter-latin-700-normal.woff2"),
    "inter-800": ("Inter", 800, "inter/files/inter-latin-800-normal.woff2"),
    "bebas-400": ("Bebas Neue", 400, "bebas-neue/files/bebas-neue-latin-400-normal.woff2"),
}


def _font_css(names):
    out = []
    for n in names:
        fam, wt, rel = FONT_FILES[n]
        b64 = base64.b64encode((FONTS / rel).read_bytes()).decode()
        out.append(f"@font-face{{font-family:'{fam}';font-weight:{wt};src:url(data:font/woff2;base64,{b64}) format('woff2');}}")
    return "\n".join(out)


def fill(template, values):
    s = template
    for k, v in values.items():
        s = s.replace("{{" + k + "}}", v if k == "items" else html.escape(str(v)))
    return s


def render(style, cards, out_dir):
    """cards: {name: snippet_html}. Returns {name: BGRA image}."""
    os.makedirs(out_dir, exist_ok=True)
    head = f"<html><head><meta charset='utf-8'><style>{_font_css(style['fonts'])}\nhtml,body{{margin:0;background:transparent}}\n{style['css']}</style></head><body>"
    jobs = [{"html": head + snippet + "</body></html>", "out": str(Path(out_dir) / f"{name}.png")}
            for name, snippet in cards.items()]
    jf = Path(out_dir) / "jobs.json"
    jf.write_text(json.dumps(jobs))
    subprocess.run(["node", str(WORKER / "cards" / "render.cjs"), str(jf)], check=True)
    out = {}
    for name in cards:
        img = cv2.imread(str(Path(out_dir) / f"{name}.png"), cv2.IMREAD_UNCHANGED)
        out[name] = img if img.shape[2] == 4 else cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)  # opaque cards have no alpha
    return out
