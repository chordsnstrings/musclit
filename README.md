# Musclit

Turns a trainer's gym clip into a 1080×1920 Instagram Reel with red muscle overlays, pauses at the rep bottoms, cards
and a suggested caption. Project guide: `CLAUDE.md`. Plan and decisions: `docs/PLAN.md`.

| Path | What |
|---|---|
| `apps/web` | Next.js 16 PWA: sign-up with email codes, New Reel flow, uploads, Reel status, install overlay |
| `packages/db` | Drizzle schema and migrations (Better Auth tables + jobs) |
| `packages/catalogue`, `packages/content` | Exercises with exact filming specs; the filming guide (single sources) |
| `services/worker` | Python worker: analysis, AI plan, review, render; `musclit-queue` consumes the `analyse` queue |
| `media/` | Guide photos and diagrams. Every file is in `media/LICENSES.csv` |

## Local development

Needs Node 22 with pnpm 10, Python 3.12 with uv, ffmpeg, and Docker (or local Postgres 16, Redis/Valkey and an S3
emulator on the same ports).

```bash
docker compose -f infra/compose/dev.yml up -d
```

```bash
pnpm install && cp apps/web/.env.example apps/web/.env.local
```

Set `BETTER_AUTH_SECRET` in `apps/web/.env.local` to a long random string, then create the tables:

```bash
pnpm db:migrate
```

Worker setup (once): system libraries for MediaPipe, the Python env, the pose models in `services/worker/models/`
and the card renderer:

```bash
sudo apt-get install -y libegl1 libgles2 ffmpeg
```

```bash
cd services/worker && uv venv && uv pip install -e . && (cd cards && npm i)
```

Run the web app and the queue worker (two terminals):

```bash
pnpm dev
```

```bash
cd services/worker && set -a && . ../../apps/web/.env.local && set +a && .venv/bin/musclit-queue
```

Open http://localhost:3000. Without `RESEND_API_KEY`, sign-up codes are printed in the web log and served at
`/api/dev/mailbox?email=…`. Without `MUSCLIT_ANTHROPIC_API_KEY` (never `ANTHROPIC_API_KEY`), the worker plans from the
catalogue instead of calling Claude.

If styles look stale, or pages keep reloading by themselves (after a machine restart or a production build), stop `pnpm dev`, delete `apps/web/.next` and start it again.

Design screenshots of every screen: `SHOTS=1 pnpm --filter web e2e` (saved in `apps/web/test-results/shots`).

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test
```

```bash
services/worker/.venv/bin/python -m pytest services/worker/tests
```

End-to-end (iPhone emulation, needs everything above running and the fixture clips in `services/worker/fixtures/clips`):

```bash
pnpm --filter web e2e
```

No secrets in the repo, ever: keys live in env vars only.

## Deploy (staging on DigitalOcean App Platform)

```bash
services/worker/.venv/bin/python infra/do/deploy.py
```

Creates or updates everything in the DigitalOcean project "Musclit" (Postgres, Valkey, Spaces, the App Platform app with web and worker) from the pushed branch, and prints the live URL. Needs `DIGITALOCEAN_TOKEN` (in cloud sessions the proxy provides it). Add `RESEND_API_KEY`, the Stripe keys and `MUSCLIT_ANTHROPIC_API_KEY` as encrypted variables in the App Platform settings; later runs keep them.

Build and try the production images locally:

```bash
infra/docker-build-local.sh web
```

```bash
infra/docker-build-local.sh worker
```
