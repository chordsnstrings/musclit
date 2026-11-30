# Media sources (checked 30 Nov 2026)

Every file goes in `media/LICENSES.csv`. The in-app credits / usage page (linked from the Terms) thanks every creator from that file.

| Source | Licence (from the site) | Use it for | Notes |
|---|---|---|---|
| **PxHere** | CC0 for every photo ([licence](https://pxhere.com/en/license)) | Guide photos | Search with `scripts/media/pxhere.py`. Single-word queries work best. The full-size file is the `!d` URL |
| **Unsplash** | Unsplash License (free commercial use; credit appreciated) | Guide photos, the best right-angle examples | `scripts/media/unsplash.py`. Needs `UNSPLASH_ACCESS_KEY` in the environment (never commit it). Fetch triggers the download ping the API guidelines require. Never imply a person endorses us |
| **Internet Archive** (Raimondas Lapinskas uploads) | Public Domain Mark (uploader-asserted) | Test clips, guide frames | `scripts/fixtures/harvest.py` pattern. Real gym, correct side and front angles |
| **Negative Space**, **Skitterphoto** | CC0 | Guide photos | Small libraries, little gym content. Negative Space blocks Python's HTTP client; use curl |
| **Pexels** | Pexels License: free, no attribution, edits allowed; identifiable people not in a bad light, no implied endorsement | Test clips and photos | The website, search and API (key) are blocked from this cloud IP. The CDN (`images.pexels.com`) works with a known photo id |
| **Coverr** | Free commercial use, no attribution | Guide images only | **Bans using its footage to train or evaluate AI models**, so it's not for pipeline test clips |
| **Mixkit** | Two video licences (Free / Restricted), text not machine-readable; terms bar derivative works | Not used | Revisit after reading each item's licence in a browser |
| **Wikimedia Commons**, **Openverse** | CC0 / PD items | Not usable from here | Rate-limited (HTTP 429) on this shared cloud IP. Openverse's anonymous API allows only a few calls |
| StockSnap, PublicDomainPictures, Pixabay, Videvo | (varies) | Not usable from here | Return 403 to this server |

**Gaps:** a side-on one-arm kettlebell lockout with the working arm nearest the camera (none on Unsplash or PxHere, Nov 2026; the snatch card still uses fixture frame 1030, fitted to 3:4) and a side-on *barbell* bench press at bench height (the bench card shows a side-on dumbbell press). Clean and jerk are covered (Unsplash: side-on clean start, backlit jerk with the bar cut off as the "don't").

**Guide photos** (Nov 2026 refresh): `scripts/media/guide_photos.py ORIG_DIR ...` crops the chosen originals to 900×1200 (3:4, what the cards show) and rebuilds the edited "don't" variants from `photo-do-front.jpg`. Fetch Unsplash originals with `UNSPLASH_W=2000` so the crops stay sharp.

**Keys:** never in the repo (it's public). Store `UNSPLASH_ACCESS_KEY` as a GitHub Actions secret for CI, and as an environment variable in the Claude cloud environment for sessions.
