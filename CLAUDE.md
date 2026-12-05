# Musclit: project guide

Source of truth: "Muscle-Map Reels — SaaS Scope" PDF (Kamran Sarkar, 30 Nov 2026). This file is the condensed version. **Never commit the PDF: it contains a live API key.**
Build plan, decision log (D1–D61) and milestones: `docs/PLAN.md`. Update it rather than revisiting decisions.

## Standing rules
- **Look: Swedish minimal on a grid, micro-animations always on** (D54; tokens in `apps/web/src/app/globals.css`, parts in `src/components/ui.tsx`). UX audit and next steps: `docs/ux-audit.md`.
- **UX: built for trainers, not tech people.** Consumer only. A mobile-first installable PWA with an install overlay for iOS and Android. Plain words ("Reels left", not credits), one main action per screen, good defaults (`docs/PLAN.md` §7).
- **Media licences (updated):** CC0 / Public Domain Mark preferred. Also allowed: free licences that permit commercial use (Pexels, Unsplash, Pixabay, Mixkit, Coverr licences) and CC BY. Not allowed: NC, ND or SA licences. Every source is credited on the in-app credits/usage page (linked from the Terms), generated from `media/LICENSES.csv` (file, title, creator, source URL, licence). Every file must be in that manifest. Prefer images where no person is identifiable, or where the licence or creator allows people to be shown. We don't film our own test clips.
- Fonts: SIL OFL only. No secrets in the repo, ever.

## Product
A web app that turns a raw gym clip into a 1080×1920 Instagram Reel with tracked red muscle overlays, freeze-frame pauses at rep bottoms, cards and labels, and a suggested caption with hashtags. Target: about 2 min and under $0.05 of compute per video.
- Users: personal trainers (also gym owners and fitness creators), mostly on their phones and not technical. **Consumer only: no B2B API, team seats or white-label.**
- Why they pay: doing this by hand takes 30–60 min per clip.
- Name: Musclit (backups RepLens, FormLit; avoid "Flex"). Domain and UAE trademark still to check.

## User flow (pay after review, before render)
1. Sign up with email and password, then verify by email. No social logins.
2. **Uploads only** (trainers film with their phone's camera app; the app never records). Pick the exercise, then see its exact-angle card and the filming walkthrough (`docs/filming-walkthrough.md`). Upload MP4/MOV, ≤60 s, ≤200 MB. A free automatic quality check covers framing, light, shake, number of people and pose confidence. A failed clip gets a clear reason and is never charged. A borderline clip gets a warning and the user decides.
3. Review the AI plan: rename the exercise, toggle muscles, nudge pause points, pick a style (with a live preview frame), turn the logo on or off.
4. Pay $2, or spend a credit.
5. Render with a staged progress bar; an email is sent when it's done.
6. Preview, download the MP4, copy the caption and hashtags.

## MVP vs later
| Area | MVP | Later |
|---|---|---|
| Input | 1 exercise per clip, ≤60 s, 1 person | Multi-exercise clips, several people |
| Detection | AI names the exercise, muscles and pauses; user can edit | Custom exercise library per coach |
| Overlays | 16 styles (muscle overlays, cards, end summary) | Front/side maps, 3D anatomy |
| Branding | Never a watermark; optional logo (PNG/SVG), choose a corner, toggle per video | Own colours and fonts |
| Output | 1080×1920 MP4 + caption + hashtags | 1:1, 16:9, direct posting to IG/TikTok |
| Billing | Stripe: single, 90-video batch, monthly plan | (none: consumer only) |
| Language | English | Arabic, others |

## Design styles (16, all the same price)
Each style is a **config file** (colours, fonts, card layout, overlay colour, pause marker), so adding one needs no code changes.
Archive · Clean Lab · Bold Sport · Dark Minimal · Body Map · Form Coach · Caption Pop · Scoreboard, plus the translucent, thin set (D71): Arkiv · Hairline · Luxe · Blush Studio · Sage Pilates · Coral Line · Blueprint · Field Notes. Draft new styles in `packages/styles-draft/` and preview with `MUSCLIT_STYLES_DIR=packages/styles-draft`; moving a folder into `packages/styles/` makes it live.
Hard rules for every style:
- Card text is always plain English ("Paused", not "Paus"; "Back", not "Rygg").
- **Footage is never altered**: no change to contrast, colour, brightness, blur or framing, even during pauses. Styles only add layers on top. Header text drawn on footage gets a soft shadow.
- Muscle shapes are soft-edged transparent red with no outline. Corner brackets frame the working muscle. No card or caption ever covers the red area or its brackets.

## Pricing and Stripe
- $2 single (1 credit) · $135 batch (90 credits, $1.50 each) · $19.99/month (10 credits). No free tier. 1 credit = 1 video.
- Products: "Reel render" with 2 one-time Prices; "Monthly plan" with 1 recurring Price. Checkout uses `payment` mode for singles and batches and `subscription` mode for the plan, with `client_reference_id` = user id.
- **Webhooks are the only source of truth for credits:** `checkout.session.completed` (link the customer, +1 or +90), `invoice.paid` (+10), `customer.subscription.deleted` (stop monthly grants; existing credits stay), `invoice.payment_failed` (flag the account and email the user), `charge.refunded` (remove that purchase's unused credits).
- `credit_events` ledger (user, delta, source, stripe event id). Idempotent on the event id. Keep monthly and batch credits apart and spend monthly credits first.
- Reserve 1 credit when a render starts; refund it automatically if the render fails.
- **Credits never expire**, even after the plan is cancelled. Stripe Customer Portal handles self-service. Stripe Tax for UAE VAT.

## Architecture
- Web and API: Next.js, React, TypeScript, delivered as an installable PWA. Covers upload, review, download, auth, jobs, credits and Stripe webhooks. Email through Resend, plus Web Push.
- Render worker: Python, MediaPipe and ffmpeg, on CPU machines. The browser never touches video.
- Job queue: BullMQ on Valkey/Redis, one job per video. Data: Postgres. Storage: DO Spaces (signed uploads).
- Claude: one vision call per video. Default `claude-haiku-5-5`, with `claude-sonnet-5-5` as the fallback when confidence is low.
- Auth: email and password with verification, password reset and login rate limiting. Verification and reset use 6-digit codes. Better Auth (D4, built) instead of Supabase Auth or Auth.js.

## Processing pipeline (one Python worker, 6 stages)
1. Probe and normalise: ffprobe, then ffmpeg to 30 fps H.264. Reject clips over 60 s.
2. Pose tracking: MediaPipe Pose Landmarker (33 points per frame), then smoothing.
3. Plan with AI: one call with a 4×7 frame grid plus the wrist and elbow motion curve. It returns JSON: exercise, camera angle, muscles (primary, secondary, assist), pause frames, and a one-line cue per muscle.
4. Rep detection: find rep tops and bottoms from the motion curve, and snap the AI's pauses to real rep bottoms.
5. Render: muscle shapes come from body-point templates (one per muscle per camera angle). Freeze frames, cards, the end index and the logo are composited, then encoded at 1080×1920.
6. Audio and delivery: loop the original audio with a crossfade over the pauses and normalise to -14 LUFS. Upload, then send a 7-day signed link.
- **Moat: the muscle-template library** (back/front/side). Launch with the 20 most-posted exercises.

## Deployment (DigitalOcean BLR1, private VPC)
| Stage | Setup | Capacity | Move on when | ~$/mo |
|---|---|---|---|---|
| 1 Launch | 1 Droplet (2 vCPU/4 GB) running web, worker and Valkey in Docker Compose; smallest Managed PG; Spaces | ~3k videos/mo | Renders wait over 5 min, or CPU stays above 70% | ~45 |
| 2 Growing | Web on App Platform (1 instance); 2 worker Droplets; Valkey on a worker | ~10k/mo | Two workers not enough, or zero-downtime deploys needed | ~90 |
| 3 Scale | App Platform autoscale (2–6), Droplet autoscale pool (1–8), Managed Valkey, PG with standby, DOCR | 10k+/mo | n/a | 150+ |
- Postgres is managed from day one. There is no always-on staging at stage 1 (spin one up before big releases); later `staging.musclit.com` uses Stripe test mode and 1 worker.
- Spaces (private, signed URLs): `uploads/{user}/{job}.mp4` and `renders/{user}/{job}.mp4` are deleted after 7 days; `logos/{user}.png` is kept; `guide/` is public through the CDN.
- Release: push to `main` runs GitHub Actions (typecheck, lint, tests), then App Platform deploys with health-check rollback. The worker image goes to DOCR tagged with the commit; the pool rolls one worker at a time after each finishes its job. Migrations run as an App Platform pre-deploy job.
- Security: PG and Valkey accept only trusted sources. Secrets live in env vars, never in the repo. Workers have no public SSH and outbound-only firewalls. The Stripe webhook verifies signatures. `/admin` needs the admin role plus 2FA. Daily PG backups with PITR.

## Admin (`/admin`)
Pages: Overview, Subscribers (MRR, churn), Customers (LTV), Purchases, Videos (failure rate, render time), Cost per video, P&L (cash view and earned view; unused credits are a liability), Credits. CSV export on every table.
- Real costs: Claude token counts × a dated `model_prices` table; worker CPU seconds × an `infra_rates` table; storage and bandwidth; the exact Stripe fee from the balance transaction (spread across a batch's or plan's credits); fixed costs entered monthly. Failed renders count as cost with the credit refunded.
- Alerts by email: cost per video above $0.10, failure rate above 5% in an hour, a webhook failure or a payment without credits. Audit log for every admin action.

## Marketing site (launch content)
About 55 static pages generated once with the Claude Batch API (web search, then a second fact-check pass); code adds meta, structured data, internal links and the sitemap. Astro or a Next.js export on DO App Platform, created from an app spec with `doctl`. Pages: 5 core, 30 exercise, 8 muscle hubs, 6 comparisons, 5 guides, 1 free body-map tool. Visuals come from Musclit's own renderer. After launch: submit the sitemap to GSC and Bing, allow AI crawlers in robots.txt, add `/llms.txt`. The SEO agent is out of scope.
- Secret: `BING_WEBMASTER_API_KEY` (value only in the PDF and env vars).

## Build plan (1 dev, starting from the working prototype)
Weeks 1–2: core pipeline (productise the worker, 20 templates, rep and pause detection) → weeks 3–4: web app (upload, review, render, auth, dashboard, progress, email) → week 5: Stripe (single, batch, monthly, webhooks, ledger, portal) → **gate: paid beta opens only once webhooks and the ledger pass end-to-end tests in Stripe test mode** → weeks 6–7: 20 coaches test it, fix accuracy gaps, public launch.

## Open questions (from the spec)
- Which entity sells this, and through which Stripe account (VAT, Stripe Tax)? Partly answered: a live UAE Stripe account (D53).
- Brand name and domain.

## Spec gaps found on review (decide before building)
- There is no prototype codebase: the lat pulldown Reel was made in a one-off Claude chat ("video muscle overlay design"). We build the worker from scratch.
- The MVP intro says "one visual style", but the table and styles section say 8. Assuming 8.
- Quality check, pose tracking and the AI plan all run **before payment**, so split the work into an `analyse` job (before payment) and a `render` job (after payment), and rate-limit free analyses per account.
- In subscription mode, both `checkout.session.completed` and `invoice.paid` fire for month 1. The checkout handler must grant 0 credits for subscriptions.
- Refunds that remove "that purchase's unused credits", combined with spending monthly credits first, mean the ledger needs per-purchase credit lots (each spend points to a grant).
- The stage-1 deploy (single Droplet, Compose) needs its own path: GHCR/DOCR, then `compose pull`, with migrations as a step. The App Platform release flow applies from stage 2.
- Admin 2FA needs TOTP on top of email/password auth.
- Launch has 20 exercise templates but the marketing site has 30 exercise pages. Pick the 20.
- SVG logos must be rasterised to PNG at upload, because ffmpeg compositing expects a raster image.

## Dev notes
- Worker: `services/worker` (uv, Python 3.12). Run with `.venv/bin/musclit prep|analyse|plan|render`. Needs `apt-get install libegl1 libgles2`, the MediaPipe `.task` models in `models/`, and `npm i` in `cards/` (it's also in the pnpm workspace: after changing its dependencies run `pnpm install --lockfile-only` at the root, or the web build fails; `deploy.py` checks this first). Fixtures and outputs are gitignored.
- 3D turn-around (D79): `services/worker/src/musclit_worker/body3d.py` + `cards/spin.{cjs,html}` (three.js in Chromium). Body assets: `cd services/worker/body3d && ./fetch_assets.sh && python build_body.py male && python build_body.py female` (MakeHuman CC0; gitignored, built in the image). Needs `models/pose_landmarker_heavy.task`. Try it with `musclit render OUTDIR --plan P --spin`. `prototypes/body3d` is the old experiment; the live code is in the worker.
- Filming guide (dos and don'ts): `packages/content/filming-guide.yaml` is the single source. Every quality-check/review code maps to a rule in `qc.RULES` (enforced by `services/worker/tests/test_guide.py`). Pre-payment verdict: `musclit review OUTDIR`.
- Guide media: diagrams and per-exercise cards come from `scripts/media/build_guide.py`; photos from `scripts/media/{guide_photos,pxhere,unsplash}.py`. Sources and licences: `docs/media-sources.md`. Unsplash needs `UNSPLASH_ACCESS_KEY` (env only, never commit). Every exercise has a `filming` spec in the catalogue (exact angle).
- The Claude key for the worker is `MUSCLIT_ANTHROPIC_API_KEY` (never `ANTHROPIC_API_KEY`). Test results: `docs/spike-results.md`.
- Web app: `apps/web` (Next.js 16, Better Auth with email codes, Drizzle in `packages/db`). Local setup and commands: `README.md`. Dev services: `infra/compose/dev.yml` (Postgres, Valkey, moto as S3). Without `RESEND_API_KEY`, codes go to `/api/dev/mailbox`.
- **Any exercise works (D74):** catalogue entries are tuned presets; the AI describes any other exercise (`exercise_id: other` plus `plan.exercise`), and `plan.exercise_of` turns either into one shape for review and render.
- Queues: the web app adds to BullMQ `analyse`, `preview` and `render`; the worker consumes all three with `.venv/bin/musclit-queue` (same env vars as `apps/web/.env.local`; `WORKER_QUEUES` picks a subset). Without `MUSCLIT_ANTHROPIC_API_KEY` the plan comes from the catalogue (D45). Check and choose and render: D48–D51. `BILLING_ENABLED` on = renders spend Reels (payments: D60); off = free (dev without Stripe).
- Admin: `/admin` (D57). Make an admin: `node apps/web/scripts/make-admin.mjs EMAIL` (sets up an authenticator on first visit). Demo data for local dev: `node apps/web/scripts/seed-demo.mjs` (`--reset` removes it).
- DigitalOcean: everything in a new DO project "Musclit"; never modify existing projects or resources (D58). The token is injected by the proxy for api.digitalocean.com. Production (musclit.com) is the App Platform app `musclit-staging`, deployed by `services/worker/.venv/bin/python infra/do/deploy.py` (D61, D64). **Deployments triggered by a settings change reuse the last built commit**, so after a code change always run `deploy.py`, which forces a rebuild. Prefer reading settings at request time over `NEXT_PUBLIC_*`, which is frozen into the build. Local image builds: `infra/docker-build-local.sh web|worker`.
- Marketing site: `apps/web/src/app/(site)` (D62). Copy is in `lib/site/copy.ts` and researched YAML in `packages/content/site/`. The funnel is at `/admin/funnel`. `SITE_INDEXABLE=true` only on the real domain.
- Stripe: never in the repo; in cloud sessions the proxy injects it for api.stripe.com (D53). Don't make live-mode calls that change anything.
- Tests: `pnpm --filter web test` (vitest), `pnpm --filter web e2e` (Playwright, iPhone emulation; needs dev services, `pnpm dev` and `musclit-queue` running; run it alone: with other renders using every core the dev page reload-loops at sign-up), `services/worker/.venv/bin/python -m pytest services/worker/tests`.
