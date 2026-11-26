#!/bin/bash
# usage: make-thumbs-waveform.sh <src> <thumb-sprite.jpg> <wave.pcm>  (prints: thumb_s wave_s)
# thumbs: 1 image/s, 160 px wide, tile 10 columns, single sprite (<=60 s => 10x6)
# waveform: mono 8 kHz s16le raw PCM (JS reduces to peaks)
source "$(dirname "$0")/common.sh"
SRC=$1; THUMB=$2; WAVE=$3
t1=$(timed "$FFMPEG" -hide_banner -y -i "$SRC" -map 0:v:0 -an -vf "fps=1,scale=160:-2,tile=10x6" -frames:v 1 -q:v 5 "$THUMB") || exit 1
t2=$(timed "$FFMPEG" -hide_banner -y -i "$SRC" -map 0:a:0 -vn -ac 1 -ar 8000 -f s16le "$WAVE") || exit 1
echo "$t1 $t2"
