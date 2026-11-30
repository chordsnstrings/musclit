#!/usr/bin/env bash
# Build the production images locally. In cloud dev sessions, traffic goes through a TLS proxy: pass it and its CA in
# (the CA is only used during the build). On a normal machine this is the same as plain `docker build`.
#   infra/docker-build-local.sh web|worker
set -euo pipefail
cd "$(dirname "$0")/.."
target="${1:?web or worker}"
file=$([ "$target" = web ] && echo apps/web/Dockerfile || echo services/worker/Dockerfile)
args=()
if [ -n "${HTTPS_PROXY:-}" ]; then
  args+=(--network host --build-arg "HTTPS_PROXY=$HTTPS_PROXY" --build-arg "https_proxy=$HTTPS_PROXY" --build-arg "HTTP_PROXY=$HTTPS_PROXY" --build-arg "http_proxy=$HTTPS_PROXY" --build-arg "NO_PROXY=${NO_PROXY:-}")
  [ -f /root/.ccr/ca-bundle.crt ] && args+=(--secret "id=extra_ca,src=/root/.ccr/ca-bundle.crt")
fi
docker build "${args[@]}" -f "$file" -t "musclit-$target" .
