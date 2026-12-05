#!/bin/bash
# enc.sh CLIPNUM : encode overlay/ghost over the clip and the replay
c=$1; fr=$(python3 -c "import json;print(json.load(open('anim$c.json'))['fps'])")
for j in overlay ghost; do [ -d out/c$c/$j ] && ffmpeg -loglevel error -y -t 8 -i ../clip$c/in/clip.mp4 -framerate $fr -i out/c$c/$j/%05d.png -filter_complex "[0][1]overlay=0:0:shortest=1,format=yuv420p" -an -c:v libx264 -crf 20 out/c${c}_$j.mp4; done
ffmpeg -loglevel error -y -framerate $fr -i out/c$c/replay3d/%05d.png -vf format=yuv420p -c:v libx264 -crf 20 out/c${c}_replay3d.mp4
