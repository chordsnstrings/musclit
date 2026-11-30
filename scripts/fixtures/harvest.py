"""Find and download CC0 / public-domain exercise clips from Wikimedia Commons.

Usage: python -I scripts/fixtures/harvest.py OUT_DIR "pull-up" "push-up" ... [--per-term 3]
Writes OUT_DIR/candidates.json and downloads files; licences must then be logged in media/LICENSES.csv.
"""
import json, os, ssl, sys, time, urllib.parse, urllib.request

CA = "/root/.ccr/ca-bundle.crt"
CTX = ssl.create_default_context(cafile=CA) if os.path.exists(CA) else ssl.create_default_context()
UA = {"User-Agent": "fixture-harvester/0.1"}
OK = ("cc0", "public domain", "pdm")


def get(url):
    for i in range(4):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), context=CTX, timeout=60)
        except Exception:
            time.sleep(4 * (i + 1))
    raise RuntimeError(url)


def search(term):
    q = {"action": "query", "format": "json", "generator": "search", "gsrnamespace": "6", "gsrlimit": "50",
         "gsrsearch": f"{term} filetype:video", "prop": "imageinfo",
         "iiprop": "url|size|extmetadata", "iiextmetadatafilter": "LicenseShortName|Artist"}
    d = json.load(get("https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(q)))
    out = []
    for p in (d.get("query") or {}).get("pages", {}).values():
        ii = (p.get("imageinfo") or [{}])[0]
        meta = ii.get("extmetadata") or {}
        lic = (meta.get("LicenseShortName") or {}).get("value", "")
        dur = ii.get("duration") or 0
        if any(k in lic.lower() for k in OK) and 4 <= dur <= 120 and (ii.get("size") or 0) < 150e6:
            out.append({"term": term, "title": p["title"], "url": ii["url"], "page": ii.get("descriptionurl"),
                        "license": lic, "artist": (meta.get("Artist") or {}).get("value", "")[:200],
                        "w": ii.get("width"), "h": ii.get("height"), "duration": dur, "bytes": ii.get("size")})
    return sorted(out, key=lambda c: (abs(c["duration"] - 30), -(c["h"] or 0)))


def main():
    args = sys.argv[1:]
    per = 3
    if "--per-term" in args:
        i = args.index("--per-term"); per = int(args[i + 1]); del args[i:i + 2]
    out_dir, terms = args[0], args[1:]
    os.makedirs(out_dir, exist_ok=True)
    picked = []
    for t in terms:
        cands = search(t)[:per]
        for c in cands:
            name = f"{t.replace(' ', '_')}_{len([p for p in picked if p['term'] == t])}{os.path.splitext(c['url'])[1]}"
            path = os.path.join(out_dir, name)
            if not os.path.exists(path):
                with get(c["url"]) as r, open(path, "wb") as f:
                    f.write(r.read())
            c["file"] = name
            picked.append(c)
            time.sleep(1)
        print(f"{t}: {len(cands)} downloaded", flush=True)
        time.sleep(3)
    json.dump(picked, open(os.path.join(out_dir, "candidates.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
