#!/bin/bash
# E3 fix round: 1080-high proxies (portrait: 1080 wide) for the 3 clips of the spike project, same recipe as
# spike/derive/make-proxy.sh except the scale target. Output (git-ignored): spike/measure/out/proxies-1080/<IMG_xxxx>.mp4
# usage: bash spike/measure/make-1080p-proxies.sh
set -e
SPIKE=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike
FF=$SPIKE/ffmpeg/out/bin/ffmpeg
CLIPS=/Users/nguyenvanmanh/BETO-media/real-clips
DST=$SPIKE/measure/out/proxies-1080
mkdir -p "$DST"
for n in IMG_8884 IMG_7067 IMG_8876; do
  "$FF" -hide_banner -loglevel error -y -i "$CLIPS/$n.MOV" -map 0:v:0 -map 0:a:0 \
    -vf "fps=30,scale=w='if(gt(iw,ih),-2,1080)':h='if(gt(iw,ih),1080,-2)',format=yuv420p" \
    -c:v h264_videotoolbox -q:v 75 -g 15 -c:a aac -ar 48000 -fps_mode cfr "$DST/$n.mp4"
  echo "$n -> $DST/$n.mp4"
done
