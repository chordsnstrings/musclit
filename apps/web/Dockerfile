# syntax=docker/dockerfile:1
# Musclit web (Next.js standalone). Build context: the repo root.
#   docker build -f apps/web/Dockerfile -t musclit-web .
FROM node:22-bookworm-slim AS deps
WORKDIR /repo
# Optional extra CA for local builds behind a TLS proxy (infra/docker-build-local.sh). Empty on DigitalOcean.
RUN --mount=type=secret,id=extra_ca,required=false cat /run/secrets/extra_ca > /etc/extra-ca.crt 2>/dev/null || true
ENV CA_INIT='if [ -s /etc/extra-ca.crt ]; then export NODE_EXTRA_CA_CERTS=/etc/extra-ca.crt; fi'
RUN eval "$CA_INIT"; corepack enable && corepack prepare pnpm@10.28.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY packages/db/package.json packages/db/
COPY services/worker/cards/package.json services/worker/cards/
RUN eval "$CA_INIT"; pnpm install --frozen-lockfile --filter web... --filter @musclit/db

FROM deps AS build
COPY apps/web apps/web
COPY packages packages
COPY media/guide media/guide
COPY media/LICENSES.csv media/LICENSES.csv
# Public build-time settings (the publishable key is public by design; secrets are runtime only).
# The marketing pages are prerendered, so their canonical URLs, robots.txt and contact address are fixed at build (D62).
ARG NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=""
ARG NEXT_PUBLIC_APP_URL=""
ARG NEXT_PUBLIC_SUPPORT_EMAIL=""
ARG SITE_INDEXABLE="false"
ENV NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=$NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL \
    NEXT_PUBLIC_SUPPORT_EMAIL=$NEXT_PUBLIC_SUPPORT_EMAIL SITE_INDEXABLE=$SITE_INDEXABLE NEXT_TELEMETRY_DISABLED=1
RUN eval "$CA_INIT"; node apps/web/scripts/sync-media.mjs && pnpm --filter web build
# migrations runner with only its own dependencies
RUN eval "$CA_INIT"; pnpm --filter @musclit/db deploy --prod --legacy /migrator && cp -r packages/db/drizzle packages/db/scripts /migrator/

FROM node:22-bookworm-slim AS run
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN groupadd -r app && useradd -r -g app app
COPY --from=build --chown=app:app /repo/apps/web/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=app:app /repo/apps/web/public ./apps/web/public
COPY --from=build --chown=app:app /migrator /migrator
USER app
EXPOSE 3000
# Migrate (locked, idempotent), then serve.
CMD ["sh", "-c", "node /migrator/scripts/migrate.mjs && exec node apps/web/server.js"]
