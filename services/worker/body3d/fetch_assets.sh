#!/bin/bash
# MakeHuman base mesh, skeleton, weights and body-shape targets. All CC0 1.0 (MakeHuman LICENSE.md, section C).
# Checked against SHA256SUMS so an upstream change fails the build instead of changing the body.
set -euo pipefail; cd "$(dirname "$0")"; mkdir -p mh; cd mh
B=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data
for f in 3dobjs/base.obj rigs/default.mhskel rigs/default_weights.mhw; do curl ${CURL_CA:+--cacert $CURL_CA} -fsSLO $B/$f; done
T=$B/targets/macrodetails
for g in male female; do
  for r in african asian caucasian; do curl ${CURL_CA:+--cacert $CURL_CA} -fsSLo $r-$g-young.target $T/$r-$g-young.target; done
  curl ${CURL_CA:+--cacert $CURL_CA} -fsSLo universal-$g-young-maxmuscle-averageweight.target $T/universal-$g-young-maxmuscle-averageweight.target
done
sha256sum -c ../SHA256SUMS
