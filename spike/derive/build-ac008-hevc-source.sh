#!/bin/bash
# Build the AC-008 stand-in source: 4K portrait HEVC ~60 s, made by concatenating real iPhone H.264 clips
# (7067,7068,7069,7070,7067,7068) and re-encoding with hevc_videotoolbox. NOT native iPhone HEVC.
source "$(dirname "$0")/common.sh"
OUT=$SPIKE/media/ac008-source-hevc-4k-60s.mp4
L=(IMG_7067 IMG_7068 IMG_7069 IMG_7070 IMG_7067 IMG_7068)
ARGS=(); FC=""; i=0
for c in "${L[@]}"; do
  ARGS+=(-i "$CLIPS/$c.MOV")
  FC+="[$i:v:0]setpts=PTS-STARTPTS[v$i];[$i:a:0]aresample=48000,asetpts=PTS-STARTPTS[a$i];"
  i=$((i+1))
done
for ((j=0;j<i;j++)); do FC+="[v$j][a$j]"; done
FC+="concat=n=$i:v=1:a=1[v][a]"
"$FFMPEG" -hide_banner -nostats -loglevel error -y "${ARGS[@]}" -filter_complex "$FC" -map '[v]' -map '[a]' -t 60 \
  -c:v hevc_videotoolbox -tag:v hvc1 -b:v 30M -c:a aac -b:a 160k -fps_mode passthrough "$OUT"
"$FFPROBE" -v error -show_entries stream=codec_name,codec_tag_string,width,height,avg_frame_rate,r_frame_rate,nb_frames,duration:stream_side_data=rotation:format=duration,bit_rate -of compact "$OUT"
