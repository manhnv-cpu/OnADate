#!/bin/bash
# STAND-IN text overlays: 1920x1080 transparent PNG + opaque coloured box where the real text would be.
F=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/ffmpeg/out/bin/ffmpeg
D=$(cd "$(dirname "$0")" && pwd)/out/text-standin; mkdir -p "$D"
mk() { # id x y w h color
  $F -hide_banner -loglevel error -y -f lavfi -i "color=c=black@0:s=1920x1080,format=rgba,drawbox=x=$2:y=$3:w=$4:h=$5:color=$6@1:t=fill:replace=1" -frames:v 1 -update 1 "$D/$1.png"; }
mk x1 96 880 760 100 white
mk x2 96 96 640 80 yellow
mk x3 96 960 560 70 red
