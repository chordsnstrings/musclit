# Musclit: Build Plan

Draft v2 · 30 Nov 2026. **What** we build is in `CLAUDE.md`, a condensed version of the scope PDF. This file covers **how** we build it, in what order, and what is still waiting on a decision.
Status key: **Decided** = settled · **Proposed** = default we'll use unless you say otherwise · **Blocked** = needs input from you.

---

## 0. Decision log

| # | Decision | Why | Status |
|---|---|---|---|
| D1 | Monorepo: pnpm workspaces and Turborepo for TypeScript, uv for Python | One repo, cached builds, shared contracts | Proposed |
| D2 | Web: Next.js (App Router, standalone output), strict TypeScript, Tailwind, shadcn/ui | Matches the spec; standalone output runs in Docker or on App Platform | Decided |
| D3 | Postgres with Drizzle ORM and drizzle-kit migrations; the schema lives in `packages/db` | Typed SQL with plain migrations the Python worker can also read | Proposed |
| D4 | Auth: **Better Auth** (a free library that runs inside our app, not an extra service) on our own Postgres (email/password, 6-digit email codes for verification and reset, rate limiting, TOTP 2FA, admin role) | The spec offered Supabase Auth or Auth.js. Auth.js credentials login has no built-in verification or reset and only supports JWT sessions. Supabase adds a second vendor and database. Better Auth covers every requirement out of the box, including the email-code flow that iOS PWAs need (D27). Writing our own would mean security-critical code we'd have to maintain | Recommended |
| D5 | BullMQ on Valkey. TypeScript adds jobs with `bullmq` (npm) and the Python worker consumes them with `bullmq` (PyPI). Queues: `analyse`, `render`, `ops` | One queue system across both languages | Decided |
| D6 | Cross-language contracts: Zod schemas in `packages/contracts`, exported to JSON Schema, then to Pydantic models (datamodel-code-generator). CI fails if they drift | Job payloads, the AI plan and style configs are defined once | Proposed |
| D7 | The worker writes only job status, progress, artefact keys and costs to Postgres. **All credit, money and email logic lives in TypeScript** (the ops worker). The worker emits `job.finished` / `job.failed` events onto the `ops` queue | Money logic stays in one place | Proposed |
| D8 | **Two-phase pipeline.** `analyse` runs before payment: probe, quality check, pose, AI plan, reps, preview assets. `render` runs after payment and reuses the analysis output | Payment happens after review, so analysis must finish first | Decided |
| D9 | Cards and text are **HTML/CSS (Mustache) templates shared by the web preview and the worker**. The worker rasterises each distinct card to a transparent PNG once, using headless Chromium (Playwright), then composites it | Preview and output come from the same source, so they always match | Proposed |
| D10 | Muscle overlays are drawn per frame in Python (NumPy/OpenCV) from templates anchored to pose landmarks | They have to follow the body every frame | Proposed |
| D11 | Live preview is composed in the browser. The worker supplies small JPEGs of the frames around each pause plus the landmarks; the TypeScript template evaluator (golden-tested against the Python one) draws the muscle overlays on a canvas; card HTML and logo go on top | Toggles and pause nudges update instantly with no worker round trip, even on a phone | Proposed |
| D12 | AI: Anthropic Python SDK. `claude-haiku-5-5` (effort `low`, structured output through `output_config.format`); fallback `claude-sonnet-5-5`. Muscle and exercise enums are constrained to our catalogue | Matches the spec; the output always maps to a template | Decided |
| D13 | The same single AI call also returns a fitness-content check (abuse filter) and the caption and hashtags | Keeps it to one call per video | Proposed |
| D14 | Progress updates: the browser polls the job row every 2 s. No websockets | Simple, and works on every hosting stage | Proposed |
| D15 | `musclit.com` = marketing site (Astro, static) · `app.musclit.com` = the installable PWA · `staging.app.musclit.com` | Keeps the static site separate; the PWA's scope is the whole app origin | **Blocked: domain** |
| D16 | Infrastructure as code: Terraform (DigitalOcean provider) for VPC, Droplets, PG, Valkey, Spaces, firewall, DNS and monitoring. App Platform from an app spec via `doctl`. Terraform state in a private Spaces bucket | Repeatable, reviewable infrastructure | Proposed |
| D17 | Stage-1 deploys are **pull-based**: GitHub Actions pushes images to DOCR; a systemd timer on the Droplet pulls the `prod` tag, runs migrations, runs `compose up -d`, health-checks, and rolls back on failure. No inbound SSH | Meets the spec's security rules on a single box | Proposed |
| D18 | **Media: CC0 only** (§11) | Your rule | Decided |
| D19 | Fonts: SIL OFL only (embedded in videos and the web) | Free commercial embedding | Proposed |
| D20 | Email: Resend, with React Email templates (TypeScript) | Spec | Decided |
| D21 | Error tracking: Sentry free tier for web and worker | Faster debugging of failed renders | Proposed: optional |
| D22 | Output: 1080×1920 H.264 High, yuv420p, 30 fps CFR, ~10 Mbps, AAC 128k 48 kHz, faststart. Input that isn't 9:16 is scaled to fit and **padded with the style's background colour** (never cropped or blurred). HDR (HLG/PQ) is tone-mapped to BT.709 | Instagram-safe. "Footage never altered" rules out cropping and blur | Proposed |
| D23 | **Consumer only.** No B2B API, team seats or white-label | Your decision | Decided |
| D24 | **Mobile-first PWA** for trainers who aren't technical: `app/manifest.ts` (standalone, portrait, maskable icons, screenshots), Serwist service worker (caches the app shell and guide images, offline page, "update ready" toast), iOS meta tags and splash images | Installs from the browser with no app store and feels like a native app | Decided |
| D25 | **Our own install overlay** for iOS, Android, in-app browsers and desktop (§7.2) | Android has a native prompt; iOS and in-app browsers need guided steps | Decided |
| D26 | Plain-language UX rules (§7.1): one main action per screen, "Reels left" instead of credits, "Making your Reel" instead of render, 48 px tap targets, WCAG 2.2 AA. Usability test with 5 trainers before the beta | The users are trainers, not tech people | Decided |
| D27 | Email verification and password reset by a **6-digit code typed in the app**, with the link as a backup. Correct `autocomplete` attributes so password managers and code autofill work | On iOS an installed PWA doesn't share its login with Safari, and email links open in Safari, so links alone strand users | Proposed |
| D28 | **Stripe Embedded Checkout** (`ui_mode: embedded`) inside the app, with Apple Pay and Google Pay. The Customer Portal stays a redirect (rarely used) | Keeps payment inside the installed app; a redirect breaks out of iOS standalone mode | Proposed |
| D29 | **"Save to Photos / Share"** through the Web Share API with the MP4 file (lands in Photos or straight in Instagram), plus one-tap "Copy caption". A plain download is the fallback | On iOS a download goes to Files, not Photos, and trainers post from Photos | Proposed |
| D30 | **Web Push "Your Reel is ready"** (installed PWA on iOS 16.4+, any Android). Permission is asked only after the first "Make my Reel" tap; an email is always sent too | Faster than email for a 2-minute wait | Proposed |
| D31 | **Resumable multipart uploads** (presigned part URLs, progress, auto-retry, resume after the app was in the background) plus a screen wake lock while uploading | Phone uploads over mobile data get interrupted | Proposed |

---

## 1. Repo layout

```
apps/
  web/            Next.js PWA: mobile-first user app, manifest + service worker, /admin, API routes, Stripe webhook
  ops/            Node BullMQ worker: emails, credit release, Stripe fee backfill, alerts, cleanup crons
  site/           Astro marketing site (static)
services/
  worker/         Python 3.12 (uv): analyse + render jobs; MediaPipe, ffmpeg, OpenCV, Playwright
packages/
  db/             Drizzle schema + migrations (single source of truth for SQL)
  contracts/      Zod schemas → JSON Schema → Pydantic (job payloads, AI plan, style config, templates)
  billing/        Credit ledger + Stripe handlers (TS, used by web + ops)
  styles/         8 style folders: style.yaml, card templates (HTML/CSS), OFL fonts
  catalogue/      exercises.yaml, muscles.yaml, templates/<muscle>.<view>.yaml (the moat)
  emails/         React Email templates
  ui/             shared React components (preview compositor, body map)
media/            CC0 assets + LICENSES.csv manifest (guide photos, marketing media, fixtures index)
infra/
  terraform/      DO resources; workspaces: staging, production
  compose/        stage-1 docker-compose + Caddy + updater
  appspec/        App Platform specs (stage 2+, marketing site)
scripts/
  content/        marketing content generator (Python, Batch API)
  stripe/         idempotent product/price setup
.github/workflows/
docs/             PLAN.md, runbooks, ADRs
```

Local development: `docker compose -f infra/compose/dev.yml up` starts Postgres, Valkey and MinIO (local S3), plus a Stripe CLI forwarder.

---

## 2. Data model (Postgres)

- **Auth (Better Auth):** `user`, `session`, `account`, `verification`, `two_factor`. App columns on `user`: `role` (user|admin), `stripe_customer_id`, `payment_failed_at`, `guide_ack_at`, `logo_key`, `logo_corner`, `deleted_at`.
- **jobs:** `id`, `user_id`, `status` (§3), `stage`, `progress`, `input_key`, `input_meta` (duration, size, fps, codec, rotation, hdr), `qc` (verdict + reasons), `artefacts` (keys for normalized.mp4, landmarks.npz, sheet.jpg, preview frame, overlay PNGs, slots.json), `plan_ai`, `plan_model`, `plan_confidence`, `plan_user` (edits), `style_id`, `logo_on`, `audio_on`, `output_key`, `caption`, `hashtags`, `error_code`, `error_detail`, `spend_event_id`, `cpu_s_analyse`, `cpu_s_render`, timestamps, `expires_at`.
- **credit_lots:** `id`, `user_id`, `kind` (single|batch|monthly|admin), `granted`, `remaining` (0..granted, enforced by a CHECK constraint), `purchase_id`, `created_at`.
- **credit_events:** `id`, `user_id`, `lot_id`, `delta`, `reason` (grant|spend|release|refund_removal|admin_adjust), `job_id`, `stripe_event_id`, `actor_id`, `created_at`. This is the spec's ledger, with a lot reference added.
- **purchases:** `kind` (single|batch|monthly_invoice), Stripe ids (checkout session, invoice, payment intent, charge), `gross`, `currency`, `stripe_fee`, `tax`, `net`, `refunded`, `status`.
- **subscriptions:** `stripe_subscription_id`, `status`, `current_period_end`, `cancel_at_period_end`, `started_at`, `ended_at`.
- **stripe_events:** `id` (evt_…, primary key), `type`, `received_at`, `processed_at`, `error`. Provides webhook idempotency.
- **Costs:** `job_costs` (job, item: ai|compute|storage|bandwidth|stripe_fee|fixed_share, qty, unit, usd, meta), `model_prices` (model, effective_from, input/output/cache-write/cache-read $ per MTok), `infra_rates` (resource, effective_from, $ per unit), `fixed_costs` (month, item, usd).
- **audit_log:** `actor_id`, `action`, `target`, `before`, `after`, `created_at`.
- **push_subscriptions:** `user_id`, `endpoint`, `p256dh`, `auth`, `user_agent`, `created_at`.
- **ux_events:** `user_id`, `name` (install_shown, install_accepted, install_dismissed, first_standalone_open, upload_started, upload_failed, …), `props`, `created_at`. Feeds an onboarding and install funnel in admin.
- **Kept out of the DB:** the exercise/muscle catalogue, templates and styles live as versioned files in the repo, and jobs store their ids plus `catalogue_version`. Rate-limit counters live in Valkey.

**Credit algorithm (in `packages/billing`, inside one transaction):**
- **Spend:** `SELECT … FOR UPDATE` on the user's lots where `remaining > 0`, ordered monthly first, then oldest. Decrement the first, insert a `spend` event and store its id on the job.
- **Release** (render failed): increment the same lot and insert a `release` event. Idempotent per job.
- **Refund removal** (`charge.refunded`): on that purchase's lot, a full refund removes everything remaining; a partial refund removes `min(remaining, floor(refunded / unit_price))`.
- **Balance** = `SUM(remaining)`. Property tests check that the balance is never negative and that replaying events changes nothing.

---

## 3. Job lifecycle

```
created ─upload done─▶ uploaded ─▶ analysing ─┬─▶ rejected (QC fail / non-fitness; never charged)
                                              ├─▶ qc_warning ─user continues─▶ review
                                              └─▶ review ─▶ awaiting_payment (single via Checkout)
review / awaiting_payment ─credit reserved─▶ queued ─▶ rendering ─┬─▶ done ─7 days─▶ expired
                                                                  └─▶ failed (credit released, email)
```

Watchdogs (ops cron): a job stuck in `analysing` for over 10 min or `rendering` for over 15 min is marked failed, and its reserved credit is released.

---

## 4. Worker pipeline

### `analyse` job (before payment, free, rate-limited)
1. **Probe.** Run ffprobe and reject: no video stream, over 60 s, under 3 s, landscape after rotation ("Film vertically"), or a short side under 720 px (warn under 1080).
2. **Normalise.** Convert to 30 fps CFR H.264 (CRF 18, keeping the source resolution up to 1080×1920), apply rotation, tone-map HDR to BT.709, and convert audio to AAC 48 kHz. Save as `work/{job}/normalized.mp4`.
3. **Pose.** MediaPipe Pose Landmarker in VIDEO mode with `num_poses=2` so a second person is detected. Produces 33 landmarks with visibility, smoothed with a One Euro filter, saved as `landmarks.npz`. Benchmark the full vs heavy model in M1.
4. **Quality check (no AI cost yet).** Thresholds live in config and are tuned on fixtures; each check gives pass/warn/fail with plain-English reasons.
   - Framing: share of frames with head and both ankles visible and inside the margins ("Your legs are out of frame").
   - Light: brightness of the person's region, plus backlight (background much brighter than the person).
   - Shake and zoom: global motion from background feature tracking (ORB + RANSAC, person masked out).
   - People: a second pose in more than 20% of frames.
   - Tracking: mean visibility of the joints that matter.
   - Reps: fewer than 2 detected (checked after step 6) is a warning.
5. **AI plan: one call.**
   - **Input:** a contact sheet laid out as **7 columns × 4 rows** of 9:16 tiles (28 frames). That shape comes out roughly square and uses the image's pixel budget best; the spec's "4×7" laid out as a tall sheet would shrink the tiles. Add a faint skeleton overlay if evals show it helps. Plus the downsampled motion curves (wrist, elbow, hip, knee) and the catalogue of exercise and muscle ids per view.
   - **Output (JSON schema, enums from the catalogue):** `is_fitness_clip`, `exercise_id | "unknown"`, `display_name`, `camera_angle` (back|front|side_left|side_right), `confidence`, `muscles[{id, role: primary|secondary|assist, cue}]`, `pause_frames[]`, `caption`, `hashtags[]`.
   - **Call settings:** `claude-haiku-5-5`, `output_config: {format: <json_schema>, effort: "low"}`, `max_tokens` ≈ 4000 (thinking is billed as output). Check `stop_reason` (refusal / max_tokens) before parsing.
   - **Fallback to `claude-sonnet-5-5`** on any of: refusal (Haiku 5.5 has no server-side fallback), schema failure, confidence under 0.6, unknown exercise, or a view with no templates.
   - **Logging:** record usage tokens (input/output/cache) and the model into `job_costs`. Cache the stable system prompt and catalogue prefix if it reaches the model's minimum cacheable length, and confirm with `cache_read_input_tokens`.
   - **Estimated cost:** about $0.001–0.003 per video on Haiku 5.5 ($0.10/$0.50 per MTok) and about $0.02–0.04 when it falls back to Sonnet 5.5 ($2/$10). Compute dominates the $0.03 budget.
   - If `is_fitness_clip` is false, reject the clip without charging. An unknown exercise shows "not supported yet" and is logged so we know which exercises to add next.
6. **Reps.** Each exercise in the catalogue names its rep signal (e.g. wrist y for pulldowns, hip y for squats, elbow angle for curls). Use `scipy.signal.find_peaks` with prominence, then snap the AI's pauses to the nearest real contracted extreme within ±0.5 s. Cap at 4 pauses.
7. **Preview assets.** Produce a JPEG of the first pause frame, one transparent overlay PNG per candidate muscle, bracket geometry, and the card-slot safe zones (`slots.json`). Move the job to `review`.
8. **Costs.** Record CPU seconds (`getrusage`, self plus children, so ffmpeg counts) to `job_costs`.

### `render` job (after a credit is reserved)
1. Merge the AI plan with the user's edits (exercise name, muscle toggles, pause nudges are authoritative, style, logo, audio).
2. Build the timeline: normal playback, a freeze hold at each pause (hold length set by the style), and an end summary card.
3. Render the cards: fill the Mustache templates and screenshot each distinct card once to a transparent PNG with one persistent Chromium per worker.
4. Composite every frame: footage (scaled and padded only), soft-edged red muscle polygons with no outline, smoothed corner brackets, card PNGs in their solved slots, header text with a soft shadow, the pause marker and the logo. Pipe raw frames to ffmpeg libx264.
5. Audio: loop the original audio with a crossfade to cover the freezes, then `loudnorm` two-pass to −14 LUFS. If the user mutes it, use a silent AAC track.
6. Mux with faststart, upload to `renders/{user}/{job}.mp4`, mark the job done, and emit `job.finished` with CPU seconds and bytes.
7. Any failure sets `failed` with an `error_code` and emits `job.failed`; the ops worker releases the credit and sends the email. BullMQ retries twice for transient I/O errors only.

**Performance target** (2 vCPU, 60 s clip): analyse ≤ 45 s, render ≤ 75 s. If we miss it, run pose at 15 fps with interpolation and use x264 `veryfast`.

---

## 5. Muscle-template library (the moat)
- **Unit:** one template per muscle per view (back, front, side; the other side is mirrored).
- **Format** (`templates/<muscle>.<view>.yaml`): each polygon vertex is a weighted sum of up to 3 landmarks, plus an offset along a local body axis scaled by torso length. Optional fields: `visible_if`, z-order, feather ratio.
- **Evaluators:** one in Python (worker) and one in TypeScript (editor and marketing body map), about 40 lines each. Shared golden tests in CI give both the same input and expect the same polygon.
- **Template editor** (`/admin/templates`, admin only): load a fixture's frames and landmarks, drag vertices, auto-solve the anchors, scrub through frames to check tracking, then export YAML into a PR.
- **Catalogue** (`exercises.yaml`): id, aliases, views, muscles by role per view, rep signal, pause extreme, default cues, hashtag seeds.
- **Coverage:** 20 exercises (the top of the marketing list once ordered by Bing volume), about 25 muscles, about 55–65 templates.
- **Quality bar:** at least 3 fixture clips per exercise (different bodies and gyms), where CC0/PD footage exists (§11), and a coach signs off every template. AI-plan eval on 60+ labelled clips, with targets:
  - exercise top-1 ≥ 95%
  - primary-muscle recall ≥ 95%
  - pause within ±5 frames of the labelled rep extreme ≥ 90%

---

## 6. Styles system
- **Style folder** `packages/styles/<id>/style.yaml`: palette, OFL fonts, overlay colour and alpha, feather, bracket style, pause marker (text, case, shape), card templates (header, muscle card, end summary; optional progress bar, chip row, coaching cue), slot preferences, hold durations and header shadow. It is validated by a Zod schema. Adding a style means adding a folder; no code changes.
- **Placement solver:** for each hold, take the union of the red area and brackets plus a margin, and pick the highest-priority slot that doesn't intersect it. If none fits, scale the card down, then try the opposite region. **Unit tests assert that nothing ever overlaps the red area or brackets** (a hard rule in the spec).
- **Card text** stays plain English. Lint the templates for disallowed words such as "Paus" and "Rygg".
- **Visual regression:** the worker renders a fixed frame per style and compares it with a golden PNG (SSIM ≥ 0.99).

---

## 7. Web app (consumer, mobile-first PWA)

### 7.1 UX rules (trainers, not tech people)
- Phone first; desktop works too. One main action per screen, with a big button within thumb reach at the bottom.
- Plain words: "Reels left" (never "credits"), "Making your Reel…" (never "rendering"), "Checking your video" (never "QC"). No settings the user has to understand.
- Good defaults so most people just tap **Looks good**: exercise, muscles, pauses, last-used style and logo are all preselected. Editing sits behind **Change**.
- Every error says what happened and how to fix it, with a photo from the filming guide ("Your feet are cut off. Step back so your whole body fits.").
- 48 px tap targets, text that follows the phone's font size, WCAG 2.2 AA contrast, usable one-handed. Choices are remembered (style, logo corner, sound).

### 7.2 Install overlay
Never shown inside the installed app (`display-mode: standalone` / `navigator.standalone`).

| Where the user is | What they see |
|---|---|
| Android: Chrome, Edge, Samsung Internet | A bottom sheet with the app icon, "Add Musclit to your home screen. No app store needed." and one **Install** button, which fires the saved `beforeinstallprompt`. Afterwards: "Done! Open Musclit from your home screen." |
| Android browser without the prompt (Firefox, or the prompt already used) | The same sheet with 2 illustrated steps: ⋮ menu → **Install app** / **Add to Home screen** |
| iPhone/iPad: Safari, or Chrome/Edge on iOS 16.4+ | A sheet with 2 illustrated steps: tap **Share** (drawn as it looks) → **Add to Home Screen**. An animated arrow points to where Share sits in that browser (bottom bar in iPhone Safari, top on iPad and in Chrome) |
| Instagram, Facebook, TikTok and other in-app browsers | Nothing can be installed there and logins don't carry over. Before sign-up, show "Open in Safari/Chrome to get the app" with steps (••• → Open in browser), a **Copy link** button, and on Android a button that opens Chrome directly (`intent://`) |
| Desktop Chrome/Edge | A small **Install app** button in the header, no overlay. Desktop Safari: steps in Help |

- **When:** once on the welcome screen ("Not now" allowed), again after the first Reel is saved, then at most once every 7 days after a dismissal. Always available under Menu → **Install app**.
- **iOS quirk:** the installed app keeps its own login, separate from Safari. Its first screen says "Welcome! Log in once to finish setup", and the password manager autofills it. Email codes (D27) mean nobody bounces between Safari and the app.
- **Measured:** install shown, accepted and dismissed, plus the first launch from the home screen (`ux_events`).

### 7.3 Screens
- **Welcome / Sign up / Log in / Enter code / Forgot password.**
- **Home** (`/app`): "Reels left: 7", a big **New Reel** button, recent Reels.
- **New Reel** (`/app/new`):
  - The first time, the filming guide: 4 swipeable cards with real photos, ticked once with "Got it". One tip: film in 1080p at 30 fps, because 4K files go over 200 MB.
  - **What are you filming?** Pick the exercise (search, the launch exercises, or "Something else"). Its **filming card** follows: where the phone goes (drawn top-down), how high, how far, one key tip, and a real "do" photo (plus a "don't" where useful). This is the step that gets the exact angle right first time. The choice goes to the analysis as a hint, and the review flags a mismatch.
  - **Set up your shot** (D40): a 6-step walkthrough filled in for that exercise: phone ready, pick your spot, place the phone (exact view, height, distance, tip), check the frame with a practice rep, film it, watch it back. Each step says why. It's shown every time until the trainer has made 3 Reels, then sits behind "How to film". The **Before you press record** checklist is always shown, and so is **What we can and can't fix** (we never alter footage; dark or shaky stays dark or shaky). Source: `packages/content/filming-guide.yaml` `walkthrough`; filled by `scripts/content/walkthrough.py`; readable copy in `docs/filming-walkthrough.md`.
  - **Choose video** opens the photo library or files (`<input type="file" accept="video/*">` with no `capture` attribute). **Uploads only:** trainers film with their phone's camera app; the app never records (D42).
  - Upload progress with "Keep Musclit open". If interrupted, it resumes.
- **Reel** (`/app/reels/[id]`) changes with the state:
  - "Checking your video…" with friendly stage names.
  - If the check fails: the reason, the fix and a photo, plus **Try another video**. If it's borderline: the warning plus **Continue anyway**.
  - **Check and choose:**
    - "We found: Lat Pulldown. Working: Lats, Biceps."
    - Muscles as chips you tap on or off.
    - Pause points moved with **Earlier / Later** buttons (no timeline scrubbing).
    - Styles as swipeable preview cards, with logo and sound toggles.
    - A big **Make my Reel** button. It spends a Reel, or opens payment inside the app if none are left.
  - "Making your Reel…" with stages. Safe to leave: a push notification and an email arrive when it's ready.
  - **Done:** player, **Save to Photos / Share** (share sheet to Photos or Instagram), **Copy caption**, Download, and "Available until 7 Dec".
- **Buy Reels** (`/app/buy`): 1 Reel $2 · 90 Reels $135 ($1.50 each) · Monthly, 10 Reels for $19.99. Paid inside the app with Apple Pay, Google Pay or card. **Manage plan** opens the Stripe portal.
- **Settings:** name, password, logo (upload and corner), notifications, install app, delete account. **Help:** how to film, FAQ, contact. Plus `/terms`, `/privacy`, `/content-policy`.

### 7.4 PWA plumbing
- **Manifest:** `name`/`short_name` "Musclit", `id` and `start_url` `/app`, `scope` `/`, `display: standalone`, `orientation: portrait`, theme and background colours, 192/512 px and maskable icons, and `screenshots` (for the richer Android install sheet).
- **iOS extras:** `apple-touch-icon`, the `apple-mobile-web-app-*` meta tags, and startup images generated from our own logo.
- **Service worker (Serwist):**
  - precache the app shell
  - cache guide images (stale-while-revalidate)
  - API calls and uploads go to the network only
  - an offline page
  - a "New version ready, tap to refresh" toast
  - the push handler
- **Web Push:** VAPID keys (kept secret), `web-push` in the ops worker, and the `push_subscriptions` table. Tapping the notification opens that Reel.
- **Returning to the app:** on `visibilitychange`, refresh the Reel's status and the Reels left, so the screen is current after payment, push or switching apps.

### 7.5 API and limits

**API (route handlers):** `/api/auth/*`, `POST /api/uploads`, `POST /api/jobs/:id/uploaded`, `GET /api/jobs[/:id]`, `PATCH /api/jobs/:id/plan`, `POST /api/jobs/:id/continue`, `POST /api/jobs/:id/render`, `GET /api/jobs/:id/download`, `POST /api/billing/checkout`, `POST /api/billing/portal`, `POST /api/stripe/webhook`, `POST /api/logo`, `POST /api/push/subscribe`, `POST /api/events`, `/api/admin/*`, `GET /api/health`.
- `POST /api/uploads` starts a multipart upload and returns presigned part URLs (10 MB parts, up to 200 MB). The client keeps the upload state in IndexedDB so it can resume.
- `POST /api/jobs/:id/uploaded` does a HEAD check, then enqueues `analyse`.
- `POST /api/jobs/:id/render` spends a credit, or returns an Embedded Checkout client secret if the user has none.
- `GET /api/jobs/:id/download` returns a short-lived signed URL.
- `POST /api/logo`: PNG or SVG; SVGs are rasterised to PNG on upload.

**Upload checks:** the browser pre-checks type, size and duration from the `<video>` metadata, and the server checks again with ffprobe. A file over 200 MB gets a plain message: "This video is too big. Film in 1080p or trim it."

**Rate limits (Valkey):**
- Analyses: 5 a day for accounts that have never bought anything, 30 a day after a purchase, and 2 at a time.
- Upload URLs: 10 an hour.
- Login and reset limits come from Better Auth.

**Account deletion:** removes the logo and files, anonymises jobs, and keeps purchase records for accounting.

---

## 8. Billing (Stripe)
- **Setup** (`scripts/stripe/setup.ts`, idempotent by lookup keys): product "Reel render" with prices `single_2usd` and `batch_90_135usd`; product "Monthly plan" with price `monthly_10_1999usd`. Customer Portal allows cancel at period end, card updates and invoices.
- **Checkout:** Embedded Checkout (`ui_mode: embedded`, D28) shown inside the app. `payment` mode for single and batch, `subscription` mode for the plan, with `client_reference_id` = user id, `metadata.job_id` for singles, and `automatic_tax` once the selling entity is registered.
- **Apple Pay:** register the app domain for Apple Pay in Stripe.
- **Return page:** works even without a session (it just says "Payment received"), and the app picks up the new Reels by polling.

| Event | Handling |
|---|---|
| `checkout.session.completed` | **payment mode:** create the purchase and grant a lot of 1 or 90 (decided by the price id). If `job_id` is set, reserve the credit and enqueue the render. **subscription mode:** link the customer and create the subscription; **grant 0** (`invoice.paid` grants), so month 1 isn't credited twice |
| `invoice.paid` | When `billing_reason` is `subscription_create` or `subscription_cycle`: create the purchase and grant a monthly lot of 10. Clear `payment_failed_at` |
| `invoice.payment_failed` | Set `payment_failed_at` and email the user (Stripe Smart Retries runs alongside) |
| `customer.subscription.updated` | Sync status and `cancel_at_period_end` (feeds the admin Subscribers page; not in the spec) |
| `customer.subscription.deleted` | Mark cancelled; no further grants; existing credits stay |
| `charge.refunded` | Refund removal on that purchase's lot (§2); record the refunded amount |
| `charge.dispute.created` | Flag the account and alert admins (not in the spec; a cheap safety net) |

- **Handler rules:** verify the signature, insert into `stripe_events` first (a duplicate means return 200 and do nothing), process inside one transaction, and record any failure on the event row plus an admin alert.
- **Fees:** retrieve the charge with the balance transaction expanded and store the exact fee. If it isn't available yet, an ops job backfills it.
- **Tests:**
  - ledger unit and property tests
  - handler tests using fixture events signed locally
  - **gate E2E in test mode:** Stripe CLI forwarding, Test Clocks for renewals, card `4000 0000 0000 0341` for failed renewals, refunds, duplicate-event replay, and a render failure that releases its credit

---

## 9. Admin (`/admin`)
- **Access:** admin role plus enforced TOTP. Every page has a CSV export, and every mutation writes to `audit_log`.
- **Pages:**
  - Overview
  - Subscribers (MRR, churn, average lifetime)
  - Customers, with a detail view (LTV, jobs, purchases, manual credit grant)
  - Purchases (gross, fee, net, refunds, Stripe links)
  - Videos (per day, failure rate, average render time, most-used styles and exercises)
  - Cost per video
  - P&L, with a **cash** view and an **earned** view (credit revenue counts when the credit is spent; unused credits are a liability)
  - Credits (sold, used, unused, burn per day)
  - Settings (model prices, infra rates, monthly fixed costs)
  - Templates editor (§5)
- **Cost per job** = AI tokens × `model_prices` (dated) + CPU seconds × `infra_rates` + storage (bytes × days) + egress + Stripe fee share (a batch or plan fee is spread across its credits) + fixed-cost share (that month's fixed costs ÷ that month's videos).
- **Alerts** (ops cron every 10 min, emailed to admins):
  - cost per video over $0.10
  - failure rate over 5% in an hour
  - a webhook error
  - a paid purchase with no lot granted within 5 min
  - a dispute

---

## 10. Infrastructure and operations (DigitalOcean BLR1)

**Stage 1 (launch):**
- **Terraform** (`infra/terraform`, workspace `production`):
  - a VPC
  - Droplet `s-2vcpu-4gb` with the monitoring agent
  - Managed PG (smallest size; trusted source is the Droplet only)
  - Spaces bucket **`musclit-media`**: private, with lifecycle rules expiring `uploads/`, `renders/` and `work/` after 7 days, and CORS for the app origin
  - Spaces bucket **`musclit-public`** with the CDN, for `guide/` and marketing media
  - DO DNS, plus Resend's SPF/DKIM records
  - a cloud firewall allowing inbound 80/443 only (no SSH; the DO console is the emergency access path)
  - uptime checks and alert policies
- **Compose services:** `caddy` (automatic TLS), `web`, `ops`, `worker-analyse` (queue `analyse`, concurrency 1), `worker-render` (queue `render`, concurrency 1), `valkey` (AOF on, password, internal network only), `updater` (D17). Running separate analyse and render workers means a long render never blocks a user waiting on their review screen.
- **Secrets:** sensitive Terraform variables, written into `/etc/musclit/env` (root-only) by cloud-init. Terraform state sits in a private Spaces bucket. **Never in the repo.** From stage 2, App Platform's encrypted environment variables.

**Staging:** the same Terraform with workspace `staging`, created on demand (`make staging-up` / `make staging-down`) with Stripe test keys, a containerised Postgres and 1 worker. From stage 2 it runs continuously at `staging.app.musclit.com`.

**CI/CD (GitHub Actions):**
- **On pull requests:** turbo lint, typecheck and test for the packages that changed; ruff, mypy and pytest for the worker; contract drift check; CC0 manifest check; Playwright smoke test against the compose stack.
- **On `main`:** build the `web`, `ops` and `worker` images and push them to DOCR tagged with the commit sha and `prod`. The updater then runs migrations, swaps containers, health-checks and rolls back on failure.
- **Stage 2+:** this becomes the spec's flow (App Platform deploys with pre-deploy migrations; the worker pool rolls one machine at a time).

**Monitoring:**
- DO alerts: CPU over 80% for 10 min, memory over 85%, disk over 80%.
- Uptime checks on the app, `/api/health` and the marketing site.
- App-level alerts from §9.
- Sentry (D21).
- Docker log rotation.

**Backups:** managed PG daily backups with point-in-time restore. Run a restore drill before launch, then quarterly.

**Scaling:** move between stages using the spec's triggers (render queue wait over 5 min, or CPU sustained over 70%). The code is the same at every stage; only the compose file and app spec change.

---

## 11. Media and licensing policy (CC0 only)
- **Rule:** every photo, video or graphic we didn't create must be **CC0 1.0** or carry the **Public Domain Mark**. The same applies to any music library we add later. **Unsplash, Pexels and Pixabay don't qualify**: each has its own licence, not CC0. This replaces the spec's Unsplash filming-guide photos.
- **Sources:** Wikimedia Commons (CC0 / PD, including US-government public-domain footage) for video and images. Internet Archive (CC0 filter) for video. Openverse (`cc0` / `pdm`) for images only, since it doesn't index video. Anything else only after checking the licence of the specific file.
- **Media we create** (body-map art, renders) is dedicated CC0 by us, so the rule holds everywhere. **We don't film our own test clips; test clips are general CC0/PD footage** (your decision).
- **Manifest:** `media/LICENSES.csv` records path, source URL, licence (`CC0-1.0` | `PDM-1.0`), author if known, retrieval date, sha256 and notes. **CI fails** if any file under `media/`, `apps/site/public/media/` or the worker's fixtures is missing from it, or has any other licence.
- **Caveat:** CC0 waives copyright only, not likeness or trademark rights. For marketing, prefer images without identifiable faces or brand logos. Edited "don't" examples for the guide are fine (CC0 allows edits).
- **Test clips (fixtures):**
  - `scripts/fixtures/harvest.py` searches the sources above, keeps only CC0/PD files, logs each in the manifest, and stores the clips in a private Spaces bucket (`musclit-fixtures`), not in git.
  - Landscape clips may be cropped to 9:16 when the whole body fits. CC0/PD allows edits, and this only applies to our test data, never to user footage.
- **Availability probe (30 Nov 2026, Wikimedia Commons only):** about 120 CC0/PD video hits across 13 exercise searches. They are mostly landscape US military fitness-test and PT footage.

  | Coverage | Exercises |
  |---|---|
  | Usable | push-up, pull-up, bench press, deadlift, lunge, plank |
  | Thin | squat |
  | **None found** | lat pulldown, biceps curl, kettlebell swing, machine and cable exercises |

  Next we search Internet Archive.
- **What follows from the probe:**
  - Templates are per muscle × view, so a view covered by one exercise also serves similar ones (the pull-up back view supplies lat templates for the lat pulldown).
  - Recognition evals for machine exercises will have few or no clips until more CC0 footage turns up. Optionally (§15), beta users could opt in to share clips for private accuracy testing. These would never be published or committed.
- **Licence caveat:** military footage shows identifiable people and mustn't imply endorsement. It's for internal tests only, never for marketing.
- **User uploads** are not covered by this rule. They stay the user's content, and the Terms grant us processing rights only.

---

## 12. Marketing site (launch content)
- **Superseded by D62:** the site is the `(site)` route group in `apps/web`, prerendered, on the same App Platform app.
- **Pages:** 5 core, 30 exercise, 8 muscle hubs, 6 comparisons, 5 guides, 1 free tool. 55 in total.
- **Pipeline** (`scripts/content`, Python):
  1. Order the 30 exercises by Bing Webmaster keyword data (`BING_WEBMASTER_API_KEY` from env).
  2. A generation batch (Message Batches, 50% price) with web search (`web_search_20260209`, `max_uses` around 5) returns structured page JSON: a 2–3 sentence direct answer, muscles ranked from primary to assist, form cues, an FAQ and sources. Model: `claude-opus-5-5`, or Sonnet 5.5 if you prefer cheaper. A spike in M9 checks that server tools behave in Batches (`pause_turn`); if not, we fall back to the standard API.
  3. A fact-check batch pass flags unsupported claims, and you skim the result once.
  4. Code (not AI) adds titles and meta, JSON-LD (Article, FAQPage), internal links between exercises, hubs and comparisons, `sitemap.xml`, `robots.txt` allowing AI crawlers, and `/llms.txt`.
- **Visuals:** body-map SVGs drawn by our own renderer (original art, CC0). Exercise overlay clips are used only where a CC0 or self-shot clip exists. The free tool is an Astro island that reuses the TypeScript template evaluator and the catalogue.
- **After launch (by hand):** submit the sitemap in Google Search Console and Bing Webmaster Tools. The weekly SEO agent is out of scope.
- **Cost:** about $10–20 of Claude usage.

---

## 13. Testing and quality

| Layer | Tooling | Covers |
|---|---|---|
| TypeScript unit | Vitest | billing ledger (property tests), webhook handlers, placement solver, template evaluator (golden), style schema |
| Python unit and golden | pytest | probe/QC verdicts, rep detection on fixtures (count, pause frame ±5), template evaluator (golden, same as TypeScript), audio loudness |
| Visual | worker snapshot + SSIM | 8 styles × fixed frame; the no-overlap rule |
| AI eval | `services/worker/eval` | 60+ labelled clips; exercise accuracy, muscle recall, pause accuracy, cost per clip; run on any prompt, model or catalogue change |
| E2E | Playwright with iPhone and Pixel emulation, one spec per flow | sign-up with code · upload, analyse, Check and choose · pay (Stripe test), render, save · Buy Reels (batch, subscribe, portal) · install overlay per platform (user-agent emulation) · admin 2FA |
| Devices (manual, each milestone) | Real phones | iPhone Safari and the installed app (current and previous iOS), Android Chrome and the installed app, Samsung Internet, Instagram's in-app browser. For each: install, sign up with a code, upload over 4G, pay with Apple/Google Pay, push, Save to Photos |
| Usability | 5 trainers, think-aloud sessions | Each makes a first Reel without help in under 5 minutes |
| Gate | Stripe test mode + Test Clocks | §8 checklist; **the paid beta doesn't open until it's green** |

Each change runs targeted checks only (the touched packages plus that flow's e2e spec). A full run happens at each milestone.

---

## 14. Milestones

There is no prototype codebase: the lat pulldown Reel in the spec was made in a one-off Claude chat. So we build the worker from scratch: about 8 weeks, against the spec's 7. Code from that chat is optional reference only.

| # | Milestone | Deliverables | Exit criteria |
|---|---|---|---|
| M0 | Foundations (days 1–3) | Monorepo, CI, contracts pipeline, dev compose, Terraform skeleton, CC0 manifest check, fixture harvest script + first CC0/PD batch | CI green; `pnpm dev` and the worker run locally |
| M1 | Pipeline CLI (weeks 1–2) | `musclit render clip.mp4 --style archive` end to end: probe, QC, pose, AI plan, reps, 3 exercises' templates, card renderer, compositor, audio | Lat-pulldown fixture produces a Reel that meets every style rule; ≤120 s on 2 vCPU |
| M2 | Library and styles (weeks 2–3) | 20-exercise catalogue, about 60 templates via the editor, all 8 styles, placement solver, eval harness, visual snapshots | Eval targets met (§5); no-overlap tests green |
| M3 | PWA core (weeks 3–4) | PWA shell (manifest, service worker, icons), install overlay, auth with email codes, home, filming guide, resumable upload, checking screens, Check and choose with live preview, logo settings | E2E on iPhone and Pixel emulation, sign-up through Check and choose; installs on real iOS and Android phones |
| M4 | Render flow (week 4) | Render queue wiring, progress, push + email when ready, Save to Photos / Share, Copy caption, expiry, ops worker, failure releases the credit | E2E from Check and choose to a saved Reel; **5 trainers each make a first Reel without help in under 5 min** |
| M5 | Billing (week 5) | Stripe setup script, Embedded Checkout ×3 with Apple Pay / Google Pay, webhooks, ledger, Customer Portal, Buy Reels page | **Gate (§8) green** |
| M6 | Admin and costs (weeks 5–6) | All admin pages, cost capture, P&L cash/earned, alerts, audit log, enforced 2FA, CSV export | Cost per video visible and within 10% of a hand calculation |
| M7 | Production stage 1 (week 6) | Terraform prod, DNS, Resend domain, Stripe live, Apple Pay domain, VAPID keys, monitoring, backups with restore drill, Terms/Privacy/content policy | Smoke test passes in production |
| M8 | Paid beta (weeks 6–7) | 20 coaches, feedback form, unsupported-exercise log, accuracy fixes | Coach-reported wrong overlays under 5% of Reels |
| M9 | Marketing site and launch (weeks 7–8) | Content pipeline, 55 pages, deploy, GSC/Bing submissions | Public launch |

---

## 15. Inputs needed from you

| When | Item |
|---|---|
| Now | Optional: the code from the "video muscle overlay design" chat, as reference · Optional: may beta users opt in to share clips for private accuracy testing? |
| M1 | Anthropic API key (requested through a secure form; never pasted in chat) |
| M3 | Domain (D15) · Resend account/API key |
| M5 | Stripe account; test keys first, live keys after the **selling entity** is settled (VAT, Stripe Tax, price display incl/excl VAT) |
| M7 | DigitalOcean API token for Terraform/doctl · Sentry DSN (optional) · legal review of the drafted Terms/Privacy |
| M8 | 20 beta coaches |
| M9 | Google Search Console access (the Bing key already exists; it goes into the environment, not the repo) |

---

## 16. Risks (in addition to the spec's list)

| Risk | Mitigation |
|---|---|
| Template authoring is the long pole | Build the editor early (M2); anchor templates to landmarks so one template covers many exercises; a coach reviews in batches |
| CC0 exercise footage is scarce, especially machine exercises (none found for the lat pulldown) | Harvest every CC0/PD source (§11); crop landscape clips; reuse templates across exercises shared by the same view; optional opt-in beta clips for private evals; log unsupported uploads |
| Chromium in the worker (memory, startup) | One persistent browser per worker, only a few screenshots per job |
| Haiku vision misreads an exercise | Catalogue-constrained enums, confidence-based Sonnet fallback, a review step, and the eval run on every change |
| Live Stripe blocked on the entity/VAT decision | Build and test everything in test mode; going live is a configuration flip |
| iOS PWA limits: no install prompt, a login separate from Safari, uploads pause in the background, push only once installed | Guided install overlay, email codes, resumable uploads with a wake lock, email alongside push |
| Trainers arrive from Instagram's in-app browser, where nothing installs and logins don't carry over | Detect it and send them to Safari/Chrome before sign-up |
| Free analyses get abused | Per-account rate limits, QC runs before the AI call, email verification required before uploading |

---

## 17. Pipeline test results (30 Nov 2026)
The workflow works end to end on public-domain clips; full write-up in `docs/spike-results.md`. Plan changes it drives:
- **D32 (Proposed):** pose at 15 fps with interpolation, plus a lite-model benchmark. A 60 s clip currently takes about 3.5 min on 4 vCPU and would take 6–7 min on the stage-1 2-vCPU Droplet; the target is 2 min.
- **D33 (Decided):** wrong-angle guard before payment. Warn when the camera angle isn't in the exercise's `views`, and skip overlays on a strongly foreshortened torso.
- **D34 (Proposed):** add `multiple_exercises` to the plan schema. The app asks the trainer to trim the clip.
- **D35 (Decided):** cards go in free space around the whole body and held weights, chosen once per clip. During pauses the header hides when the head or hands are under it. Brackets frame one muscle.
- **D36 (Decided):** darkness fails a clip only when tracking also suffers (dark clothes shouldn't fail a clip). One-arm lifts use the working-arm signal (`top_wrist_y`).
- The worker image needs `libegl1` and `libgles2`. Wikimedia blocks downloads from cloud IPs, so fixtures are harvested elsewhere and logged in `media/LICENSES.csv`.
- **Round 2 (same day):**
  - **D32 Decided:** pose at 15 fps with the full model, ffmpeg decoding, normalising in parallel at the final frame size, and x264 `veryfast`. Total for a 40 s clip on 2 vCPU went from 158 s to 80 s; a 60 s clip takes about 2 min.
  - **D33 and D34 built:** `musclit review` (the pre-payment verdict) and overlays switched off on foreshortened frames.
  - **D37 (Decided):** `packages/content/filming-guide.yaml` is the single source for the dos and don'ts. Every check message links to a rule (`qc.RULES`, tested). The onboarding shows 4 cards (§7.3's "3 cards" becomes 4).

- **Round 3 (guide photos and exact angles):**
  - **D38 (Decided):** media licences are CC0 or public domain preferred. Free licences that allow commercial use (Pexels, Unsplash, Pixabay, Mixkit, Coverr) and CC BY are also allowed; NC, ND and SA are not. Every creator is thanked on a credits / usage page generated from `media/LICENSES.csv`. See `docs/media-sources.md`.
  - **D39 (Decided):** every exercise has an exact filming spec (`catalogue.yaml` `filming`: view, phone height, distance, tip, do/don't photos). It also gets a drawn card (`media/guide/exercises/<id>.png`, built by `scripts/media/build_guide.py`). New Reel asks "What are you filming?" first and shows that card. The review checks the exact view, the working arm nearest the camera for one-arm lifts (`far_arm`), and that the chosen exercise matches (`picked_mismatch`).
  - **D40 (Decided):** the descriptive filming walkthrough above, shown before upload and so before any editing. Every quality-check rule names its `walkthrough_step`, so a warning sends the trainer straight back to the step to redo.
  - **D41 (Rejected: uploads only, see D42):** a live framing check before recording. The PWA opens the camera (getUserMedia) with a body-outline guide and runs MediaPipe pose in the browser, giving live hints ("Step back, your feet are cut off", "Turn side-on", "Phone higher") and a green light when the angle is right. It then records in the app (MediaRecorder) or hands off to the camera app. Preview only: the uploaded video is still processed on the worker. Needs a device test on iOS Safari before committing to it.
  - **D42 (Decided):** uploads only. There's no in-app camera or recording. After the exercise card there are two options: "Choose video" (already filmed: the "Check your video before you upload" list, then the file picker) and "Not filmed yet? See how" (the walkthrough, ending in "Done filming? Choose video").

- **Round 4 (web app build, 30 Nov 2026):**
  - **D43 (Decided):** a hand-written service worker (`apps/web/public/sw.js`) instead of Serwist: app shell and offline page, guide images stale-while-revalidate, static assets cache-first, Web Push. Bump `VERSION` to roll caches. Fewer moving parts with Next 16 and Turbopack.
  - **D44 (Decided):** Next.js 16 with `cacheComponents` off (classic dynamic rendering). Signed-in pages read the session per request anyway; revisit when the marketing pages move in.
  - **D45 (Decided):** the analyse job always produces a plan. With `MUSCLIT_ANTHROPIC_API_KEY` set it makes the Haiku call (Sonnet when confidence < 0.6); without a key, or if the call fails, it builds a **catalogue plan** from the trainer's pick (muscles and cues from the catalogue, angle from body points, pauses from rep detection; `plan_source = catalogue`). A failed AI call never blocks the trainer. The working files (analysis, landmarks, curves, contact sheet, normalised video, plan, review) go to `work/{user}/{job}/` in Spaces for the render job, with the same 7-day lifecycle as uploads.
  - **D46 (Decided):** queue contract: the web app adds `{jobId, userId, inputKey, exerciseId}` to `analyse` (BullMQ job id = our job id, 2 attempts) using an explicit `ioredis` client (BullMQ 6 no longer bundles it). The Python consumer (`musclit-queue`) runs one job at a time per worker and maps the verdict to status: pass → `review`, warn → `qc_warning`, fail → `rejected`; an error on the last attempt → `failed` (never charged).
  - **D47 (Decided):** local development uses Postgres 16, Valkey/Redis and **moto** as the S3 emulator (`infra/compose/dev.yml`; MinIO's community edition is archived). Without `RESEND_API_KEY`, codes go to a dev mailbox read by `/api/dev/mailbox` (404 in production) so the e2e test can sign up.
- **Round 5 (Check and choose and making the Reel, 30 Nov 2026):**
  - **D48 (Decided):** upload comes first. The exercise screen's main action is **Upload video** (the "Check your video before you upload" list sits on the same screen, not on a step of its own; `/app/new/<id>/upload` redirects there). Only before the trainer's **first** upload do we ask them to see how to film it ("Show me how to film it", with "Skip, upload my video" underneath). Opening the walkthrough or skipping sets `user.guide_ack_at`, and we stop asking. Replaces the "walkthrough every time until 3 Reels" rule in §7.3.
  - **D49 (Decided):** Check and choose is built as in §7.3. Pause choices are the rep extremes the overlay can show (not the last half second): Earlier / Later moves a pause to the next free rep, with up to 3 pauses. The analyse job pre-draws one paused preview frame per style with the default choices. Any change (name, muscles, first pause, logo) asks the `preview` queue for a fresh frame of the chosen style, named by a hash that the web app (`lib/choices.ts`) and worker (`choices.py`) compute identically (tested on both sides). The choices are saved on `jobs.choices` with **Make my Reel**; the `render` queue makes the Reel from them, uploads `renders/{user}/{job}.mp4` plus a poster, sets the 7-day expiry and emails the trainer.
  - **D50 (Decided):** until billing (M5) lands, `BILLING_ENABLED` is off and **Make my Reel** is free ("Free while we're testing payments"); `lib/billing.ts reserveReel` is the single hook M5 fills in (reserve, or open payment; a failed render releases it).
  - **D51 (Decided):** logos are stored as `logos/{user}/{timestamp}.png` (a new name per upload, so cached previews never show an old logo); SVGs are rasterised with sharp at upload. On any frame where the logo would cover the red area, the brackets or a card, it steps aside for that frame.
  - **D52 (Decided):** all 8 styles exist as config files (`packages/styles/*`), each with a `blurb` for the picker. Extra OFL fonts via @fontsource: DM Serif Display, Courier Prime, Space Grotesk, Nunito, Montserrat, Barlow Condensed, JetBrains Mono.
  - **D53 (Decided):** the Stripe key is never in the repo. The account is a live UAE (AE) account. In cloud dev sessions the key is an environment network secret that the proxy injects for api.stripe.com; in production it goes in DigitalOcean env vars. M5 development needs a **test-mode** key (the gate in §8 runs in test mode), so swap the stored secret to `sk_test_…` before building billing.
- **Round 6 (design and UX audit, 30 Nov 2026):**
  - **D54 (Decided):** design system: Swedish minimal on a 4-column mobile grid (16 px gutters, 20 px margins, 8 px baseline), warm paper `#f7f6f2` with ink, hairlines and no shadows, and red only for muscles and the key moment. Geist and Geist Mono (SIL OFL), with mono numbered section labels. Micro-animations (rise, fade, press, spring toggles, ticking stage list, shimmer progress) are **always on, by the owner's decision**; they stay short (≤0.5 s) and small (≤10 px), and progress animation counts as essential. Tokens live in `apps/web/src/app/globals.css`, components in `src/components/ui.tsx`.
  - **D55 (Decided):** the install sheet appears only after the first finished Reel (the Done screen fires `musclit:install-moment`). The in-app-browser warning still appears immediately on any page. iOS steps cover iOS 26 (Share behind •••).
  - **D56 (Decided):** UX audit fixes (`docs/ux-audit.md`):
    - **Post to Instagram:** the file is fetched in advance, the caption is copied, then the share sheet opens from the tap.
    - **Uploads:** "Getting your video ready" after the picker closes, any `video/*` accepted, and size plus time left shown.
    - **Check and choose:** a mini preview in the sticky bar.
    - **Captions:** 3–5 hashtags, capped at 5.
    - **Filming guide:** "use the 1× lens".
    - **Accessibility:** muted text at 5.9:1 and 44 px minimum targets.

- **Round 7 (admin panel, test clips, DigitalOcean, 30 Nov 2026):**
  - **D57 (Decided):** the admin panel (`/admin`) is built. Pages: Overview, P&L, cost per video, videos (and one video), customers (and one customer), subscribers, purchases, credits (give or take back Reels), alerts, audit log, and costs & prices. Every table has a CSV export, and every export is audited.
    - **Access:** admin role plus a TOTP authenticator (Better Auth `twoFactor`). Run `node apps/web/scripts/make-admin.mjs EMAIL`; the authenticator is set up on the first visit, and later logins ask for a code. Non-admins get a 404.
    - **Data:** the billing tables (`purchases`, `refunds`, `credit_lots`, `credit_events`, `subscriptions`, `webhook_events`) are written by Stripe webhooks (M5). `job_usage` holds raw usage per video, written by the worker: tokens per model including the fallback, CPU seconds per stage, bytes kept and downloads. Prices live in dated `model_prices` and `infra_rates` tables, seeded by migration 0004, and a new row applies from its date. `fixed_costs` is entered monthly.
    - **Cost per video:** Claude tokens × the dated price, plus CPU-hours × the rate, plus storage for 7 days, plus egress per download, plus the Stripe fee of the Reel that paid for it.
    - **P&L, cash view:** receipts net of VAT and refunds, and fees, when they happen.
    - **P&L, earned view:** revenue when a Reel is used, at its lot's net price per Reel. Fees are spread the same way, and a refund only reduces earned revenue for Reels already used.
    - **Both views:** per-video costs count when the video was made, failed ones included. Fixed costs are spread by day.
    - **Liability:** unused Reels at their net price (deferred revenue).
    - **Alerts:** average cost per video above $0.10 over 24 h; failure rate above 5% in an hour, with at least 5 jobs; a failed webhook; a purchase with no lot after 10 minutes. Each alert is stored once and emailed to the admins (or `ALERT_EMAIL`). The server cron calls `POST /api/cron/alerts` with `CRON_SECRET` every 15 minutes.
    - **Dev data:** `node apps/web/scripts/seed-demo.mjs`, local databases only.
    - The maths is in `lib/admin/core.ts` and unit-tested; the full flow is covered by the e2e test `e2e/admin.spec.ts`.
  - **D58 (Decided):** DigitalOcean resources all go in a **new DO project, "Musclit"**. Existing projects and resources are never modified. The API token is an environment network secret, injected by the proxy for api.digitalocean.com, and is never in the repo.
  - **D59 (Decided):** bright test clips are US-government public-domain footage (`PD-USGov`, DVIDS; no endorsement implied):
    - `kb_swing_side_bright`: the iPhone e2e clip.
    - `curl_front_bright`
    - `pullup_back_bright`: only 2 reps.

- **Round 8 (payments, 30 Nov 2026):**
  - **D60 (Decided):** payments are built (M5). Products are made by `scripts/stripe-setup.mjs` with lookup keys `musclit_reel_single`, `musclit_reel_batch_90` and `musclit_plan_monthly`. Prices are tax-exclusive, Stripe Tax is behind `STRIPE_TAX`, and the script refuses live keys without `--live`.
    - **Buying:** `/app/buy` opens Stripe's **embedded** checkout (`ui_mode: embedded_page`; card, Apple Pay, Google Pay) inside the app, and `/app/buy/done` waits for the Reels to arrive.
    - **Webhooks** (`/api/stripe/webhook`, signature checked) are the only writers of purchases, lots, subscriptions and refunds. Each event is recorded once in `webhook_events`: a duplicate is skipped, a failure is stored, alerted and retried by Stripe.
      - `checkout.session.completed`: paid singles and batches grant Reels; subscription checkouts grant 0.
      - `invoice.paid`: grants 10 per period.
      - Subscription created, updated or deleted: syncs the status. Unused Reels stay after a cancel.
      - `invoice.payment_failed`: marks the plan past due and emails the trainer.
      - `charge.refunded`: removes that purchase's unused Reels, all of them for a full refund or the refunded net share for a partial one, with the VAT share split out.
      - `charge.updated`: backfills the exact fee from the balance transaction.
    - **Spending:** a render claims the job, then spends a Reel: monthly Reels first, then the oldest, with locked rows (tested under concurrency). With none left, the claim is undone and a 402 shows Buy Reels; the choices are kept and the trainer returns to the Reel afterwards. A failed render gives the Reel back exactly once (the worker's `release_reel`); "Try again" spends again.
    - Home shows Reels left; Settings has Plan and Reels, with **Manage plan** opening the Stripe Customer Portal.
    - **Paid-beta gate:** `e2e/billing.spec.ts` sends Stripe-signed test events through the real handler (idempotency, plan, refunds, fees, forged signatures), and `src/lib/billing/ledger.test.ts` runs the real spend and release functions on the database. A real checkout additionally needs a **test-mode** secret key, publishable key and webhook signing secret: the stored key is live, and live keys are for launch only (D53).

- **Round 9 (deployment, 30 Nov 2026):**
  - **D61 (Decided):** staging runs on **App Platform**, not the stage-1 Droplet. That means no server to manage, a free HTTPS address (`*.ondigitalocean.app`) until the domain is bought, and later the marketing site as a static-site component of the same app.
    - **Resources** (DO project "Musclit", BLR1, about $72 a month): web `apps-s-1vcpu-1gb` ($12), worker `apps-s-1vcpu-2gb` ($25), Managed Postgres 16 and Managed Valkey 8 at `db-s-1vcpu-1gb` ($15 each), and Spaces ($5).
    - **Deploy:** `infra/do/deploy.py` is idempotent. It builds both Dockerfiles from the public repo branch and firewalls the databases to the app.
    - **Spaces:** a bucket in **SGP1** (BLR1 refuses new buckets for this account; tested 30 Nov 2026) with a bucket-scoped key (the temporary full-access key is deleted), a 7-day lifecycle on `uploads/`, `renders/` and `work/`, and CORS for the app's origin only.
    - **Secrets** are generated once and kept only in App Platform. Resend, Stripe and Claude keys are added in App Platform's settings and carried over by later runs.
    - **TLS:** Postgres is verified with its project CA (`PG_CA_CERT`). Valkey's server cert doesn't chain to that CA, so web and worker trust the system roots plus `REDIS_CA_CERT`, still verified. Migrations run at web start, under an advisory lock.
    - **Queue resilience:** the web's queue connection fails after 3 tries instead of hanging a request. A finished upload that never reached the queue is queued again by the status poll after 20 s; the BullMQ job id is the Reel id, so it is never queued twice.
    - **Pending:** the alert cron (`POST /api/cron/alerts`) needs a scheduler. App Platform has none for services, so use a scheduled job component or an external cron.



    No bright public-domain lat pulldown from behind, or exact side-on squat or bench, was found. The rebuild commands are in `docs/media-sources.md`. The raws came from the DVIDS page's public player stream (the download button needs a login).


    Next, in order: lazy registration (browse before sign-up), resumable uploads, push after Make my Reel, Reels safe-zone re-check, and a note on monthly pricing.



- **Round 10 (marketing site, 30 Nov 2026):**
  - **D62 (Decided):** the marketing site lives **inside `apps/web`** as the `(site)` route group, prerendered static pages on the same origin as the app. This replaces §12's separate Astro app: one design system, one deploy, and "Start" flows straight into sign-up with attribution intact.
    - **Conversion pages:** home (long form: hero with a real Reel, the problem, 4 steps, before/after, styles, what's included, exercises, personas, pricing, promises, FAQ), `/pricing` (plans plus a savings calculator: your time or an editor's fee against Musclit's cheapest option), `/how-it-works` (built from `filming-guide.yaml`), `/styles`, `/faq`, and `/for/{personal-trainers,gym-owners,fitness-creators}`. A phone-only sticky "Start" bar shows after the hero.
    - **Search pages** come from researched YAML in `packages/content/site/`: 12 exercises (`exercises-1/2.yaml`; the muscles and roles come from the catalogue), 8 muscle hubs, 5 guides and 6 comparisons, plus `research.yaml` for the calculator. Every claim has a source shown on the page. Subagents with web research wrote them, because no Claude API key was available for the §12 batch pipeline. Refresh: edit the YAML and bump `CONTENT_UPDATED` in `lib/site/seo.ts`.
    - **Free tool:** `/tools/body-map` (tap muscles or start from a lift, save a post or story PNG, with a small "Made with musclit.com" line).
    - **Legal:** `/terms`, `/privacy` and `/credits` (generated from `media/LICENSES.csv`, public files only). The selling entity, address and governing law are still to be added (open question).
    - **SEO:** canonical, Open Graph and JSON-LD (Organization, WebSite, SoftwareApplication with offers, FAQPage, Article, BreadcrumbList), `sitemap.xml` and `/llms.txt`. `robots.txt` blocks everything unless `SITE_INDEXABLE=true` (set it once the real domain is live, then redeploy). `NEXT_PUBLIC_APP_URL` is a build argument, because static pages bake in their URLs.
    - **Attribution (first-party, no third-party trackers):** the `ml_src` cookie holds the first page, the referring host and utm_*, and the sign-up form adds `ml_cta` (which button). A Better Auth `user.create.after` hook saves them to `signup_sources`. `/api/t` counts page views per path per day with no identifiers (`page_views`). `/admin/funnel` shows views → sign-ups → verified → upload → Reel → paid by landing page, source, button and campaign, with a CSV export.
    - **Copy rules:** no testimonials, user counts or ratings until real ones exist. Pauses are "at the key point of each rep", since some lifts pause at the top (deadlift lockout). "About two minutes" means making the Reel; the upload and check come first.
    - **Open, from the research:** the content agents flagged catalogue roles that studies don't fully back: deadlift (lower back and quads are more active than glutes and hamstrings), lunge (quads over glutes; hamstrings are closer to an assist, and the cue "Control the way down" belongs to the quads), push-up and bench (triceps about equal to chest), plus muscles with no catalogue id (rhomboids, adductors, side delts, brachialis). Review before launch; the pages show the catalogue's roles.
    - **Sample Reels:** `scripts/media/site_samples.py CLIP EXERCISE [--hero]` renders through the real pipeline (catalogue plan) into `public/samples/` (hero video, before/after pair, `ex/EXERCISE.mp4`). Only one bright, allowed-licence clip passed the check (Mixkit 42898, a side-on lunge); the other lifts fall back to the style stills, labelled as examples. Blocked or empty sources are listed in `docs/media-sources.md`.
  - **D63 (Decided):** split-stance lifts carry `lead_leg: true` in the catalogue (the lunge for now). In side view, leg overlays (quads, hamstrings, glutes, calves) follow the **front** leg frame by frame (`templates.lead_sides`, with hysteresis so feet-together frames don't flicker), instead of the leg nearer the camera. The bug: on a lunge filmed with the rear leg nearest the camera, the quads lit up on the kneeling leg. Tested in `test_pipeline.py`.
  - **D64 (Decided):** the domain **musclit.com** is registered at 101domain (bought 1 Dec 2026). Its DNS is hosted by **DigitalOcean**: the zone is in the Musclit project, and the nameservers are ns1–3.digitalocean.com, set through the 101domain API. The key is a proxy-injected secret for api.101domain.com. `deploy.py --domain musclit.com` (the default) puts it on the app as PRIMARY with www as an ALIAS. App Platform makes the records and the certificate, `${APP_URL}` becomes https://musclit.com, and Spaces CORS is set on every deploy for the domain, www and the ondigitalocean.app address. www redirects to the bare domain (`next.config.ts`). Every other record (Resend, mail, search-console checks) goes in the DigitalOcean zone. The current app becomes production; following the stage-1 plan, there's no always-on staging, so spin one up before big releases.
  - **D65 (Decided):** email goes through **Resend** from `Musclit <hello@musclit.com>`. The domain musclit.com is verified in Resend (region eu-west-1) with DKIM, SPF and a return-path record in the DigitalOcean zone, plus `_dmarc` set to `p=none` (monitor first; tighten to quarantine once the reports look clean). The app holds a **send-only** key limited to musclit.com (an encrypted App Platform secret, kept by `deploy.py`). The full-access Resend key is only a proxy-injected secret for api.resend.com, used for setup. The same Resend account also holds an unrelated domain (ecosine.ae): never touch it. Smoke tests sign up with Resend's test inbox `delivered+LABEL@resend.dev` and read the code back through the Resend API, so production email is tested without bouncing.
  - **D66 (Decided, 1 Dec 2026):** straight to **live** Stripe, with no test-mode round (the owner's call). The live account belongs to **The Essential FZC LLC** (UAE), now named as the operator in the Terms and **shared with another business** (trainsyou.com has its own webhook there). Rules:
    - Every Musclit object is tagged `app: musclit` (session, subscription, payment intent, products, prices, portal config), and products are named "Musclit Reel" and "Musclit monthly plan".
    - The webhook ignores events that are neither tagged nor tied to a Musclit user, so they never fail, retry or alert. Their webhook also receives our events, which they must ignore themselves.
    - Card statements carry the `MUSCLIT` suffix (payment mode).
    - Portal sessions use Musclit's own configuration (`STRIPE_PORTAL_CONFIGURATION`), never the account default.
    - Created live: prices `musclit_reel_single`, `musclit_reel_batch_90` and `musclit_plan_monthly`; portal `bpc_1UhjHe…`; webhook `we_1UhjIN…` at https://musclit.com/api/stripe/webhook, **pinned to API version 2026-11-18.endive** to match the SDK; Apple Pay and Google Pay domain musclit.com active.
    - The signing secret went straight into App Platform and was never shown. The app needs its own `STRIPE_SECRET_KEY`, ideally a restricted live key, because the proxy-held key can't be read. Then `BILLING_ENABLED=true`.
    - No VAT registrations yet, so `STRIPE_TAX` stays off; prices are tax-exclusive and ready for when VAT registration happens.
    - `/refunds` is a draft policy pending owner approval: a faulty Reel is remade or refunded within 7 days, unused Reels are refundable within 14 days, and part months on the plan aren't refunded.
  - **D67 (Decided):** the account **settles in AED**, so a balance transaction's fee is in AED fils. `feeInChargeCurrency` scales it to the charge's US cents (fee × charge amount ÷ settled amount); migration 0007 corrected the first live sale (134 → 36). The first live sale was verified end to end on 1 Dec 2026: a $2 card payment, the statement reading "THE ESSENTIAL* MUSCLIT", the receipt sent to the buyer, every event delivered, and a refund through the API (`re_3Uhjx…`) handled by our webhook. trainsyou.com's endpoint fails on our refund events, which is theirs to fix. Refund requests go to `REFUND_EMAIL` (App Platform, read per request on `/refunds`), currently the owner's Gmail; other contact still points at hello@musclit.com, which can't receive mail yet. Admins are bootstrapped through `ADMIN_EMAILS`.
  - **D68 (Decided, owner feedback):** during playback the red overlay follows the rep instead of staying on. `reps.activation` gives each frame a strength from 0 to 1 from the rep signal, normalised rep by rep: full at the key point (the pause extreme, where the muscle works hardest), off at the opposite end, with a smoothstep fade so the red appears on the way in and goes on the way out. Brackets show only above 0.5. Pauses stay at full strength, and with no reps found it stays on as before. Later refinement: a per-muscle peak phase in the catalogue (for example, hamstrings early in a deadlift). The site samples were re-rendered.
  - **D69 (Decided, owner request):** per-muscle timing. `packages/catalogue/peaks.yaml` (researched; sources inline) gives each muscle of each exercise a `peak` in the rep: 1 = the key point (pause extreme), 0 = the opposite end, 0.5 = mid-range; default 1. During playback each muscle's red is `strength(rep_level, peak)`: full within 0.1, off from 0.5 away. Primary and secondary muscles play (secondaries at 75%), and brackets follow the muscle working hardest at that frame. Examples: deadlift glutes and erectors peak off the floor and upper traps near lockout; swing hamstrings and glutes at the hip snap; bench triceps near the top. Pauses show their muscle at full regardless. Card placement tries Instagram's safe band (with a new top slot), then a relaxed band (150/360 px) before ever covering the red area, which is the hard rule.
  - **D71 (Decided, owner):** 16 styles live. 8 new ones designed as drafts and reviewed on contact sheets, then revised to the owner's direction ("a little transparent… minimal thin arkiv style like Hairline"): cards 74–84% opaque (no blur or tint on footage), light weights, 1px rules, numbered mono labels. The set: Arkiv, Hairline, Luxe (classy), Blush Studio, Sage Pilates, Coral Line (women-focused), Blueprint, Field Notes. The original 8 stay solid. New OFL fonts: Cormorant Garamond, Jost, Fraunces, Marcellus, Caveat; the Credits page lists all 15 fonts with their authors. Sample images for all 16 were re-rendered on the same Unsplash photo with the current renderer. Copy reads the style count from the folder (`styles().length`). Also: the header shows only in pauses plus a 2.5 s intro when it's clear of the head and hands, so playback leaves the person clear; bracket colours are converted from RGB to BGR.
  - **D72 (Proposed, awaiting owner approval):** Branded emails. One table-based layout with inline styles in `packages/content/email/{layout,parts}.html`, shared by the web app (`lib/email-template.ts`, copy in `lib/emails.ts`) and the worker (`email_template.py`). It uses the site look: paper background, white card, the Musclit wordmark with a red dot, a mono eyebrow, Geist with system fallbacks, dark mode, and a hidden preheader. Every email sends HTML plus a text version, and replies go to REPLY_TO_EMAIL or REFUND_EMAIL. All 15 emails: sign-up, sign-in, reset and new-email codes; welcome (Better Auth `afterEmailVerification`, sign-up only); password changed (`onPasswordReset`); Reel ready (the Reel's own poster linked through a 7-day signed URL, plus its style, reps and deletion date); Reel couldn't be made (worker, last failed attempt, says the Reel is back); Reels bought, plan started (`subscription_create`), monthly Reels (`subscription_cycle`), payment failed, plan ended and refund, all from the Stripe webhook with the Reels left; and admin alerts. Webhook emails wait in an outbox until the event is recorded, so a Stripe retry never sends one twice and a failed send never fails the event. Stripe's own receipts come from the shared Stripe account and are left as they are. `{{key}}` is escaped; only `*_html` keys are inserted as they are. Previews: run `EMAIL_PREVIEW_DIR=dir` with the email tests.
  - **D73 (Decided):** Barbell Row and Romanian Deadlift added (14 exercises; 6 short of the 20-exercise launch target). Both are side-on only: filmed from the front the bent torso is foreshortened, so those clips fail with "film it from the side" and are never charged. Overlay timing for both is in peaks.yaml with sources. Two fixes found on the owner's test clips: (1) the framing check no longer needs both ankles clearly seen. Side-on, the far ankle hides behind the near leg and a plate can cover the near one, so it now needs both feet inside the frame and a foot clearly seen for at least half the video. (2) No pause in the first half second, so a clip that starts mid-rep doesn't open on a freeze.
  - **D74 (Decided, owner: "all the exercises should be able to be done properly. That's what the AI is for"):** Any exercise works. The catalogue is now a set of tuned presets, with researched timing and a filming card. For anything else the AI returns exercise_id "other" plus an `exercise` description: group, the body-point curve that marks reps, which end of it to pause on, the best camera angle, one-arm and split-stance flags, and when each muscle peaks. `plan.exercise_of` turns that into the same shape as a catalogue entry, so review and render need no special case. Only a clip where the AI can't tell the exercise ("unknown") fails as unsupported_exercise. Safety net: if the AI's rep curve barely moves (under 35% of the most-moving body point's travel) or shows no reps, the most-moving curve is used. Muscles still come from the 14 we have shapes for; the wrong-angle guard still applies (e.g. front-on bent-over rows show the chest side, not the back, so they ask for a side view). The web app needs no change: it reads the plan's name and muscles.
  - **D75 (Decided direction, owner: "We can't restrict users to a specific angle"):** Any camera angle. Plan: (0) a clip never fails for angle alone, only when the person can't be tracked; three-quarter shots blend the front and side shapes; filming cards say "best angle, other angles work too". (2) A 3D muscle model: each muscle defined once on a simple capsule body placed on MediaPipe's 3D body points, projected onto the video, camera-facing parts drawn. Our own model, because SMPL's licence bars commercial use. (3) New muscles are added on that model. **Hidden muscles are named, not drawn (owner choice):** a working muscle the camera can't see is listed on the card and in the caption ("Lats: working, hidden from this angle"); there's no body-map inset and nothing is drawn through the body. Open: when to build the 3D model, and whether trainers' uploads may be used internally for testing.
  - **D76 (Decided, owner: "Order by search volume"):** New exercise presets follow Bing search volume (`docs/exercise-volumes.md`). Phase 1 adds the high-volume exercises that need only today's 14 muscles: Bulgarian split squat, goblet squat, dumbbell shoulder press, hammer curl, leg press, hack squat, dips, calf raise, incline bench, seated cable row, back extension, face pull, Arnold press, leg extension, reverse fly, glute bridge, dumbbell row, chest press, crunch, hanging leg raise, skull crusher, hip thrust, chest fly, overhead triceps extension, triceps pushdown, step-up and leg curl (14 → 41). Plank (8k) and side plank need a hold mode, which has no reps. Lateral raise, hip abduction, Russian twist and upright row wait for new muscles (side delts, glute medius, obliques). Burpee, mountain climber and farmer's walk are skipped. Split squat and chin-up become aliases. The marketing site's exercise pages follow the same order.
  - **D77 (Prototype, owner: "Don't do round tubes. It needs to look good... create a complete body in three.js and layer it on"; "show me the output before you put it in the platform"):** The any-angle model is a complete 3D body, MakeHuman base mesh (CC0), posed to the trainer each frame and rendered with three.js. Muscles are soft red regions on its surface with light shading for depth, and the body hides what's behind it. It also gives a 3D replay: the same moment from any angle. Code: `prototypes/body3d/` (not in the platform). Waiting on the owner's review of the sample video.
  - **D78 (Prototype look, owner: "Make the prototype look futuristic", "yes to [a female body] but don't make it too obvious"):** The 3D look is futuristic but restrained. Muscles glow red (bloom), with a faint hex texture and a slow scan line. The body is a hologram of thin contour rings with soft fresnel edges. The replay adds a grid floor and a small HUD ("Working now" with plain muscle names and a percentage). Muscle shapes follow real anatomy: biceps and triceps heads, three quad heads, the pec fan, abs with tendinous dips, lats, traps, glutes and hamstrings wrapping around the side. A female body uses the same rig with a softer build. It is picked automatically: the AI plan will return a hidden `body` field, there is no setting, and nothing on screen says which body is used. Overlays are hidden wherever something is in front of the person (MediaPipe person mask). Footage is still never altered. Known gaps: open hands; a plate held against the body counts as the person; front-on legs wobble in the replay. Still prototype-only until the owner signs off; whether the 3D replay becomes a Reel option is open.
  - **D79 (3D turn-around in the Reel, owner: "Yes the circling 3d view can be added", "follow the best posture for both sides"):** An optional "3D spin" switch on Check and choose, shown when it can be offered and off until the trainer turns it on (owner: "keep the 3d optional. They can choose to"). Its hint says it takes about a minute longer, and the making screen says "about 3 minutes with the 3D spin" (owner: "ask people to wait a bit longer"). At the first chosen pause where the whole body is in shot (head, shoulders, hips and one ankle tracked; every key point in frame), after the usual pause the card fades, a scan line sweeps up the trainer and leaves the hologram body behind it (the red overlay handing over to the 3D muscles), a backdrop fades in while the camera is already easing into one 360° turn (slight pull-back and lift), the backdrop fades as it lands back on the real camera, and the hologram dissolves top-down into playback: 168 frames, 5.6 s. Phases overlap so the move never stops and starts (owner: "make the movements better"). The first and last frames match the real camera exactly, so there is no cut. Hologram lines are pale on the footage and take the style's colour on the backdrop.
    - **Fit:** MediaPipe heavy model on ±36 frames around the pause, then the pose_fit port (fixed bone lengths, focal search, floor plane, planted feet). Rejected (no spin, render carries on) if the median reprojection error is over 3% of the frame.
    - **Standing right (owner: "not really standing right like they should"):** depth is the weak part of one camera, so the fit only bends a limb towards or away from the camera as far as the clip forces it. Distance and limb lengths are calibrated from what the clip shows (a limb never looks longer than it is: the distance is set so the most side-on limb group is at full length, and each length is capped at its best views allowing 10° off side-on; MediaPipe's shins were often 20% long, which bent the knees). Hips and shoulders sit at their real width on their rays, the torso at its calibrated length. Still feet stay where the leg chain puts them (snapping them to a guessed floor bent the knees when the phone was tilted). Gravity comes from the centre of mass over the feet when both feet are still and the body is upright, so a phone tilted down no longer reads as a lean. Knees bend towards the toes, choosing only between the real solutions. The neck stays in line with the spine (MediaPipe's flat face pushed the head forward) and the nose sits in front of the ears at its own distance. Hands are baked into a relaxed grip at build time (open, spread fingers looked wrong holding a bar).
    - **One posture for both sides (owner: "follow the best posture for both sides"):** for two-sided exercises the better-tracked arm and leg (or the average when both are tracked about equally) is mirrored across an upright midline plane onto the other side, keeping limb lengths, and shoulders and hips are squared to one level axis. Skipped for one-arm (arms) and split-stance (legs) exercises.
    - **Look:** colours come from the style (line colour from brackets or a darkened pad colour, backdrop from the pad colour, muscle red from the overlay colour). Muscle levels: primary 1.0, secondary 0.6, assist 0.3. The style's header card shows only where it misses the body. Body (male or female) comes from the plan's hidden `body` field.
    - **Rendering:** three.js in headless Chromium (software WebGL) via `cards/spin.cjs`, in a thread beside the main render. Body assets are built from MakeHuman (CC0) in the worker image (`services/worker/body3d`), never committed. The page count follows the CPUs the container may really use (`cores()`: affinity capped by the cgroup quota), so a 1 vCPU worker runs one page, not four.
    - **Marketing site:** a "3D spin" block on the home page (sample `public/samples/spin.mp4` from `scripts/media/site_samples.py CLIP squat --style dark_minimal --spin --body female`, Mixkit 44414), a FAQ entry, a line in the how-it-works Choose step and in `/llms.txt`. The copy keeps the facts: optional, same price, whole body in shot, about a minute longer. The "Which exercises work?" answer now says any exercise works (14 tuned, "Something else" for the rest, D74).
    - **Cost (measured 2026-12-05, one core):** a Reel render takes 28 s without the spin and 94 s with it (+66 s), peaking at about 1.1 GB with the spin (0.55 GB without). The worker stays on App Platform `apps-s-1vcpu-2gb` ($25 a month, about $0.035 per CPU-hour), so the spin adds about $0.0006 of compute per Reel and no new monthly cost; trainers wait about a minute longer instead (owner's choice over a 2 vCPU worker). On a worker under 3 GB a 3D render and an analysis take turns (`HEAVY` lock in `queue_worker.py`) so they can't run out of memory together. One worker still fits several thousand 3D Reels a month at half load; upgrade (`apps-s-2vcpu-4gb`, $50) when renders queue for over 5 minutes.
  - **D70 (Decided, "insta-ready"):** checked against Instagram's specs. Output is 1080×1920 H.264 High, yuv420p, 30 fps, AAC 48 kHz stereo, fast-start, at most 5 hashtags. Changes:
    - **HDR to SDR:** iPhone HLG/PQ is tone-mapped to BT.709 in normalise (zscale + hable; present in the worker's Debian ffmpeg 5.1). Before this, iPhone HDR clips came out grey. It's a format conversion, not a look change.
    - **BT.709 tags** on the normalised clip and the Reel, so colours aren't guessed.
    - **CRF 18**, high profile (about 40% more bitrate), so the Reel survives Instagram's re-encode.
    - **Instagram safe zones**, from Meta's spec and the same numbers our guide gives: top 14%, bottom 35%, 6% each side (270/672/65 px) for header, cards, end card and logo. `fit_safe` scales oversized cards down, and the end card is centred in the safe band.

