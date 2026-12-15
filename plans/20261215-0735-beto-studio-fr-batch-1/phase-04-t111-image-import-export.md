# Phase 04 — T-111 still images: decode spike, schema v3, probe/import, export chain

## Context Links
- Plan: `plan.md` (D-a, D-d, D-e; AC A5-1, A5-3, A5-4, A5-6; question 4)
- Request: `/Users/nguyenvanmanh/BETO-studio/beto-exchange/feature-requests/FR-005-import-still-images.md`; `PROJECT_STATUS.md` row T-111, Q-R3-1 (image input whitelist needs security-auditor), D3 (no ffmpeg rebuild)
- Phase 03 produces schema v2, `CURRENT_SCHEMA_VERSION = 2`, IPC v5, `project-builder.ts` on `CURRENT_SCHEMA_VERSION`
- Code read: `src/main/media/probe.ts:16-52`, `src/main/media/probe-parser.ts:7-76`, `src/main/ffmpeg/ffmpeg-spawn-policy.ts:24-30,85-96`, `src/main/dialog/allowed-extensions.ts:3`, `src/main/media/derived-plan.ts:40-43`, `src/main/media/still-frame-service.ts:54-60`, `src/shared/export-compiler/clip-source-chain.ts:20-41`, `src/shared/export-compiler/video-clip-chain.ts:83-85`, `src/shared/export-compiler/still-frame-pass.ts:35-44`, `src/shared/export-compiler/stages/overlay-stage.ts:39` (`-loop 1 -framerate` pattern), `src/shared/export-compiler/filter-option-schema.ts:1-13` (rules for a new entry), `src/shared/project/project-constraints.ts:43-51`
- Build facts: `vendor/ffmpeg/ffmpeg-configure.txt` demuxers `mov,mp3,aac,wav,image2,concat,rawvideo`; filters include `transpose`, `hflip`, `vflip`; all decoders enabled (mjpeg, png, hevc, also tiff/webp/jpeg2000 — must stay unreachable)

## Overview
- Priority: P1 · Status: pending · Effort: L (EXIF and HEIC behaviour of this build are unknown until step 1)
- An image asset is a `MediaAsset` of kind `image` whose source never ends (`probe.durationUs = MAX_TIMELINE_US`), decoded by ffmpeg `image2` (JPG/PNG) or `mov` (HEIC, only if step 1 proves full decode), looped for the clip length, scaled and padded like video. Preview + timeline are phase 05.

## Key Insights
- `image2` reads `%d` patterns by default: a file named `IMG_%03d.jpg` would read OTHER files, bypassing the path guard → every image input carries `-pattern_type none` (security-auditor item).
- `image2` picks the decoder from the extension; requiring `codec_name` = `mjpeg` for `.jpg/.jpeg` and `png` for `.png` keeps tiff/webp/jpeg2000 decoders unreachable.
- With `durationUs = MAX_TIMELINE_US`, `SOURCE_RANGE_INVALID` (`project-constraints.ts:50`) and trim limits need no image branch; only the track rule at `:46` (image on a video track) changes.
- Image clips have `probe.hasAudio = false`, so `timeline-index.ts:106` keeps them out of the audio pass with no change.

## Requirements
- F1 Import `.jpg/.jpeg/.png` (and `.heic` per step 1) → `kind: 'image'`, probe `width`, `height` (as displayed after EXIF), `rotation`, `hasAudio: false`, `isVfr: false`, `durationUs = MAX_TIMELINE_US`. FR-005 AC 1.
- F2 EXIF orientation honoured in export (all 8 values; mirrored ones via the optional `probe.mirrored`). FR-005 AC 1 + golden.
- F3 Image clip of any length ≤ 60 min, frozen picture; source in/out ignored by export. FR-005 AC 2-3.
- F4 Off-ratio image is letterboxed like video (scale `decrease` + centred pad); crop-fill is T-112. FR-005 AC 4.
- F5 Caps (question 4): ≤ 50 MP (`width*height`) and ≤ 64 MiB file, else `MEDIA_UNSUPPORTED` reason `image-too-large`. FR-005 AC 6.
- F6 Schema 2→3 (`MediaAsset.kind` + `'image'`, `MediaProbe.mirrored?: boolean`), identity `MIGRATIONS[2]`; IPC 5→6 + Changelog row. D-a.
- NF1 Export of 11 × 4000×3000 JPG × 1.406 s at `vertical1080`: time ≤ 1× timeline, each ffmpeg peak RSS ≤ 2 GB (PROJECT_STATUS Q-S2). FR-005 AC 6.
- NF2 No new demuxer, protocol or format whitelist value; at most `transpose`/`hflip`/`vflip` entries in S-01 (only if step 1 says ffmpeg does not auto-apply EXIF).

## Architecture
`probeFile(path)`: extension in `IMAGE_EXTENSIONS` → args `['-pattern_type','none', ...buildInputArgs(path,'image2')]` (HEIC: default `mov` whitelist) → `parseProbeJson(json, 'image')`. Compile: `clipSourceChain({..., source: 'image'})` returns preArgs `['-pattern_type','none','-loop','1','-framerate',fps,'-t',dur]` and filters `fps=fps=<fps>:eof_action=pass`, `trim=end_frame=N`, then the same `setpts/scale/pad/format/setsar` (+ orientation filters in branch B/C); input `kind: 'image'` (whitelist `image2`, `export-job-spec.ts:22`).

## Interfaces
Consumes (phase 03): `CURRENT_SCHEMA_VERSION`, `MIGRATIONS`, `ProjectAspect`.
Produces (phase 05, and Track A at runtime through `probeFile`/`MEDIA_EXTENSIONS`):
```ts
// src/shared/project/asset-kinds.ts
export const IMAGE_SOURCE_DURATION_US = MAX_TIMELINE_US;
export const DEFAULT_IMAGE_CLIP_US = 3_000_000;
export function isVisualAsset(a: Pick<MediaAsset, 'kind'>): boolean; // video | image
export function placedLengthUs(asset: MediaAsset, fps: Fps): number; // image -> DEFAULT_IMAGE_CLIP_US on the frame grid, else wholeFramesUs(probe.durationUs)
// project-types.ts
export interface MediaAsset { kind: 'video' | 'audio' | 'image'; ... }  export interface MediaProbe { mirrored?: boolean; ... }
// src/main/dialog/allowed-extensions.ts
export const IMAGE_EXTENSIONS: readonly string[]; // 'jpg','jpeg','png' (+'heic' per step 1); MEDIA_EXTENSIONS includes them
// src/shared/export-compiler/clip-source-chain.ts
export interface ClipSourceChainInput { source?: 'video' | 'image'; orientation?: { rotation: 0|90|180|270; mirrored: boolean }; ... }
```

## Related Code Files
Create: `src/shared/project/asset-kinds.ts`, `src/main/media/image-probe.ts` (image branch of the parser, keeps `probe-parser.ts` < 200 lines), `scripts/fixtures/image-fixtures.mjs` (JPG/PNG builders + EXIF APP1 injection), `tests/unit/shared/asset-kinds.test.ts`, `tests/unit/main/media/probe-image.test.ts`, `tests/unit/shared/export-compiler/clip-source-chain-image.test.ts`, `tests/unit/shared/project-constraints-image.test.ts`, `tests/integration/media/image-import.test.ts`, `tests/integration/export/image-clips-export.test.ts`, `tests/perf/export-images-high-res.spec.ts`; branch C only: `src/main/media/jpeg-exif-orientation.ts` + `tests/unit/main/media/jpeg-exif-orientation.test.ts`.
Modify: `src/shared/project/project-schema-defs.ts:50-71`, `src/shared/project/project-types.ts:28-49`, `src/shared/project-migrations/index.ts` (`MIGRATIONS[2]`), `src/shared/project/project-constraints.ts:43-47`, `src/shared/ipc-contract.ts:10`, `docs/API_CONTRACT.md` (v6 row), `tests/unit/shared/ipc-contract.test.ts:85`, `tests/unit/shared/project-migrations.test.ts`, `tests/unit/main/allowed-extensions.test.ts`, `src/main/dialog/allowed-extensions.ts:3`, `src/main/media/probe.ts:22-26`, `src/main/media/probe-parser.ts:7,38-76`, `src/main/media/derived-plan.ts:40-43`, `src/shared/export-compiler/clip-source-chain.ts`, `src/shared/export-compiler/video-clip-chain.ts:83-85`, `src/shared/export-compiler/still-frame-pass.ts:37-44`, `src/main/media/still-frame-service.ts:57-58`, `scripts/fixtures/fixture-specs.mjs`, `scripts/fixtures/generate-fixtures.mjs` (dispatch to image builders); branch B/C only: `src/shared/export-compiler/filter-option-schema.ts` (+ `transpose: { dir: [...] }`, `hflip: {}`, `vflip: {}`), `tests/unit/shared/export-compiler/filter-policy.test.ts`.
Never edit: `src/main/media/media-import-service.ts` (Track A owns; image kind flows through `probeFile`).

## Implementation Steps
1. **Spike (≤ 2 h, record in `plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-<YYMMDD>-t111-image-decode-spike.md`)** with `vendor/ffmpeg/bin` only: (a) JPEG with EXIF Orientation 6 and 3 (make with step 2's builder or `sips`): does `ffprobe -show_streams -show_frames -read_intervals %+#1` show a Display Matrix / rotation; does `ffmpeg -i x.jpg -frames:v 1 o.png` come out upright? → branch **A** (ffmpeg applies it, probe reads it), **B** (probe sees it, ffmpeg does not apply), **C** (neither). (b) `.heic` from `sips -s format heic`: width/height equal `sips -g pixelWidth -g pixelHeight`, and decoded frame vs `sips -s format png` SSIM ≥ 0.98 → HEIC **on**, else **off** (import refuses `MEDIA_UNSUPPORTED` reason `heic-not-supported`). (c) `-pattern_type none -loop 1 -framerate 30 -t 1.4` on a file named `a%03d.jpg` reads only that file and passes `validateFfmpegArgs`. (d) time + RSS of a 4000×3000 JPG, 1.4 s at 30 fps into 1080×1920, `-framerate 30` vs `-framerate 1`. PM shows the branch + HEIC result to the owner before step 3 if HEIC is off.
2. Fixtures: `image-fixtures.mjs` builds `img-landscape-4000x3000.jpg`, `img-portrait-exif6-4000x3000.jpg` (stored landscape, Orientation 6, red marker in displayed top-left), `img-portrait-3000x4000.jpg`, `img-square-alpha.png`, `img-a%03d.jpg` (pattern trap), `img-too-large-9000x6000.jpg`, `not-image.jpg` (text). `node --test scripts/fixtures/fixture-specs.test.mjs` with a new case `test_fixtureSpecs_image_fixtures_have_expected_orientation` Expected: FAIL → PASS; then `node scripts/build-tools/with-out-lock.mjs -- npm run fixtures:gen`.
3. Schema v3: `tests/unit/shared/project-constraints-image.test.ts` — `test_constraints_image_clip_on_video_track_ok`, `test_constraints_image_clip_on_audio_track_REF_MISSING`; in `project-migrations.test.ts` `test_migrations_v2_project_migrates_to_v3_unchanged_except_version`; `tests/unit/shared/asset-kinds.test.ts` — `test_assetKinds_placedLength_image_is_3s_on_frame_grid`, `test_assetKinds_placedLength_video_is_whole_frames_of_probe`. `npm run test:unit -- tests/unit/shared` Expected: FAIL. Implement enum, `mirrored`, `MIGRATIONS[2]`, constraint rule (`asset.kind === 'audio'` on a video track → REF_MISSING; image on an audio track → REF_MISSING), `asset-kinds.ts`, IPC v6 (+ `ipc-contract.test.ts` → 6, doc row). Expected: PASS.
4. `tests/unit/main/media/probe-image.test.ts` (ffprobe JSON samples, no process): `test_probeImage_jpg_mjpeg_returns_image_with_size_and_60min_duration`, `test_probeImage_exif6_swaps_displayed_size_and_sets_rotation` (branch-specific source of the orientation), `test_probeImage_png_extension_with_webp_codec_is_MEDIA_UNSUPPORTED`, `test_probeImage_over_50MP_is_image_too_large`, `test_probeImage_has_no_audio`. `npm run test:unit -- tests/unit/main/media/probe-image.test.ts` Expected: FAIL. Implement `image-probe.ts`; `parseProbeJson(json, mode)`. Expected: PASS; `npm run test:unit -- tests/unit/main/media` all PASS.
5. `probe.ts`: image args with `-pattern_type none` + `image2` whitelist; 64 MiB `stat` cap before spawn; `allowed-extensions.ts` `IMAGE_EXTENSIONS` joined into `MEDIA_EXTENSIONS`; `derived-plan.ts` `missing()` returns all false for `kind === 'image'`. Unit: `tests/unit/main/allowed-extensions.test.ts` add `test_allowedExtensions_image_extensions_are_media`. Expected: FAIL → PASS.
6. Branch C only: `jpeg-exif-orientation.test.ts` — `test_exifOrientation_reads_values_1_to_8`, `test_exifOrientation_truncated_or_looping_ifd_returns_1`, `test_exifOrientation_reads_at_most_64KiB`. Expected: FAIL → implement bounded reader (APP1 only, big/little endian, no recursion) → PASS.
7. `tests/integration/media/image-import.test.ts` (real ffprobe): `test_imageImport_jpg_png_become_image_assets`, `test_imageImport_exif6_probe_is_3000x4000_rotation_90`, `test_imageImport_pattern_named_file_reads_only_itself` (sibling `img-a001.jpg` absent → still imports `img-a%03d.jpg` as one picture), `test_imageImport_too_large_and_not_image_fail_with_codes`, `test_imageImport_heic_per_spike` (asserts on/off result of step 1). Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/media/image-import.test.ts` Expected: FAIL → PASS.
8. Chain: `clip-source-chain-image.test.ts` — `test_clipSourceChain_image_preArgs_loop_framerate_duration_pattern_none`, `test_clipSourceChain_image_has_no_seek`, `test_clipSourceChain_image_orientation_filters_per_branch`, `test_buildSegmentPass_image_clip_input_kind_image`, `test_buildStillFramePass_image_uses_image_input`. `npm run test:unit -- tests/unit/shared/export-compiler` Expected: FAIL → implement `source`/`orientation` in `clip-source-chain.ts`, use them in `video-clip-chain.ts:83-85` and `still-frame-pass.ts`; `still-frame-service.ts` accepts `image` (sourceUs rule unchanged since duration = 60 min). Branch B/C: add the 3 filter entries, `filter-policy.test.ts` rows + hostile rows for `transpose.dir`. Expected: PASS.
9. `tests/integration/export/image-clips-export.test.ts` (`setupExportHarness`): `test_imageExport_11_clips_of_1406000us_duration_15466000us_within_1_frame`, `test_imageExport_landscape_in_9x16_letterboxed_rows_black_centre_not` (A5-4), `test_imageExport_exif6_marker_red_in_top_left` (A5-1), `test_imageExport_frame_count_equals_timeline_frames`. Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/export/image-clips-export.test.ts` Expected: FAIL before s8, PASS after.
10. Perf `tests/perf/export-images-high-res.spec.ts` (pattern `tests/perf/export-100-clips.spec.ts`): 11 × 4000×3000 JPG × 1.406 s, `vertical1080`; `test_perf_imageExport_time_at_most_1x_timeline_rss_at_most_2GB`. `npm run perf:locked -- tests/perf/export-images-high-res.spec.ts` Expected: PASS; if time fails, switch image preArgs to `-framerate 1` + `fps` dup (spike d) and rerun.
11. **security-auditor gate**: `-pattern_type none`, extension↔codec check, size caps, HEIC through `mov`, still-frame service accepting images, and branch B/C filter entries (S-01 D2 rules) or EXIF reader. 0 Critical/High open before merge. Then `npm run typecheck && npm run lint && npm run gate:release` Expected: rc 0.

## Todo List
- [ ] s1 spike + report  - [ ] s2 fixtures  - [ ] s3 schema v3  - [ ] s4-s5 probe  - [ ] s6 EXIF reader (C)  - [ ] s7 import integration  - [ ] s8 chain  - [ ] s9 export integration  - [ ] s10 perf  - [ ] s11 audit + gate

## Success Criteria
- Spike report present with branch + HEIC result; s3-s10 tests PASS; full unit + integration no new failure; perf thresholds met; security-auditor 0 Critical/High; typecheck/lint/`gate:release` rc 0.

## Risk Assessment
- HEIC grid images may decode as one tile → spike (b) turns HEIC off; FR says "nên có", not must.
- `-loop 1 -framerate 30` decodes 30 large JPEGs per second → spike (d) + s10 fallback.
- Branch B/C widens S-01 → auditor gate s11; no value kinds other than enum.
- Phase 05 needs `still-frame-service` image support from s8; it is in this phase on purpose.

## Security Considerations
Untrusted image files reach ffmpeg decoders: only mjpeg/png (and hevc via `mov` if HEIC on), `-pattern_type none`, size caps before spawn, existing protocol whitelist `file,pipe`, timeouts from the spawn policy. Auditor reviews s5, s6, s8 (D-e).

## Rollback
Schema + IPC change. Revert this phase's commits (`git -C /Users/nguyenvanmanh/AI-Workspace/src/OnADate revert --no-edit <first>^..<last>`), `npm run gate:release`. Projects saved as v3 meanwhile will not open in the reverted build; each has `<stem>.v2.bak.json` from its first v3 save; a v3 file with no image asset can be set back to `schemaVersion: 2` by hand.

## Next Steps
Phase 05 (timeline, bin, preview, golden). docs-manager: DATABASE_DESIGN MediaAsset kinds, MIGRATION_PLAN v3 row, TECHNICAL_DESIGN image input.
