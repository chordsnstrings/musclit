"""Search Unsplash (Unsplash License: free commercial use, attribution appreciated) and download chosen photos properly.

Needs UNSPLASH_ACCESS_KEY in the environment (never commit it).
  services/worker/.venv/bin/python -I scripts/media/unsplash.py search OUT_DIR "squat side view" ...   -> us_<query>.jpg sheets
  services/worker/.venv/bin/python -I scripts/media/unsplash.py fetch OUT_DIR PHOTO_ID [PHOTO_ID ...]
Fetch triggers the photo's download_location (required by the Unsplash API guidelines) and records the photographer,
so the credits page can thank them. Optional env: UNSPLASH_PER (results per search, max 30), UNSPLASH_W (fetch width).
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


def api(path, params=None):
    key = os.environ["UNSPLASH_ACCESS_KEY"]
    url = "https://api.unsplash.com" + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Authorization": f"Client-ID {key}", "Accept-Version": "v1"})
    return json.loads(urllib.request.urlopen(req, context=CTX, timeout=60).read())


def raw(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "guide-photo-research/0.1"}),
                                  context=CTX, timeout=60).read()


def search(out_dir, queries, per=int(os.environ.get("UNSPLASH_PER", 18))):
    import cv2
    import numpy as np
    os.makedirs(os.path.join(out_dir, "thumbs"), exist_ok=True)
    path = os.path.join(out_dir, "us.json")
    found = json.load(open(path)) if os.path.exists(path) else {}
    for qp in queries:
        q, _, page = qp.partition("|")  # "bench press|2" searches page 2
        d = api("/search/photos", {"query": q, "per_page": per, "page": int(page or 1), "content_filter": "high"})
        tiles = []
        for r in d["results"]:
            pid = r["id"]
            found[pid] = {"id": pid, "query": q, "desc": r.get("alt_description"), "w": r["width"], "h": r["height"],
                          "regular": r["urls"]["regular"], "small": r["urls"]["small"],
                          "download_location": r["links"]["download_location"], "page": r["links"]["html"],
                          "author": r["user"]["name"], "author_url": r["user"]["links"]["html"]}
            tp = os.path.join(out_dir, "thumbs", f"{pid}.jpg")
            if not os.path.exists(tp):
                open(tp, "wb").write(raw(r["urls"]["thumb"]))
            img = cv2.imread(tp)
            s = min(220 / img.shape[1], 220 / img.shape[0])
            img = cv2.resize(img, (int(img.shape[1] * s), int(img.shape[0] * s)))
            t = np.zeros((220, 220, 3), np.uint8)
            t[:img.shape[0], :img.shape[1]] = img
            cv2.rectangle(t, (0, 0), (130, 22), (0, 0, 0), -1)
            cv2.putText(t, pid, (3, 16), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (255, 255, 255), 1)
            tiles.append(t)
        if tiles:
            tiles += [np.zeros((220, 220, 3), np.uint8)] * (-len(tiles) % 6)
            grid = np.vstack([np.hstack(tiles[r * 6:(r + 1) * 6]) for r in range(len(tiles) // 6)])
            lab = np.zeros((28, grid.shape[1], 3), np.uint8)
            cv2.putText(lab, f"Unsplash: {qp}", (6, 20), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (0, 255, 255), 2)
            cv2.imwrite(os.path.join(out_dir, f"us_{re.sub('[^a-z0-9]+', '_', qp.lower())}.jpg"),
                        np.vstack([lab, grid]), [cv2.IMWRITE_JPEG_QUALITY, 80])
        print(qp, len(d["results"]), flush=True)
        json.dump(found, open(path, "w"), indent=1)
        time.sleep(1)


def fetch(out_dir, ids):
    found = json.load(open(os.path.join(out_dir, "us.json")))
    os.makedirs(os.path.join(out_dir, "orig"), exist_ok=True)
    for pid in ids:
        c = found[pid]
        loc = api(urllib.parse.urlparse(c["download_location"]).path,
                  dict(urllib.parse.parse_qsl(urllib.parse.urlparse(c["download_location"]).query)))  # counts the download
        url = loc.get("url", c["regular"])
        sep = "&" if "?" in url else "?"
        img = raw(url + sep + f"w={os.environ.get('UNSPLASH_W', 1200)}&fm=jpg&q=85")
        p = os.path.join(out_dir, "orig", f"{pid}.jpg")
        open(p, "wb").write(img)
        c["file"] = p
        print(pid, c["author"], len(img))
    json.dump(found, open(os.path.join(out_dir, "us.json"), "w"), indent=1)


if __name__ == "__main__":
    cmd, out = sys.argv[1], sys.argv[2]
    (search if cmd == "search" else fetch)(out, sys.argv[3:])
