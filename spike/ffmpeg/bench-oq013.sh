#!/usr/bin/env bash
# OQ-013 bench: h264_videotoolbox -q:v vs -b:v on a 60 s 1080p30 clip. Usage: bash bench-oq013.sh [src] [scale_height]
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; FF="$HERE/out/bin/ffmpeg"; FP="$HERE/out/bin/ffprobe"
SRC="${1:-$HERE/tmp/src60.mov}"; VF="${2:-}"; mkdir -p "$HERE/tmp"
run() { # label, args...
  local label="$1"; shift; local out="$HERE/tmp/oq013-$label.mp4"
  local s=$(python3 -c 'import time;print(time.time())')
  if [ -n "$VF" ]; then "$FF" -hide_banner -loglevel error -y -i "$SRC" -an -vf "scale=-2:$VF,format=yuv420p" -c:v h264_videotoolbox "$@" "$out"
  else "$FF" -hide_banner -loglevel error -y -i "$SRC" -an -vf format=yuv420p -c:v h264_videotoolbox "$@" "$out"; fi
  local e=$(python3 -c 'import time;print(time.time())')
  local br=$("$FP" -v error -show_entries format=bit_rate -of csv=p=0 "$out")
  python3 -c "print('%-10s bitrate_kbps=%8.0f  enc_s=%6.2f' % ('$label', $br/1000, $e-$s))"
}
for q in ${QS:-30 45 60 75 90}; do run "q$q" -q:v $q; done
for b in ${BS:-6M 10M 16M}; do run "b$b" -b:v $b; done
