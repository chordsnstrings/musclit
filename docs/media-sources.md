# Media sources (checked 30 Nov 2026)

Every file goes in `media/LICENSES.csv`. The in-app credits / usage page (linked from the Terms) thanks every creator from that file.

| Source | Licence (from the site) | Use it for | Notes |
|---|---|---|---|
| **PxHere** | CC0 for every photo ([licence](https://pxhere.com/en/license)) | Guide photos | Search with `scripts/media/pxhere.py`. Single-word queries work best. The full-size file is the `!d` URL |
| **Unsplash** | Unsplash License (free commercial use; credit appreciated) | Guide photos, the best right-angle examples | `scripts/media/unsplash.py`. Needs `UNSPLASH_ACCESS_KEY` in the environment (never commit it). Fetch triggers the download ping the API guidelines require. Never imply a person endorses us |
| **Internet Archive** (Raimondas Lapinskas uploads) | Public Domain Mark (uploader-asserted) | Test clips, guide frames | `scripts/fixtures/harvest.py` pattern. Real gym, correct side and front angles |
| **DVIDS** (dvidshub.net, US military) | Public domain: US federal government work (17 U.S.C. 105), logged as `PD-USGov`; no endorsement implied | Bright test clips | Video pages and the player's HLS stream work; the download button needs a login and the search page is bot-blocked. Find videos in `https://www.dvidshub.net/sitemap-video-N.xml` (titles, durations, thumbnails). Skip items marked "Asset contains copyrighted material" (usually music). The Marine Corps Force Fitness Instructor library (2017, Quantico, video ids 517xxx/548xxx) is bright, steady, one person |
| **Negative Space**, **Skitterphoto** | CC0 | Guide photos | Small libraries, little gym content. Negative Space blocks Python's HTTP client; use curl |
| **Pexels** | Pexels License: free, no attribution, edits allowed; identifiable people not in a bad light, no implied endorsement | Test clips and photos | The website, search and API (key) are blocked from this cloud IP. The CDN (`images.pexels.com`) works with a known photo id |
| **Coverr** | Free commercial use, no attribution | Guide images only | **Bans using its footage to train or evaluate AI models**, so it's not for pipeline test clips |
| **Mixkit** | Per item: **Stock Video Free License** (commercial use, modify, no attribution) or **Restricted** (personal use only: not allowed). The item page's download box names the licence; the JSON-LD `copyrightNotice` is unreliable | Marketing sample clips | Licence text: `https://mixkit.co/license/modal/videoFree/`. Most gym clips are Restricted. Search `mixkit.co/free-stock-video/discover/QUERY/`; 1080p file `assets.mixkit.co/videos/ID/ID-1080.mp4` (the download button's URL). mixkit.co rate-limits (429) after a few dozen pages |
| **Wikimedia Commons**, **Openverse** | CC0 / PD items | Not usable from here | Rate-limited (HTTP 429) on this shared cloud IP. Openverse's anonymous API allows only a few calls |
| StockSnap, PublicDomainPictures, Pixabay, Videvo | (varies) | Not usable from here | Return 403 to this server |

**Gaps:** a side-on one-arm kettlebell lockout with the working arm nearest the camera (none on Unsplash or PxHere, Nov 2026; the snatch card still uses fixture frame 1030, fitted to 3:4) and a side-on *barbell* bench press at bench height (the bench card shows a side-on dumbbell press). Clean and jerk are covered (Unsplash: side-on clean start, backlit jerk with the bar cut off as the "don't").

**Guide photos** (Nov 2026 refresh): `scripts/media/guide_photos.py ORIG_DIR ...` crops the chosen originals to 900×1200 (3:4, what the cards show) and rebuilds the edited "don't" variants from `photo-do-front.jpg`. Fetch Unsplash originals with `UNSPLASH_W=2000` so the crops stay sharp.

**Keys:** never in the repo (it's public). Store `UNSPLASH_ACCESS_KEY` as a GitHub Actions secret for CI, and as an environment variable in the Claude cloud environment for sessions.

## Test clips (`services/worker/fixtures/clips`, gitignored)

Raw files sit in `services/worker/fixtures/raw/` (also gitignored); licences and hashes are in `media/LICENSES.csv`. Rebuild a clip from the worker folder with `.venv/bin/musclit prep RAW OUT --t0 S --t1 E`.

| Clip | Exercise, view | Raw (source) | Prep | Quality check |
|---|---|---|---|---|
| `pullup_back_bright.mp4` | Pull-up, directly behind (outdoor, daylight) | `dvids-1017606.mp4` ([DVIDS 1017606](https://www.dvidshub.net/video/1017606)) | `--t0 26.6 --t1 37.6` | warn: hands leave the top of the frame; 2 reps |
| `kb_swing_side_bright.mp4` | Kettlebell swing, side-on (bright gym) | `dvids-517548.mp4` ([DVIDS 517548](https://www.dvidshub.net/video/517548)) | `--t0 10 --t1 30.8` | pass; 10 reps |
| `curl_front_bright.mp4` | Biceps curl (EZ bar), front-on (bright red wall) | `dvids-753252.mp4` ([DVIDS 753252](https://www.dvidshub.net/video/753252)) | `--t0 0.2 --t1 10.2` | pass; 2 reps (burned-in title at 2.9-4.8 s) |
| `kb_press.mp4`, `kb_combo.mp4` | Kettlebell press, combo (dim basement) | `28kgx-2-4.mp4` (Internet Archive) | `--t0 2 --t1 19`, `--t0 19.5 --t1 34.4` | dim |
| `kb_snatch.mp4` | Kettlebell snatch (dim basement) | `snatch-test-32gb.mp4` (Internet Archive) | `--t0 150 --t1 190` | dim |
| `deadlift_lowcam.mp4` | Deadlift, low camera | `vid-20201025-193033.mp4` (Internet Archive) | `--t0 27 --t1 56` | fail (negative fixture) |

Fetch a DVIDS raw file: take the first (1920x1080) variant URL from `https://www.dvidshub.net/video/ID.m3u8` and run `ffmpeg -i VARIANT_URL -c copy -bsf:a aac_adtstoasc dvids-ID.mp4` (a remux, no re-encode; the hash can differ from the logged one).

**Not found as bright public-domain footage (Nov 2026):** a lat pulldown from behind (DVIDS only has a band pulldown, filmed in split screen); a squat or bench press exactly side-on (the Quantico squats are filmed at a 3/4 angle); a side-on barbell deadlift that passes the framing check (DVIDS 517483 is bright and side-on, but the near plate hides the feet at the bottom, framing 0.47: fail).

## Marketing sample clips (`services/worker/fixtures/clips/mkt_*.mp4`, gitignored)

Bright, licence-safe stock clips to render as sample Reels for the marketing site (hero and exercise pages). Rebuild from the worker folder with `.venv/bin/musclit prep RAW OUT --t0 S --t1 E` (crops 1080p landscape to 9:16, so the output is upscaled from 606×1080). Licences and hashes are in `media/LICENSES.csv`.

| Clip | Exercise, view | Raw (source, licence, creator) | Prep | Quality check (catalogue plan) |
|---|---|---|---|---|
| `mkt_lunge.mp4` | Lunge, side-on (QC reads side_right; bright living room, ankle weights) | `mixkit-42898.mp4` ([Mixkit 42898](https://mixkit.co/free-stock-video/woman-exercising-in-her-living-room-42898/), Mixkit Free, Mixkit) | full clip (14.2 s) | pass; 3 reps |
| `mkt_squat.mp4` | Barbell thruster (front squat + press), 3/4 front (QC reads side_right; gym, moderate light) | `mixkit-44414.mp4` ([Mixkit 44414](https://mixkit.co/free-stock-video/strong-woman-training-weightlifting-in-a-gym-44414/), Mixkit Free, rubenvelasco) | `--t0 3.5 --t1 21.5` | pass as Squat; 5 reps |

**Not found (Nov 2026)** as a bright, Free-licence clip that passes the check: kettlebell swing, deadlift or push-up side-on; pull-up or lat pulldown from behind; biceps curl front-on. Tried and rejected (all Mixkit Free): push-up side-on 50762 (person wider than a 9:16 crop: framing and angle fail), lat pulldown from behind 100549 (black and white, waist-up: framing fail), pull-up front-on 735 (feet at the bottom edge: framing fail), kettlebell swing 3/4 4506 and curl 1313 (close framing, moving camera), dim warehouse squats/lunges 52106 / 52117 / 52110 (warn: dark). Note that the whole-body rule (head and both ankles) also applies to a seated lat pulldown, so a from-behind pulldown only passes if the feet show.

**Sources for this search:** Pexels, Pixabay, Videvo, Mazwai, Dareful, ISO Republic (search/tag pages) and StockSnap return 403 to this server. Coverr has no usable clips (push-ups head-on, silhouetted squats; premium items need a plan) and bans using its footage to evaluate AI models. Flickr search works (Eric Astrauskas, a Toronto trainer, posts many CC BY 2.0 exercise videos, ~640×360) but its media CDN returns 403/429 and the video streams need Flickr's API key, so nothing can be downloaded. Wikimedia Commons pages load but `upload.wikimedia.org` returns 429; its exercise demos are CC BY-SA (not allowed) or low-bitrate CC BY 3.0 YouTube imports with burned-in captions. Internet Archive results for these exercises are mislabelled re-uploads.
