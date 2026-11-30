"""Search PxHere (every photo CC0: https://pxhere.com/en/license) and lay results out on one contact sheet per query.

  services/worker/.venv/bin/python -I scripts/media/pxhere.py search OUT_DIR "squat" "pull up" ...
  services/worker/.venv/bin/python -I scripts/media/pxhere.py fetch OUT_DIR PHOTO_ID [PHOTO_ID ...]
Fetch keeps the large image plus the photo page's licence line, so media/LICENSES.csv can cite the exact source.
"""
import json
import os
import re
import ssl
import sys
import time
import urllib.parse
import urllib.request

CA = "/root/.ccr/ca-bundle.crt"
CTX = ssl.create_default_context(cafile=CA) if os.path.exists(CA) else ssl.create_default_context()
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) guide-photo-research/0.1", "Referer": "https://pxhere.com/"}


def get(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), context=CTX, timeout=60).read()


def search(out_dir, queries, per=18):
    import cv2
    import numpy as np
    os.makedirs(os.path.join(out_dir, "thumbs"), exist_ok=True)
    path = os.path.join(out_dir, "px.json")
    found = json.load(open(path)) if os.path.exists(path) else {}
    for q in queries:
        html = get("https://pxhere.com/en/photos?" + urllib.parse.urlencode({"q": q})).decode("utf-8", "ignore")
        items = re.findall(r'href="/en/photo/(\d+)".{0,600}?data-src="(https://c\.pxhere\.com/photos/[^"]+?)!s2"', html, re.S)
        tiles = []
        for k, (pid, src) in enumerate(dict.fromkeys(items)):
            if k >= per:
                break
            tp = os.path.join(out_dir, "thumbs", f"{pid}.jpg")
            if not os.path.exists(tp):
                open(tp, "wb").write(get(src + "!s2"))
                time.sleep(0.3)
            found[pid] = {"id": pid, "query": q, "src": src, "page": f"https://pxhere.com/en/photo/{pid}"}
            img = cv2.imread(tp)
            s = min(240 / img.shape[1], 240 / img.shape[0])
            img = cv2.resize(img, (int(img.shape[1] * s), int(img.shape[0] * s)))
            t = np.zeros((240, 240, 3), np.uint8)
            t[:img.shape[0], :img.shape[1]] = img
            cv2.rectangle(t, (0, 0), (92, 24), (0, 0, 0), -1)
            cv2.putText(t, pid, (3, 18), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
            tiles.append(t)
        if not tiles:
            print(q, 0, flush=True)
            continue
        tiles += [np.zeros((240, 240, 3), np.uint8)] * (-len(tiles) % 6)
        grid = np.vstack([np.hstack(tiles[r * 6:(r + 1) * 6]) for r in range(len(tiles) // 6)])
        lab = np.zeros((30, grid.shape[1], 3), np.uint8)
        cv2.putText(lab, f"PxHere: {q}", (6, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)
        cv2.imwrite(os.path.join(out_dir, f"px_{re.sub('[^a-z0-9]+', '_', q.lower())}.jpg"), np.vstack([lab, grid]),
                    [cv2.IMWRITE_JPEG_QUALITY, 80])
        print(q, len(tiles), flush=True)
        json.dump(found, open(path, "w"), indent=1)
        time.sleep(2)


def fetch(out_dir, ids):
    found = json.load(open(os.path.join(out_dir, "px.json")))
    os.makedirs(os.path.join(out_dir, "orig"), exist_ok=True)
    for pid in ids:
        c = found[pid]
        page = get(c["page"]).decode("utf-8", "ignore")
        text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", " ", page)))
        lic = re.search(r"(?i)(CC0[^.]{0,80})", text)
        author = re.search(r'"author"\s*:\s*\{[^}]*"name"\s*:\s*"([^"]+)"', page) or re.search(r"(?i)Photographer\s*:?\s*([^|]{2,40})", text)
        img = get(c["src"] + "!d")  # the 1200 px download size (the bare URL is refused)
        p = os.path.join(out_dir, "orig", f"{pid}.jpg")
        open(p, "wb").write(img)
        c.update({"license_text": lic.group(1) if lic else None, "author": author.group(1).strip() if author else None,
                  "file": p, "bytes": len(img)})
        print(pid, c["license_text"], c["author"], len(img))
        time.sleep(1)
    json.dump(found, open(os.path.join(out_dir, "px.json"), "w"), indent=1)


if __name__ == "__main__":
    cmd, out = sys.argv[1], sys.argv[2]
    (search if cmd == "search" else fetch)(out, sys.argv[3:])
