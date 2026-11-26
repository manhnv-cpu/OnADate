#!/bin/bash
# E4 alternative: export 15 x 20 s segments (each its own graph, build-graph.mjs project --repeat 1 --name segNN),
# then concat demuxer with -c copy. Prints a wall-time breakdown. Run via: /usr/bin/time -l bash run-segments.sh
# Prerequisite: segNN.cmd.sh built (see build-all.sh).
D=$(cd "$(dirname "$0")" && pwd)/out
FF=/Users/nguyenvanmanh/AI-Workspace/src/OnADate/spike/ffmpeg/out/bin/ffmpeg
t0=$(python3 -c 'import time;print(time.time())')
: > "$D/seg-list.txt"
for i in $(seq -w 0 14); do
  bash "$D/seg$i.cmd.sh" > "$D/seg$i.log" 2>&1 || { echo "segment $i FAILED"; exit 1; }
  echo "file 'seg$i.mp4'" >> "$D/seg-list.txt"
done
t1=$(python3 -c 'import time;print(time.time())')
"$FF" -hide_banner -y -nostdin -f concat -safe 0 -i "$D/seg-list.txt" -c copy -movflags +faststart "$D/e4-segments-concat.mp4" > "$D/seg-concat.log" 2>&1 || { echo "concat FAILED"; exit 1; }
t2=$(python3 -c 'import time;print(time.time())')
python3 -c "print('segments_s=%.1f concat_s=%.1f total_s=%.1f' % ($t1-$t0, $t2-$t1, $t2-$t0))"
