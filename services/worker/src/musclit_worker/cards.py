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
    "inter-200": ("Inter", 200, "inter/files/inter-latin-200-normal.woff2"),
    "inter-300": ("Inter", 300, "inter/files/inter-latin-300-normal.woff2"),
    "inter-500": ("Inter", 500, "inter/files/inter-latin-500-normal.woff2"),
    "dmserif-400": ("DM Serif Display", 400, "dm-serif-display/files/dm-serif-display-latin-400-normal.woff2"),
    "dmserif-italic-400": ("DM Serif Display Italic", 400, "dm-serif-display/files/dm-serif-display-latin-400-italic.woff2"),
    "courier-400": ("Courier Prime", 400, "courier-prime/files/courier-prime-latin-400-normal.woff2"),
    "courier-700": ("Courier Prime", 700, "courier-prime/files/courier-prime-latin-700-normal.woff2"),
    "spacegrotesk-500": ("Space Grotesk", 500, "space-grotesk/files/space-grotesk-latin-500-normal.woff2"),
    "spacegrotesk-700": ("Space Grotesk", 700, "space-grotesk/files/space-grotesk-latin-700-normal.woff2"),
    "nunito-600": ("Nunito", 600, "nunito/files/nunito-latin-600-normal.woff2"),
    "nunito-800": ("Nunito", 800, "nunito/files/nunito-latin-800-normal.woff2"),
    "nunito-900": ("Nunito", 900, "nunito/files/nunito-latin-900-normal.woff2"),
    "montserrat-700": ("Montserrat", 700, "montserrat/files/montserrat-latin-700-normal.woff2"),
    "montserrat-900": ("Montserrat", 900, "montserrat/files/montserrat-latin-900-normal.woff2"),
    "barlowcond-600": ("Barlow Condensed", 600, "barlow-condensed/files/barlow-condensed-latin-600-normal.woff2"),
    "barlowcond-800": ("Barlow Condensed", 800, "barlow-condensed/files/barlow-condensed-latin-800-normal.woff2"),
    "jbmono-700": ("JetBrains Mono", 700, "jetbrains-mono/files/jetbrains-mono-latin-700-normal.woff2"),
    "jbmono-800": ("JetBrains Mono", 800, "jetbrains-mono/files/jetbrains-mono-latin-800-normal.woff2"),
    "cormorant-500": ("Cormorant Garamond", 500, "cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2"),
    "cormorant-600": ("Cormorant Garamond", 600, "cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2"),
    "cormorant-italic-500": ("Cormorant Garamond Italic", 500, "cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff2"),
    "jost-200": ("Jost", 200, "jost/files/jost-latin-200-normal.woff2"),
    "jost-300": ("Jost", 300, "jost/files/jost-latin-300-normal.woff2"),
    "jost-400": ("Jost", 400, "jost/files/jost-latin-400-normal.woff2"),
    "jost-500": ("Jost", 500, "jost/files/jost-latin-500-normal.woff2"),
    "fraunces-600": ("Fraunces", 600, "fraunces/files/fraunces-latin-600-normal.woff2"),
    "fraunces-italic-400": ("Fraunces Italic", 400, "fraunces/files/fraunces-latin-400-italic.woff2"),
    "marcellus-400": ("Marcellus", 400, "marcellus/files/marcellus-latin-400-normal.woff2"),
    "unbounded-700": ("Unbounded", 700, "unbounded/files/unbounded-latin-700-normal.woff2"),
    "unbounded-900": ("Unbounded", 900, "unbounded/files/unbounded-latin-900-normal.woff2"),
    "caveat-500": ("Caveat", 500, "caveat/files/caveat-latin-500-normal.woff2"),
    "caveat-700": ("Caveat", 700, "caveat/files/caveat-latin-700-normal.woff2"),
    "barlowcond-italic-600": ("Barlow Condensed Italic", 600, "barlow-condensed/files/barlow-condensed-latin-600-italic.woff2"),
    "barlowcond-italic-800": ("Barlow Condensed Italic", 800, "barlow-condensed/files/barlow-condensed-latin-800-italic.woff2"),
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
    return render_many([(style, cards, out_dir)])[0]


def render_many(batches):
    """[(style, {name: snippet_html}, out_dir)] in one headless-Chromium run. Returns [{name: BGRA image}]."""
    jobs = []
    for style, cards, out_dir in batches:
        os.makedirs(out_dir, exist_ok=True)
        head = (f"<html><head><meta charset='utf-8'><style>{_font_css(style['fonts'])}\n"
                f"html,body{{margin:0;background:transparent}}\n{style['css']}</style></head><body>")
        jobs += [{"html": head + snippet + "</body></html>", "out": str(Path(out_dir) / f"{name}.png")}
                 for name, snippet in cards.items()]
    jf = Path(batches[0][2]) / "jobs.json"
    jf.write_text(json.dumps(jobs))
    subprocess.run(["node", str(WORKER / "cards" / "render.cjs"), str(jf)], check=True)
    out = []
    for _, cards, out_dir in batches:
        imgs = {}
        for name in cards:
            img = cv2.imread(str(Path(out_dir) / f"{name}.png"), cv2.IMREAD_UNCHANGED)
            imgs[name] = img if img.shape[2] == 4 else cv2.cvtColor(img, cv2.COLOR_BGR2BGRA)  # opaque cards: no alpha
        out.append(imgs)
    return out
