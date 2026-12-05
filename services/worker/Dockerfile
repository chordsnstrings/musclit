# syntax=docker/dockerfile:1
# Musclit worker (analyse, previews, render). Build context: the repo root. Paths inside mirror the repo
# (/repo/packages, /repo/services/worker), which is what the worker's code expects.
#   docker build -f services/worker/Dockerfile -t musclit-worker .
FROM python:3.12-slim-bookworm
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
# Optional extra CA for local builds behind a TLS proxy (infra/docker-build-local.sh). Empty on DigitalOcean.
RUN --mount=type=secret,id=extra_ca,required=false if [ -s /run/secrets/extra_ca ]; then cp /run/secrets/extra_ca /usr/local/share/ca-certificates/extra.crt && update-ca-certificates; fi
ARG SYS_CA=/etc/ssl/certs/ca-certificates.crt
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources && apt-get update && apt-get install -y --no-install-recommends ffmpeg libegl1 libgles2 libgl1 libglib2.0-0 curl ca-certificates gnupg \
 && curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y --no-install-recommends nodejs \
 && rm -rf /var/lib/apt/lists/*
WORKDIR /repo

# Card renderer and 3D turn-around (D79): OFL fonts, three.js and a pinned Playwright Chromium.
COPY services/worker/cards/package.json services/worker/cards/package-lock.json services/worker/cards/
RUN cd services/worker/cards && export NODE_EXTRA_CA_CERTS=$SYS_CA && npm ci --no-audit --no-fund && npx playwright install --with-deps chromium && rm -rf /var/lib/apt/lists/*

# Python dependencies first (cached), then the code.
COPY services/worker/pyproject.toml services/worker/
RUN mkdir -p services/worker/src/musclit_worker && touch services/worker/src/musclit_worker/__init__.py \
 && pip install --cert $SYS_CA uv && UV_NATIVE_TLS=1 uv pip install --system -e services/worker
COPY services/worker/src services/worker/src
COPY services/worker/cards/render.cjs services/worker/cards/spin.cjs services/worker/cards/spin.html services/worker/cards/
COPY packages/catalogue packages/catalogue
COPY packages/content packages/content
COPY packages/styles packages/styles

# MediaPipe pose models (Apache-2.0, Google): full for analysis, heavy for the 3D fit.
RUN mkdir -p services/worker/models && for m in full heavy; do curl --cacert $SYS_CA -fsSL -o services/worker/models/pose_landmarker_$m.task \
  https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_$m/float16/latest/pose_landmarker_$m.task; done

# 3D bodies (D79): MakeHuman CC0 assets, checked against SHA256SUMS, built into body3d/assets.
COPY services/worker/body3d services/worker/body3d
RUN cd services/worker/body3d && CURL_CA=$SYS_CA ./fetch_assets.sh && python build_body.py male && python build_body.py female && rm -rf mh

RUN useradd -r -m worker && chown -R worker /repo/services/worker
USER worker
CMD ["musclit-queue"]
