# Musclit: Build Plan

Draft v1 · 30 Nov 2026. **What** we build is in `CLAUDE.md`, a condensed version of the scope PDF. This file covers **how** we build it, in what order, and what is still waiting on a decision.
Status key: **Decided** = settled · **Proposed** = default we'll use unless you say otherwise · **Blocked** = needs input from you.

---

## 0. Decision log

| # | Decision | Why | Status |
|---|---|---|---|
| D1 | Monorepo: pnpm workspaces and Turborepo for TypeScript, uv for Python | One repo, cached builds, shared contracts | Proposed |
| D2 | Web: Next.js (App Router, standalone output), strict TypeScript, Tailwind, shadcn/ui | Matches the spec; standalone output runs in Docker or on App Platform | Decided |
| D3 | Postgres with Drizzle ORM and drizzle-kit migrations; the schema lives in `packages/db` | Typed SQL with plain migrations the Python worker can also read | Proposed |
| D4 | Auth: **Better Auth** on our own Postgres (email/password, verification, reset, rate limiting, TOTP 2FA, admin role) | The spec offered Supabase Auth or Auth.js. Auth.js credentials login has no built-in verification or reset and only supports JWT sessions. Supabase adds a second vendor and database. Better Auth covers every requirement out of the box | **Proposed: please confirm** |
| D5 | BullMQ on Valkey. TypeScript adds jobs with `bullmq` (npm) and the Python worker consumes them with `bullmq` (PyPI). Queues: `analyse`, `render`, `ops` | One queue system across both languages | Decided |
| D6 | Cross-language contracts: Zod schemas in `packages/contracts`, exported to JSON Schema, then to Pydantic models (datamodel-code-generator). CI fails if they drift | Job payloads, the AI plan and style configs are defined once | Proposed |
| D7 | The worker writes only job status, progress, artefact keys and costs to Postgres. **All credit, money and email logic lives in TypeScript** (the ops worker). The worker emits `job.finished` / `job.failed` events onto the `ops` queue | Money logic stays in one place | Proposed |
| D8 | **Two-phase pipeline.** `analyse` runs before payment: probe, quality check, pose, AI plan, reps, preview assets. `render` runs after payment and reuses the analysis output | Payment happens after review, so analysis must finish first | Decided |
| D9 | Cards and text are **HTML/CSS (Mustache) templates shared by the web preview and the worker**. The worker rasterises each distinct card to a transparent PNG once, using headless Chromium (Playwright), then composites it | Preview and output come from the same source, so they always match | Proposed |
| D10 | Muscle overlays are drawn per frame in Python (NumPy/OpenCV) from templates anchored to pose landmarks | They have to follow the body every frame | Proposed |
| D11 | Live preview is composed in the browser from the frame JPEG, one overlay PNG per muscle, the card HTML and the logo | Toggles update instantly with no worker round trip | Proposed |
| D12 | AI: Anthropic Python SDK. `claude-haiku-5-5` (effort `low`, structured output through `output_config.format`); fallback `claude-sonnet-5-5`. Muscle and exercise enums are constrained to our catalogue | Matches the spec; the output always maps to a template | Decided |
| D13 | The same single AI call also returns a fitness-content check (abuse filter) and the caption and hashtags | Keeps it to one call per video | Proposed |
| D14 | Progress updates: the browser polls the job row every 2 s. No websockets | Simple, and works on every hosting stage | Proposed |
| D15 | `musclit.com` = marketing site (Astro, static) · `app.musclit.com` = web app · `staging.app.musclit.com` | Keeps the static site separate from the app | **Blocked: domain** |
| D16 | Infrastructure as code: Terraform (DigitalOcean provider) for VPC, Droplets, PG, Valkey, Spaces, firewall, DNS and monitoring. App Platform from an app spec via `doctl`. Terraform state in a private Spaces bucket | Repeatable, reviewable infrastructure | Proposed |
| D17 | Stage-1 deploys are **pull-based**: GitHub Actions pushes images to DOCR; a systemd timer on the Droplet pulls the `prod` tag, runs migrations, runs `compose up -d`, health-checks, and rolls back on failure. No inbound SSH | Meets the spec's security rules on a single box | Proposed |
| D18 | **Media: CC0 only** (§11) | Your rule | Decided |
| D19 | Fonts: SIL OFL only (embedded in videos and the web) | Free commercial embedding | Proposed |
| D20 | Email: Resend, with React Email templates (TypeScript) | Spec | Decided |
| D21 | Error tracking: Sentry free tier for web and worker | Faster debugging of failed renders | Proposed: optional |
| D22 | Output: 1080×1920 H.264 High, yuv420p, 30 fps CFR, ~10 Mbps, AAC 128k 48 kHz, faststart. Input that isn't 9:16 is scaled to fit and **padded with the style's background colour** (never cropped or blurred). HDR (HLG/PQ) is tone-mapped to BT.709 | Instagram-safe. "Footage never altered" rules out cropping and blur | Proposed |
| D23 | Consumer web app first; the B2B API comes later | Follows the spec's MVP table | **Proposed: please confirm** |

---

## 1. Repo layout

```
apps/
  web/            Next.js: user app, /admin, API routes, Stripe webhook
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
- **Quality bar:** at least 3 fixture clips per exercise (different bodies and gyms), and a coach signs off every template. AI-plan eval on 60+ labelled clips, with targets:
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

## 7. Web app
**Pages:** `/login` `/signup` `/verify-email` `/forgot` `/reset` · `/app` (credit balance, recent Reels, New Reel) · `/app/new` (filming guide gate, then uploader) · `/app/jobs/[id]`, which changes with the job's state:
- progress while analysing
- a QC fail reason, or a warning to confirm
- the **review editor**: rename the exercise, toggle muscles, nudge pauses on a scrubber, pick a style with a live preview, logo and audio toggles
- pay, or spend a credit
- render progress
- when done: player, download, copy caption, and a note on when it expires

Also `/app/billing` (balance by lot, buy single/batch/plan, Customer Portal, history) · `/app/settings` (profile, password, logo upload and corner, delete account) · `/app/how-to-film` · `/terms` `/privacy` `/content-policy`.

**API (route handlers):** `/api/auth/*`, `POST /api/uploads`, `POST /api/jobs/:id/uploaded`, `GET /api/jobs[/:id]`, `PATCH /api/jobs/:id/plan`, `POST /api/jobs/:id/continue`, `POST /api/jobs/:id/render`, `GET /api/jobs/:id/download`, `POST /api/billing/checkout`, `POST /api/billing/portal`, `POST /api/stripe/webhook`, `POST /api/logo`, `/api/admin/*`, `GET /api/health`.
- `POST /api/uploads` returns a presigned **POST** with `content-length-range` up to 200 MB.
- `POST /api/jobs/:id/uploaded` does a HEAD check, then enqueues `analyse`.
- `POST /api/jobs/:id/render` spends a credit, or returns a Checkout URL if the user has none.
- `GET /api/jobs/:id/download` returns a short-lived signed URL.
- `POST /api/logo`: PNG or SVG; SVGs are rasterised to PNG on upload.

**Upload checks:** the browser pre-checks type, size and duration from the `<video>` metadata. The server checks again with ffprobe.

**Rate limits (Valkey):**
- Analyses: 5 a day for accounts that have never bought anything, 30 a day after a purchase, and 2 at a time.
- Upload URLs: 10 an hour.
- Login and reset limits come from Better Auth.

**Account deletion:** removes the logo and files, anonymises jobs, and keeps purchase records for accounting.

---

## 8. Billing (Stripe)
- **Setup** (`scripts/stripe/setup.ts`, idempotent by lookup keys): product "Reel render" with prices `single_2usd` and `batch_90_135usd`; product "Monthly plan" with price `monthly_10_1999usd`. Customer Portal allows cancel at period end, card updates and invoices.
- **Checkout:** `payment` mode for single and batch, `subscription` mode for the plan, with `client_reference_id` = user id, `metadata.job_id` for singles, and `automatic_tax` once the selling entity is registered.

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
- **Sources:** Openverse (filter by `cc0` / `pdm`) and Wikimedia Commons (CC0 / PD). Anything else only after checking the licence of the specific file.
- **Media we create** (body-map art, renders, our own shoots) is dedicated CC0 by us, so the rule holds everywhere.
- **Manifest:** `media/LICENSES.csv` records path, source URL, licence (`CC0-1.0` | `PDM-1.0`), author if known, retrieval date, sha256 and notes. **CI fails** if any file under `media/`, `apps/site/public/media/` or the worker's fixtures is missing from it, or has any other licence.
- **Caveat:** CC0 waives copyright only, not likeness or trademark rights. For marketing, prefer images without identifiable faces or brand logos. Edited "don't" examples for the guide are fine (CC0 allows edits).
- **Gap:** CC0 *vertical gym clips* of specific exercises are scarce, and templates plus evals need roughly 60–100 clips. We'll take every CC0 clip available and **film the rest ourselves, dedicated CC0**. This needs your OK (§15).
- **User uploads** are not covered by this rule. They stay the user's content, and the Terms grant us processing rights only.

---

## 12. Marketing site (launch content)
- `apps/site`: Astro static site, deployed to DO App Platform as a static site from GitHub via an app spec (`doctl apps create --spec`).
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
| E2E | Playwright, one spec per flow | sign-up and verify · upload, analyse, review · pay (Stripe test), render, download · billing (batch, subscribe, portal) · admin 2FA |
| Gate | Stripe test mode + Test Clocks | §8 checklist; **the paid beta doesn't open until it's green** |

Each change runs targeted checks only (the touched packages plus that flow's e2e spec). A full run happens at each milestone.

---

## 14. Milestones

No prototype is in the repo, so this assumes building the worker from scratch: about 8 weeks, against the spec's 7 with a prototype. If the prototype exists, M1 shrinks to porting it.

| # | Milestone | Deliverables | Exit criteria |
|---|---|---|---|
| M0 | Foundations (days 1–3) | Monorepo, CI, contracts pipeline, dev compose, Terraform skeleton, CC0 manifest check, first fixtures sourced | CI green; `pnpm dev` and the worker run locally |
| M1 | Pipeline CLI (weeks 1–2) | `musclit render clip.mp4 --style archive` end to end: probe, QC, pose, AI plan, reps, 3 exercises' templates, card renderer, compositor, audio | Lat-pulldown fixture produces a Reel that meets every style rule; ≤120 s on 2 vCPU |
| M2 | Library and styles (weeks 2–3) | 20-exercise catalogue, about 60 templates via the editor, all 8 styles, placement solver, eval harness, visual snapshots | Eval targets met (§5); no-overlap tests green |
| M3 | Web app core (weeks 3–4) | Auth (verification, reset, rate limits), dashboard, guide gate, upload, analyse with progress, QC screens, review editor with live preview, logo settings | E2E: sign-up through to the review screen |
| M4 | Render flow (week 4) | Render queue wiring, progress, done email, download, caption, expiry, ops worker, failure releases the credit | E2E: review, render, download (free admin credit) |
| M5 | Billing (week 5) | Stripe setup script, Checkout ×3, webhooks, ledger, Customer Portal, billing page | **Gate (§8) green** |
| M6 | Admin and costs (weeks 5–6) | All admin pages, cost capture, P&L cash/earned, alerts, audit log, enforced 2FA, CSV export | Cost per video visible and within 10% of a hand calculation |
| M7 | Production stage 1 (week 6) | Terraform prod, DNS, Resend domain, Stripe live, monitoring, backups with restore drill, Terms/Privacy/content policy | Smoke test passes in production |
| M8 | Paid beta (weeks 6–7) | 20 coaches, feedback form, unsupported-exercise log, accuracy fixes | Coach-reported wrong overlays under 5% of Reels |
| M9 | Marketing site and launch (weeks 7–8) | Content pipeline, 55 pages, deploy, GSC/Bing submissions | Public launch |

---

## 15. Inputs needed from you

| When | Item |
|---|---|
| Now | Does the prototype exist? If so, share the code · confirm **D4 Better Auth** and **D23 consumer-first** · OK to **self-film CC0 fixture clips** where no CC0 footage exists |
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
| CC0 exercise footage is scarce | Self-shoot, dedicated CC0 (§11); log beta uploads (with consent) to see what users actually film |
| Chromium in the worker (memory, startup) | One persistent browser per worker, only a few screenshots per job |
| Haiku vision misreads an exercise | Catalogue-constrained enums, confidence-based Sonnet fallback, a review step, and the eval run on every change |
| Live Stripe blocked on the entity/VAT decision | Build and test everything in test mode; going live is a configuration flip |
| Free analyses get abused | Per-account rate limits, QC runs before the AI call, email verification required before uploading |
