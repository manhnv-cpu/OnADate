# Phase 05 — T-111 still images: timeline placement, media bin, preview, golden

## Context Links
- Plan: `plan.md` (D-d; AC A5-2, A5-5, G5)
- Phase 04 produces `isVisualAsset`, `placedLengthUs`, `DEFAULT_IMAGE_CLIP_US`, image-capable `still-frame-service` and `buildStillFramePass`, image fixtures
- Request: FR-005 (AC 2, 5; golden recipe)
- Code read: `src/renderer/features/timeline/timeline-actions.ts:105-109`, `src/renderer/features/timeline/commands/timeline-commands.ts:25-40`, `src/renderer/features/media-bin/media-bin-model.ts:32-38`, `src/renderer/features/media-bin/MediaBinItem.tsx:22`, `src/renderer/preview-engine/layers.ts:39-76`, `src/renderer/preview-engine/frame-renderer.ts:66-90`, `src/renderer/preview-engine/frame-plan.ts:90-101`, `src/renderer/preview-engine/still-frames.ts:11-32`, `src/renderer/preview-engine/preview-engine.ts:55-57`, `src/renderer/preview-engine/frame-stats.ts:1-16`
- Test patterns: `tests/golden/golden-harness.ts:100` (`runGoldenCase`), `tests/e2e/preview/still-frame.spec.ts`, `tests/e2e/preview/playback.spec.ts`

## Overview
- Priority: P1 · Status: pending · Effort: M (uncertainty: first-frame latency of an image still during playback)
- The preview draws an image clip from the SAME still frame main decodes through the export chain (09a path), during playback too. A static picture needs one decode per clip and size, so preview = export by construction. Image clips never enter the `<video>` pool.

## Key Insights
- `stillKey` includes `sourceUs` (`still-frames.ts:30`): image requests must use `sourceUs: 0` or every frame would miss the cache.
- `STILL_CACHE_CAP = 4` serves paused video stills; images get their own `createStillFrames` instance (cap 6, debounce 0) so a photo dump does not evict the paused video stills.
- `frame-stats.ts` counts a slot as dropped when a wanted layer got no fresh content; a static image layer must count as fresh in every slot it is drawn, or `dropped` reports false flicker.
- Placement uses `asset.probe.durationUs` in two places (`timeline-actions.ts:107`, `timeline-commands.ts:28`); with `durationUs = 60 min` an image would be placed 60 min long → `placedLengthUs`.

## Requirements
- F1 Image drops only on a video track; placed length 3 s on the frame grid; trim, extend (up to 60 min) and move like video clips. FR-005 AC 2.
- F2 Media bin shows badge `IMAGE` and no duration for images. FR-005 AC 1 (user sees the kind).
- F3 Preview: image clip visible from its first frame during playback, paused and capture; no blank slot (`dropped === 0` across image cuts); picture decoded at project size (no proxy downscale). FR-005 AC 5.
- F4 Golden: preview vs export SSIM ≥ 0.98, duration 4.2 s ± 1 frame, EXIF orientation right. FR-005 golden.
- NF1 Video playback path unchanged (existing `tests/e2e/preview/*` stay green).

## Interfaces
Consumes (phase 04): `isVisualAsset(a)`, `placedLengthUs(asset, fps)`, `DEFAULT_IMAGE_CLIP_US`; `media:stillFrame` accepting `asset.kind === 'image'`.
Produces: none for later phases (T-112 will read `isVisualAsset`).

## Related Code Files
Create: `src/renderer/preview-engine/image-stills.ts` (requests + lookahead for image clips), `tests/unit/renderer/timeline/image-clip-placement.test.ts`, `tests/unit/renderer/preview/image-stills.test.ts`, `tests/unit/renderer/media-bin/media-bin-image.test.ts`, `tests/e2e/preview/preview-image-clips.spec.ts`, `tests/e2e/media/import-images.spec.ts`, `tests/golden/image-clips.spec.ts`.
Modify: `src/renderer/features/timeline/timeline-actions.ts:105-107` (track rule via `isVisualAsset`, length via `placedLengthUs`), `src/renderer/features/timeline/commands/timeline-commands.ts:28`, `src/renderer/features/media-bin/media-bin-model.ts:32-33`, `src/renderer/features/media-bin/MediaBinItem.tsx:22`, `src/renderer/features/media-bin/locales/vi.json`, `en.json` (badge label if localised), `src/renderer/preview-engine/layers.ts:39-52` (image `sourceUs = 0`), `src/renderer/preview-engine/frame-renderer.ts:66-90` (image stills in playback, fresh marking), `src/renderer/preview-engine/frame-plan.ts:90-101` (skip image clips in `wantedClips`), `src/renderer/preview-engine/preview-engine.ts:55-57` (second still cache), `tests/e2e/preview/preview-helpers.ts:38-42` (`importWithProxies` polls `assetsWithProxy` = number of names; count only non-image names, or every image test hangs; `runGoldenCase` uses it).

## Implementation Steps
1. `tests/unit/renderer/timeline/image-clip-placement.test.ts` — `test_placeClip_image_on_video_track_is_3s_on_frame_grid`, `test_placeClip_image_on_audio_track_is_refused_wrongTrack`, `test_trim_image_clip_extends_past_3s_up_to_60min`, `test_moveClip_image_like_video`. `npm run test:unit -- tests/unit/renderer/timeline/image-clip-placement.test.ts` Expected: FAIL (60-min placement, track rule). Change `timeline-actions.ts:105-107` and `timeline-commands.ts:28`. Expected: PASS; `npm run test:unit -- tests/unit/renderer/timeline` all PASS.
2. `media-bin-image.test.ts` — `test_assetBadges_image_returns_IMAGE`, `test_mediaBinItem_image_shows_no_duration`. Expected: FAIL → change `media-bin-model.ts`, `MediaBinItem.tsx` → PASS.
3. e2e `tests/e2e/media/import-images.spec.ts` (tag `@media`) — `test_importImages_jpg_png_appear_with_IMAGE_badge_and_drop_on_V1_as_3s_clip`. `npm run e2e:locked -- tests/e2e/media/import-images.spec.ts` Expected: PASS after s1-s2 (FAIL before).
4. `tests/unit/renderer/preview/image-stills.test.ts` (fake fetch) — `test_imageStills_request_uses_sourceUs_0_and_project_size`, `test_imageStills_second_frame_of_same_clip_hits_cache`, `test_imageStills_lookahead_fetches_clips_starting_within_2s`, `test_imageStills_cache_separate_from_video_stills`. `npm run test:unit -- tests/unit/renderer/preview/image-stills.test.ts` Expected: FAIL (module missing). Implement `image-stills.ts` (owns a `createStillFrames({ fetch, debounceMs: 0, cap: 6 })`). Expected: PASS.
5. Wire: `preview-engine.ts` creates the image cache; `frame-renderer.ts` `draw()` passes image stills to `buildLayers` whether playing or paused and calls the lookahead; drawn image layers are reported in `fresh`; `layers.ts` `stillRequestsAt` gives image clips `sourceUs 0`; `frame-plan.ts` `wantedClips` skips image clips. `npm run test:unit -- tests/unit/renderer/preview` Expected: PASS (no video regression).
6. e2e `tests/e2e/preview/preview-image-clips.spec.ts` (tag `@media`) — `test_previewImages_play_across_three_image_cuts_dropped_0` (`dropped === 0`, `presented > 0`, via `hook(page, 'getPreviewStats')` as `tests/perf/preview-playback.spec.ts:100`), `test_previewImages_paused_frame_shows_image_not_black` (centre pixel not black), `test_previewImages_video_then_image_then_video_dropped_0`. `npm run e2e:locked -- tests/e2e/preview/preview-image-clips.spec.ts` Expected: FAIL before s5, PASS after; run with `--repeat-each=3` Expected: 3/3 PASS.
7. Regression: `npm run e2e:locked -- tests/e2e/preview` Expected: all PASS.
8. Golden `tests/golden/image-clips.spec.ts` (tag `@media`, `runGoldenCase`): project 9:16, `img-landscape-4000x3000.jpg`, `img-portrait-exif6-4000x3000.jpg`, `img-portrait-3000x4000.jpg`, each 1 400 000 µs, hard cuts, preset `vertical1080`. Tests `test_golden_images_preview_matches_export_min_ssim_0_98`, `test_golden_images_export_duration_4200000us_within_1_frame` (`probeDurationUs`), `test_golden_images_exif6_marker_red_top_left_in_preview_and_export`, `test_golden_images_export_width_1080_height_1920` (no resolution loss). Command `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/image-clips.spec.ts` Expected: PASS; record min SSIM in the dev report.
9. `npm run typecheck && npm run lint && npm run gate:release` Expected: rc 0.

## Todo List
- [ ] s1 placement  - [ ] s2 bin  - [ ] s3 import e2e  - [ ] s4-s5 image stills + wiring  - [ ] s6-s7 preview e2e  - [ ] s8 golden  - [ ] s9 gate

## Success Criteria
- s1-s8 PASS; `dropped === 0` on 3 runs; golden min SSIM ≥ 0.98, duration 4.2 s ± 1 frame; existing preview e2e green; typecheck/lint/`gate:release` rc 0.

## Risk Assessment
- First image still arrives late at playback start (one decode ~0.2-1 s, PROJECT_STATUS T-011 UX note) → lookahead 2 s and pre-fetch on play; if s6 still fails at the very first frame after a seek, playback waits for the image still like it waits for a proxy seek (`frame-ready.ts`), reported in the dev report.
- Memory: 6 × 1080×1920 RGBA ≈ 50 MB in the image cache, on top of 4 × 8.3 MB → acceptable on M2 16 GB.
- `importWithProxies` waits for a proxy per imported file → fixed in `preview-helpers.ts` (listed above) before s6/s8.

## Rollback
Renderer-only. Revert this phase's commits (`git -C /Users/nguyenvanmanh/AI-Workspace/src/OnADate revert --no-edit <first>^..<last>`); phase 04 stays (images import and export; preview would show black for image clips, so revert 04 too if 05 is pulled before a release).

## Next Steps
docs-manager: user-facing notes (images, 3 s default, letterbox). PM: FR-005 release note, CAPABILITIES (images, HEIC result), then T-112 (transform) which depends on 03-05.
