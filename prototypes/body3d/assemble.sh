#!/bin/bash
# Side-by-side review video: muscles on the clip | hologram body | 3D replay, one 8 s segment per clip.
FONT=/home/user/musclit/services/worker/cards/node_modules/@fontsource/space-grotesk/files/space-grotesk-latin-700-normal.woff2
TTF=out/SpaceGrotesk-700.ttf
[ -f $TTF ] || /home/user/musclit/services/worker/.venv/bin/python -c "
from fontTools.ttLib import TTFont; f=TTFont('$FONT'); f.flavor=None; f.save('$TTF')"
lab() { echo "drawtext=fontfile=$TTF:text='$1':x=20:y=20:fontsize=24:fontcolor=0xA0E6FF:box=1:boxcolor=0x05080F@0.7:boxborderw=10"; }
i=0; : > out/list.txt
while IFS='|' read -r c title; do
  ffmpeg -nostdin -loglevel error -y -i out/c${c}_overlay.mp4 -i out/c${c}_ghost.mp4 -i out/c${c}_replay3d.mp4 -filter_complex \
    "[0]scale=540:960,setsar=1,$(lab 'Muscles on the clip')[a];[1]scale=540:960,setsar=1,$(lab 'Hologram body, fitted')[b];[2]scale=540:960,setsar=1,$(lab 'Same moment, any angle')[c];[a][b][c]hstack=3,drawtext=fontfile=$TTF:text='$title':x=(w-tw)/2:y=h-64:fontsize=28:fontcolor=white:box=1:boxcolor=0x05080F@0.75:boxborderw=12,fps=30,format=yuv420p" \
    -t 8 -c:v libx264 -crf 21 out/seg$i.mp4 && echo "file 'seg$i.mp4'" >> out/list.txt
  i=$((i+1))
done <<'L'
14|Side-on row (your clip)
1|Front-on row (your clip)
pull|Pull-up from behind (stock clip)
curl|Front-on curl (stock clip)
lunge|Lunge, three-quarter view (stock clip)
squat|Front squat, three-quarter view (stock clip)
L
ffmpeg -nostdin -loglevel error -y -f concat -safe 0 -i out/list.txt -c copy out/musclit-3d-futuristic.mp4 && ls -la out/musclit-3d-futuristic.mp4
