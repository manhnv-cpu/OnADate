# T-111 phase 04 step 1 — image decode spike (vendor/ffmpeg only)

Date 2026-12-17 · Apple M2 16 GB, macOS 15.7.4 · `vendor/ffmpeg/bin` = ffmpeg 9.0.2 (LGPL build, 51 filters). Scratch files: `/private/tmp/claude-501/s/268136240296/scratchpad/spike/` (not kept).

## Result
- **EXIF: branch A** — ffprobe reports the orientation and ffmpeg applies it itself (autorotate), for all 8 Orientation values.
- **HEIC: OFF** — `.heic` from `sips` is a tile grid; opening it needs the `xstack` filter, which this build does not have. Import answers `MEDIA_UNSUPPORTED` reason `heic-not-supported`.
- `-pattern_type none` is required (the `%d` trap is real) and enough.
- `-framerate 30` is fast enough (0.44× real time, 168 MB RSS); `-framerate 1` is wrong (30 frames instead of 42).

## (a) EXIF orientation
Built a 400×300 stored JPEG (grey, red 60×60 block at the stored bottom-left), injected an EXIF APP1 (big-endian TIFF, IFD0 with one tag 0x0112) per value 1..8.
- `ffprobe -show_frames -read_intervals %+#1`: **frame** side data `3x3 displaymatrix` with `rotation` (stream side data has nothing; `-show_streams` alone does not see it). Values: 1→0, 2→-180, 3→-180, 4→0, 5→-90, 6→-90, 7→90, 8→90. Mirrored values (2, 4, 5, 7) have a negative 2×2 determinant (`m[0]*m[4] - m[1]*m[3] < 0`), the others positive.
- `ffmpeg -pattern_type none -loop 1 -framerate 30 -t 0.2 -i eN.jpg -filter_complex "[0:v]fps=fps=30,format=rgb24[v]"` output size and red block position, all as the EXIF standard requires:

| O | size | red block | expected |
|---|---|---|---|
| 1 | 400×300 | bottom-left | bottom-left |
| 2 | 400×300 | bottom-right | bottom-right |
| 3 | 400×300 | top-right | top-right |
| 4 | 400×300 | top-left | top-left |
| 5 | 300×400 | top-right | top-right |
| 6 | 300×400 | top-left | top-left |
| 7 | 300×400 | bottom-left | bottom-left |
| 8 | 300×400 | bottom-right | bottom-right |

- `-noautorotate` gives 400×300 for O6: the turn comes from ffmpeg's autorotate (inserted transpose/hflip/vflip inside ffmpeg, not in our graph, so S-01 is unchanged).
⇒ Branch A: no new filter entry, no EXIF reader. Probe reads rotation + mirrored from the first frame's display matrix; displayed width/height are swapped when rotation is 90/270.

## (b) HEIC
`sips -s format heic` of a 4032×3024 JPEG → `sips` reports 4032×3024. `ffprobe` shows a `Tile Grid` stream group of 512×512 hevc tiles; `ffmpeg -i big.heic` fails: `No such filter: 'xstack'` / `Error opening input files: Filter not found` (rc 8). The build would need `xstack` (ffmpeg rebuild, forbidden by owner D3). ⇒ HEIC off.

## (c) Pattern trap
File `a%03d.jpg` (grey) next to `a001.jpg` (blue):
- without `-pattern_type none`: ffmpeg decodes `a001.jpg` (pixel `0000fe`) — another file than the one the path guard allowed.
- with `-pattern_type none` (+ `-protocol_whitelist file,pipe -format_whitelist image2`): grey `808080`, 42 frames for `-loop 1 -framerate 30 -t 1.4`. The arguments contain no `-/` option and no `*_script` option, so `validateFfmpegArgs` accepts them (unit-tested in step 8).

## (d) 4000×3000 JPG, 1.4 s at 30 fps → 1080×1920 (h264_videotoolbox), `/usr/bin/time -l`
| preArgs | wall | max RSS | frames out |
|---|---|---|---|
| `-loop 1 -framerate 30 -t 1.4` | 0.62 s | 168 MB | 42 ✓ |
| `-loop 1 -framerate 1 -t 1.4` | 0.39 s | 243 MB | 30 ✗ |
⇒ keep `-framerate <project fps>`; NF1 is measured in step 10.

## For the owner (plan step 1: "PM shows the branch + HEIC result to the owner if HEIC is off")
HEIC is off. FR-005 lists HEIC as "nên có" (should), not must. Turning it on = rebuild ffmpeg with `xstack` (and an audit of the HEIF demux path), which belongs to the deferred rebuild batch (D3, T-116).
