#!/bin/bash
# MakeHuman base mesh, skeleton, weights and body-shape targets. All CC0 1.0 (MakeHuman LICENSE.md, section C).
set -e; cd "$(dirname "$0")"; mkdir -p mh; cd mh
B=https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data
for f in 3dobjs/base.obj rigs/default.mhskel rigs/default_weights.mhw; do curl -sfO $B/$f; done
T=$B/targets/macrodetails
for g in male female; do
  for r in african asian caucasian; do curl -sfo $r-$g-young.target $T/$r-$g-young.target; done
  curl -sfo universal-$g-young-maxmuscle-averageweight.target $T/universal-$g-young-maxmuscle-averageweight.target
done
