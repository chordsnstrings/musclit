#!/bin/bash
# enc.sh NAME : composite overlay/hologram on the clip (person mask) + encode the replay
c=$1; PY=/home/user/musclit/services/worker/.venv/bin/python
fr=$(python3 -c "import json;print(json.load(open('anim$c.json'))['fps'])")
for j in overlay ghost; do [ -d out/c$c/$j ] && $PY comp.py ../clip$c/in/clip.mp4 anim$c.json out/c$c/$j out/c${c}_$j.mp4 --start ${START:-0} </dev/null 2>&1 | grep -E "rror"; done
ffmpeg -nostdin -loglevel error -y -framerate $fr -i out/c$c/replay3d/%05d.png -vf format=yuv420p -c:v libx264 -crf 20 out/c${c}_replay3d.mp4
