"""Find CC0 / Public Domain Mark photos on Openverse and lay candidates out on contact sheets.

  python -I scripts/media/openverse.py search OUT_DIR "query one" "query two" ...   -> OUT_DIR/candidates.json
  python -I scripts/media/openverse.py sheets OUT_DIR                              -> OUT_DIR/sheet_*.jpg (needs opencv)
  python -I scripts/media/openverse.py fetch OUT_DIR ID [ID ...]                    -> OUT_DIR/orig/<id>.<ext>

Only cc0 and pdm licences are requested. Every file that ends up in the repo must be logged in media/LICENSES.csv.
"""
import json
import os
import ssl
import sys
import time
import urllib.parse
import urllib.request

CA = "/root/.ccr/ca-bundle.crt"
CTX = ssl.create_default_context(cafile=CA) if os.path.exists(CA) else ssl.create_default_context()
UA = {"User-Agent": "guide-photo-research/0.1"}
API = "https://api.openverse.org/v1/images/"


def get(url, tries=4):
    for i in range(tries):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), context=CTX, timeout=60).read()
        except Exception as e:  # noqa: BLE001
            err = e
            time.sleep(65 if "429" in str(e) else 3 * (i + 1))  # anonymous API: back off a full minute
    raise RuntimeError(f"{url}: {err}")


def search(out_dir, queries, per=20):
    os.makedirs(out_dir, exist_ok=True)
    path = os.path.join(out_dir, "candidates.json")
    seen = {c["id"]: c for c in json.load(open(path))} if os.path.exists(path) else {}
    for q in queries:
        params = {"q": q, "license": "cc0,pdm", "page_size": per, "category": "photograph"}
        d = json.loads(get(API + "?" + urllib.parse.urlencode(params)))
        n = 0
        for r in d.get("results", []):
            if r["id"] in seen or (r.get("width") or 0) < 500:
                continue
            seen[r["id"]] = {"id": r["id"], "query": q, "title": r["title"], "creator": r.get("creator"),
                             "license": r["license"], "license_url": r.get("license_url"), "provider": r["provider"],
                             "landing": r.get("foreign_landing_url"), "url": r["url"], "w": r.get("width"),
                             "h": r.get("height"), "thumb": f"{API}{r['id']}/thumb/"}
            n += 1
        print(f"{q}: +{n}", flush=True)
        json.dump(list(seen.values()), open(path, "w"), indent=1)  # keep progress if rate-limited later
        time.sleep(12)


def sheets(out_dir, cols=6, rows=4, tw=260, th=260):
    import cv2
    import numpy as np
    cands = json.load(open(os.path.join(out_dir, "candidates.json")))
    os.makedirs(os.path.join(out_dir, "thumbs"), exist_ok=True)
    tiles = []
    for k, c in enumerate(cands):
        tp = os.path.join(out_dir, "thumbs", f"{c['id']}.jpg")
        if not os.path.exists(tp):
            try:
                src = c["url"].replace("_b.jpg", "_n.jpg") if "staticflickr" in c["url"] else c["thumb"]  # spare the API quota
                open(tp, "wb").write(get(src, tries=2))
            except RuntimeError:
                continue
        img = cv2.imread(tp)
        if img is None:
            continue
        s = min(tw / img.shape[1], th / img.shape[0])
        img = cv2.resize(img, (int(img.shape[1] * s), int(img.shape[0] * s)))
        t = np.zeros((th, tw, 3), np.uint8)
        t[:img.shape[0], :img.shape[1]] = img
        cv2.rectangle(t, (0, 0), (60, 26), (0, 0, 0), -1)
        cv2.putText(t, str(k), (4, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2)
        tiles.append(t)
    per = cols * rows
    for s0 in range(0, len(tiles), per):
        chunk = tiles[s0:s0 + per] + [np.zeros((th, tw, 3), np.uint8)] * (per - len(tiles[s0:s0 + per]))
        grid = np.vstack([np.hstack(chunk[r * cols:(r + 1) * cols]) for r in range(rows)])
        cv2.imwrite(os.path.join(out_dir, f"sheet_{s0 // per:02d}.jpg"), grid, [cv2.IMWRITE_JPEG_QUALITY, 80])
    print(len(tiles), "tiles")


def fetch(out_dir, ids):
    cands = {c["id"]: c for c in json.load(open(os.path.join(out_dir, "candidates.json")))}
    os.makedirs(os.path.join(out_dir, "orig"), exist_ok=True)
    for i in ids:
        c = cands[i]
        ext = os.path.splitext(urllib.parse.urlparse(c["url"]).path)[1].lower() or ".jpg"
        p = os.path.join(out_dir, "orig", f"{i}{ext}")
        try:
            open(p, "wb").write(get(c["url"], tries=2))
            print("ok", i, c["provider"], p)
        except RuntimeError as e:
            print("FAIL", i, c["provider"], str(e)[:120])


if __name__ == "__main__":
    cmd, out = sys.argv[1], sys.argv[2]
    {"search": lambda: search(out, sys.argv[3:]), "sheets": lambda: sheets(out),
     "fetch": lambda: fetch(out, sys.argv[3:])}[cmd]()
