#!/bin/bash
# Rebuilds every graph/cmd used in the P00 export report (untimed). Outputs in out/ (git-ignored).
cd "$(dirname "$0")" || exit 1
bash make-standin-text-pngs.sh
node build-graph.mjs project --repeat 1  --name e3-20s
node build-graph.mjs project --repeat 15 --extra 5 --name e4-300s          # 45 + 5 = 50 PNG cues
for i in $(seq -w 0 14); do
  e=0; [ "$i" -lt 5 ] && e=1                                               # first 5 segments carry the 5 extra cues
  node build-graph.mjs project --repeat 1 --extra $e --name "seg$i"
done
for n in 10 50 200; do node build-graph.mjs clips --n $n --join xfade --name "e6-xfade-$n"; done
for n in 10 50 200; do node build-graph.mjs clips --n $n --join concat --name "e6-concat-$n"; done
