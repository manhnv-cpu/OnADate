#!/bin/bash
# Timed run for AC-008 (proxy) and AC-010 (thumbnail sprite + waveform). Run under the lock:
#   bash spike/measure/run-locked.sh bash spike/derive/time-derive-steps.sh
source "$(dirname "$0")/common.sh"
OUT=$SPIKE/media
mkdir -p "$OUT/proxies" "$OUT/thumbs" "$OUT/waveforms"
echo "chip: $(sysctl -n machdep.cpu.brand_string), RAM $(( $(sysctl -n hw.memsize) / 1073741824 )) GB, $(sw_vers -productVersion)"
echo "== proxy per real clip (seconds)  [clip, src duration s, proxy s]"
for c in IMG_8884 IMG_8876 IMG_7067 IMG_7068 IMG_7069 IMG_7070; do
  d=$("$FFPROBE" -v error -show_entries format=duration -of csv=p=0 "$CLIPS/$c.MOV")
  t=$(bash "$SPIKE/derive/make-proxy.sh" "$CLIPS/$c.MOV" "$OUT/proxies/$c.mp4") || echo "FAILED $c"
  echo "$c src=${d}s proxy=${t}s"
done
HEVC=$OUT/ac008-source-hevc-4k-60s.mp4
echo "== AC-008 60 s 4K HEVC source (converted from iPhone H.264), 3 runs  [target <=30 s, x1.4 <=21.4 s]"
for i in 1 2 3; do
  t=$(bash "$SPIKE/derive/make-proxy.sh" "$HEVC" "$OUT/proxies/ac008-source-hevc-4k-60s.mp4") || echo FAILED
  echo "run$i proxy=${t}s"
done
echo "== AC-010 thumbnails sprite + waveform on the 60 s source  [target <=5 s, x1.4 <=3.6 s]  (thumb_s wave_s)"
for i in 1 2 3; do
  echo "from 4K HEVC source run$i: $(bash "$SPIKE/derive/make-thumbs-waveform.sh" "$HEVC" "$OUT/thumbs/ac008-from-source.jpg" "$OUT/waveforms/ac008-from-source.pcm")"
done
for i in 1 2 3; do
  echo "from 720p proxy run$i: $(bash "$SPIKE/derive/make-thumbs-waveform.sh" "$OUT/proxies/ac008-source-hevc-4k-60s.mp4" "$OUT/thumbs/ac008-from-proxy.jpg" "$OUT/waveforms/ac008-from-proxy.pcm")"
done
echo "== AC-010 on real clips from their original (thumb_s wave_s)"
for c in IMG_8884 IMG_7067; do
  echo "$c: $(bash "$SPIKE/derive/make-thumbs-waveform.sh" "$CLIPS/$c.MOV" "$OUT/thumbs/$c.jpg" "$OUT/waveforms/$c.pcm")"
done
