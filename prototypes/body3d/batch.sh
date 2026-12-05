#!/bin/bash
# name|body|levels|pulse|scale|start
PY=/home/user/musclit/services/worker/.venv/bin/python
while IFS='|' read -r c body lv pulse sc st; do
  [ -z "$c" ] && continue
  $PY pose_fit.py </dev/null ../clip$c/in/clip.mp4 body_$body.meta.json anim$c.json --max-seconds 8 --start $st --levels $lv --pulse $pulse --scale $sc 2>&1 | grep -E "^frames|^focal|held|rror" | sed "s/^/[$c] /"
  rm -rf out/c$c; node run.mjs </dev/null anim body_$body anim$c.json out/c$c 2>&1 | grep -v "GPU stall\|fallback to software" | sed "s/^/[$c] /"
  START=$st ./enc.sh $c; echo "[$c] done $(date +%T)"
done < "${1:-clips.txt}"
