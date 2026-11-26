#!/bin/bash
# usage: make-proxy.sh <src> <dst.mp4>   (prints elapsed seconds)
# phase step 6 command + portrait-aware scale; rotation baked by ffmpeg autorotate.
source "$(dirname "$0")/common.sh"
SRC=$1; DST=$2
timed "$FFMPEG" -hide_banner -y -i "$SRC" -map 0:v:0 -map 0:a:0 \
  -vf "fps=30,scale=w='if(gt(iw,ih),-2,720)':h='if(gt(iw,ih),720,-2)',format=yuv420p" \
  -c:v h264_videotoolbox -g 15 -c:a aac -ar 48000 -fps_mode cfr "$DST"
