# Phase 10b — Font + text rasterizer + preview + raster export + UI chữ/phụ đề (gói C + D)

## Context Links
- Tổng quan + quyết định D1-D5: `phase-10-text-subtitles-shared-rasterizer.md` · bằng chứng code: `reports/planner-261127-p10-refresh.md` §Fonts, §Mismatches 3, 7, 8
- Chủ sản phẩm duyệt 2026-11-27: 6 TTF OFL-1.1 (Be Vietnam Pro, Noto Sans, Noto Serif × Regular + Bold, không subset), ADR-005 (capture giữ bitmap riêng), vị trí phụ đề cố định
- FR-014..018 · NFR-004 · AC-018, AC-019, AC-020 (phía UI) · carry-over Low 2: `reports/code-reviewer-261126-t055-fix-round-1-review.md:38`
- Phase trước: `phase-10a-srt-ipc-shared-overlay-spans-export-burn-in.md` (Produces)

## Overview
- Priority P0 · Status pending · Effort M-L (~1 tuần, 1 dev; bất định: đo chiều cao glyph dấu trong Electron, chi phí LRU khi sửa chữ liên tục).
- Renderer vẽ chữ bằng canvas với font đóng gói; preview hiện chữ/cue đúng khung theo `overlaySpansIn`; khung chụp giữ bitmap riêng (D2); trước export renderer gửi PNG ở kích thước preset; người dùng thêm/sửa chữ, import/sửa/export SRT. Chạy được end-to-end qua e2e.

## Key Insights
- Font nằm trong renderer root của Vite (`electron.vite.config.ts:34`), nên ở `src/renderer/assets/fonts/`, không ở `assets/fonts/` gốc repo. Style mặc định đã là `fontId: 'be-vietnam-pro'` (`src/renderer/features/project/create-new-project.ts:12`).
- D2: `capture()` lấy overlay trước `ensure` (`src/renderer/preview-engine/frame-renderer.ts:103-104`); cache chung có thể đóng bitmap trong lúc chờ và compositor bỏ qua im lặng (`gl-compositor.ts:136`). Capture phải có bitmap riêng, đóng trong `finally`; bitmap đã đóng ⇒ `PREVIEW_OVERLAY_LOST`.
- Feature mới nạp qua glob có sẵn: `F/*/inspector-section.tsx` (`src/renderer/features/inspector/InspectorPanel.tsx:7`), `F/*/toolbar-actions.ts` (`src/renderer/app/Toolbar.tsx:8`), `F/*/locales/*.json` (`src/renderer/i18n/i18n.ts:24`). Hook e2e qua `registerTestHook` (`src/renderer/test-hooks/register-test-hooks.ts:4`), theo mẫu `src/renderer/features/timeline/test-hooks.ts`.
- Kéo/trim chữ và cue trên timeline đã có (`ItemRef` gồm `textOverlay`, `subtitleCue`); 10b không thêm code kéo.

## Requirements
- Functional: px chữ = `sizeRel × frameHeight`, ngắt dòng ở 90% bề rộng khung; canvas cắt sát chữ, `w`,`h` chẵn; chữ trống ⇒ `null`. Cue vẽ theo `track.subtitleStyle` tại `SUBTITLE_POSITION`. Chữ mới: style mặc định font `be-vietnam-pro`, dài 2 s. Mọi sửa đi qua `EditCommand` (undo được). UI báo `SRT_PARSE_ERROR` và `SRT_ENCODING_UNSUPPORTED`, liệt kê số dòng cue bị bỏ.
- Non-functional: chỉ vẽ lại khi chữ/style/kích thước khung đổi (cache LRU `RASTER_CACHE_CAP = 32`, đóng bitmap khi loại); file < 200 dòng; không dependency npm mới.

## Interfaces
Consumes từ 10a: `overlaySpansIn`, `OverlaySpan`, `requiredRasterIds`, `hasVisibleText`, `overlayOriginPx`, `SUBTITLE_POSITION`, `'dialog:openSubtitle'`, `'subtitle:importSrt'`, `'subtitle:exportSrt'`, `'dialog:saveExport'` `ext: 'srt'`. Có sẵn: `overlayBitmapsAt(p, idx, tUs, frame)`, `OverlayBitmap` (`overlay-pass.ts:11-22`), `collectExportRasters(project, presetId, burnSubtitles)` (`collect-export-rasters.ts:6`), `EditCommand`, `TextStyle`, `registerTestHook`, `stubDialog` (`tests/e2e/support/launch-app.ts:47`).
Produces (10c dùng):
```ts
// src/renderer/text-rasterizer/rasterize-text.ts
rasterizeText(i: { text: string; style: TextStyle; frameWidth: number; frameHeight: number }): Promise<OffscreenCanvas | null>
// src/renderer/text-rasterizer/font-registry.ts
BUNDLED_FONTS: { id: 'be-vietnam-pro' | 'noto-sans' | 'noto-serif'; family: string; files: { regular: string; bold: string }; license: 'OFL-1.1' }[]
ensureFontsLoaded(): Promise<void>
// src/renderer/text-rasterizer/raster-cache.ts
RASTER_CACHE_CAP = 32
// src/renderer/preview-engine/passes/overlay-pass.ts
captureOverlayBitmapsAt(p, idx, tUs, frame): Promise<OverlayBitmap[]> // người gọi sở hữu + đóng
// src/renderer/features/text/text-commands.ts
addTextOverlayCommand(trackId, atUs); updateTextOverlayCommand(id, patch) // EditCommand
// src/renderer/features/subtitles/subtitle-commands.ts
importCuesCommand(trackId, cues); addCueCommand(trackId, atUs); updateCueCommand(id, patch); deleteCueCommand(id); setSubtitleStyleCommand(trackId, s)
// src/renderer/features/text/test-hooks.ts (chỉ khi BETO_TEST_HOOKS=1)
registerTestHook('textRasterize', ...) // trả { width, height, pngBase64 } | null
// tests/support/ttf-cmap.ts
cmapCodepoints(ttf: Uint8Array): Set<number> // đọc cmap format 4 và 12
```

## Related Code Files
OWNED (độc quyền; 10a/10c không sửa):
- Modify: `src/renderer/preview-engine/passes/overlay-pass.ts` (thân `overlayBitmapsAt` + `captureOverlayBitmapsAt`), `src/renderer/preview-engine/frame-renderer.ts:97-107` (`capture()`), `src/renderer/features/export/collect-export-rasters.ts`, `tests/unit/renderer/preview/capture-harness.ts:38` (`overlayWidths`), `tests/unit/renderer/preview/frame-renderer-capture-overlap.test.ts` (mock thêm `captureOverlayBitmapsAt`).
- Create: `src/renderer/assets/fonts/{BeVietnamPro,NotoSans,NotoSerif}-{Regular,Bold}.ttf` (6), `licenses/fonts/OFL-1.1.txt`, `licenses/fonts/SOURCES.md`, `src/renderer/text-rasterizer/{rasterize-text,font-registry,raster-cache}.ts`, `src/renderer/features/text/{inspector-section.tsx,toolbar-actions.ts,text-commands.ts,test-hooks.ts,locales/vi.json,locales/en.json}`, `src/renderer/features/subtitles/{inspector-section.tsx,toolbar-actions.ts,subtitle-commands.ts,CueListEditor.tsx,locales/vi.json,locales/en.json}`, `tests/support/ttf-cmap.ts`, `tests/unit/renderer/text/{font-registry,overlay-pass,collect-export-rasters,text-commands}.test.ts`, `tests/unit/renderer/subtitles/subtitle-commands.test.ts`, `tests/unit/renderer/preview/frame-renderer-capture-overlay-hold.test.ts`, `tests/e2e/text/rasterizer.spec.ts`, `tests/e2e/subtitles/subtitles.spec.ts`.
- Không sửa: file OWNED của 10a (`src/shared/**`, `src/main/**`, `tests/support/png-fixture.ts`), `tests/golden/**`.

## Implementation Steps
Lệnh: unit `npm run test:unit -- <path>` · e2e `npm run e2e:locked -- <path>` (Electron, giữ khoá `out/`). Mỗi bước: test → `Expected: FAIL (<lý do>)` → sửa → `Expected: PASS`.

**C. Font + rasterizer + preview** (bước 1-2 có thể chạy song song 10a; bước 3+ cần 10a xong)
1. Tải 6 TTF từ nguồn chính thức (Google Fonts / repo upstream), chép `OFL-1.1.txt`; `SOURCES.md` ghi URL, version, sha256, số byte từng file và tổng. `tests/unit/renderer/text/font-registry.test.ts`: `test_fonts_files_match_sha256_in_sources`, `test_fonts_cover_every_vietnamese_letter` (dùng `cmapCodepoints`; U+0102-0103, 0110-0111, 01A0-01A1, 01AF-01B0, 1EA0-1EF9). FAIL (thiếu file) → thêm file + `ttf-cmap.ts` → PASS. Tổng > 3,5 MB ⇒ ghi vào report cho OQ-014.
2. `tests/e2e/text/rasterizer.spec.ts` (gọi hook `textRasterize`): `test_rasterizer_vietnamese_diacritic_glyph_taller_than_ascii` ("Ặ" vs "A"), `test_rasterizer_same_input_same_png_bytes`, `test_rasterizer_blank_text_returns_null`. `npm run e2e:locked -- tests/e2e/text/rasterizer.spec.ts` → FAIL (chưa có hook) → `font-registry.ts` (`FontFace` + `document.fonts.add`), `rasterize-text.ts`, `features/text/test-hooks.ts` (import từ `toolbar-actions.ts`) → PASS.
3. `tests/unit/renderer/text/overlay-pass.test.ts` (mock `rasterize-text`): `test_overlayPass_same_text_30_frames_rasterizes_once`, `test_overlayPass_visibility_matches_overlaySpans_at_offgrid_edge`, `test_overlayPass_evicted_bitmap_is_closed`. FAIL → `raster-cache.ts` (khoá = nội dung + style + kích thước khung, LRU, `close()` khi loại), thân `overlayBitmapsAt` dùng `overlaySpansIn` + `overlayOriginPx` → PASS.
4. RED mang sang. `tests/unit/renderer/preview/frame-renderer-capture-overlay-hold.test.ts`: `test_frameRenderer_capture_overlay_survives_text_edits_during_ensure` (trong lúc `ensure` chờ: `RASTER_CACHE_CAP + 1` lần sửa chữ + `draw()`; capture vẫn fulfilled, mọi `overlayWidths` > 0), `test_frameRenderer_capture_with_closed_overlay_throws_PREVIEW_OVERLAY_LOST`. Thêm `overlayWidths` ở `capture-harness.ts:38`. Chạy → FAIL (bitmap cache đã đóng, width 0). Sửa `capture()`: gọi `captureOverlayBitmapsAt`, kiểm width 0 ngay trước `renderToDataUrl` ⇒ throw `PREVIEW_OVERLAY_LOST`, đóng bitmap trong `finally`; mock thêm hàm ở `frame-renderer-capture-overlap.test.ts`. `npm run test:unit -- tests/unit/renderer/preview` → PASS.

**D. Raster export + UI**
5. `tests/unit/renderer/text/collect-export-rasters.test.ts`: `test_collectExportRasters_one_png_per_required_id_at_preset_size`, `test_collectExportRasters_burn_off_sends_no_cue`, `test_collectExportRasters_blank_text_sends_nothing`. FAIL → thân `collectExportRasters` (duyệt `requiredRasterIds`, `rasterizeText` ở kích thước preset, `convertToBlob({type:'image/png'})`, tuần tự) → PASS.
6. `tests/unit/renderer/text/text-commands.test.ts`: `test_addTextOverlay_default_style_be_vietnam_pro_2s`, `test_updateTextOverlay_then_undo_restores`; `tests/unit/renderer/subtitles/subtitle-commands.test.ts`: `test_importCues_assigns_track_and_is_one_undo_step`, `test_updateCue_text_and_time_then_undo_restores`, `test_deleteCue_then_undo_restores`, `test_setSubtitleStyle_applies_to_track`. FAIL → 2 file commands theo mẫu `src/renderer/features/timeline/commands/timeline-commands.ts` → PASS.
7. UI: toolbar "Thêm chữ", "Import SRT", "Export SRT" (`toolbar-actions.ts`); inspector chữ (nội dung, font trong `BUNDLED_FONTS`, cỡ, màu, nền, căn, đậm, viền, vị trí); inspector phụ đề (style track) + `CueListEditor` (sửa text, start/end, xoá); cảnh báo lỗi SRT kèm số dòng; chuỗi trong `locales/vi.json` + `en.json`. Kiểm: `npm run typecheck` rc 0, `npm run test:unit -- tests/unit/renderer/i18n.test.ts tests/unit/renderer/registries.test.ts` → PASS.
8. `tests/e2e/subtitles/subtitles.spec.ts` (`stubDialog` cho `showOpenDialog`/`showSaveDialog`, fixture `tests/fixtures/srt/100-cues-2-bad.srt` của 10a): `test_srt_import_100_cues_2_bad_shows_98_and_warns_lines`, `test_cue_edit_text_and_shift_time_preview_shows_new_text_in_new_range_undo_restores`, `test_srt_export_then_reimport_same_cue_list`. `npm run e2e:locked -- tests/e2e/subtitles` → PASS.
9. Cổng cuối 10b: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run e2e:locked -- tests/e2e/text tests/e2e/subtitles tests/e2e/preview tests/e2e/export` rc 0.

## Todo List
- [x] C1-4 · [x] D5-8 · [x] 9 cổng cuối

## Success Criteria
- AC-018: bước 8 ca import (98 cue hiện, cảnh báo đúng 2 số dòng).
- AC-019: bước 6 PASS + bước 8 ca sửa cue (preview hiện chữ mới trong khoảng mới, undo khôi phục).
- AC-020: bước 8 ca export → import lại cùng danh sách cue.
- Carry-over Low 2: bước 4 đỏ trước sửa, xanh sau (ghi cả hai lần chạy vào report).
- Bước 9 rc 0.

## Risk Assessment
- Font chưa nạp xong khi vẽ khung đầu ⇒ chữ vẽ bằng font fallback, PNG lệch golden: `rasterizeText` luôn `await ensureFontsLoaded()`; ca bước 2 bắt được byte khác nhau.
- `OffscreenCanvas.convertToBlob` chậm với 100 cue ở 1080p: tuần tự, đo thời gian thu raster ở bước 8 và ghi vào report; > 5 s ⇒ báo PM.
- Kích thước font thật lệch ước tính ~2,5-3 MB: đo ở bước 1; OQ-014 chưa có trần.

## Security Considerations
- Chữ/phụ đề không ghi log, kể cả trong hook test. Hook `textRasterize` chỉ có khi build `BETO_TEST_HOOKS=1` (`__TEST_HOOKS__`).
- Font chỉ nạp từ file đóng gói (URL nội bộ Vite), không đọc font hệ thống theo đường dẫn.

## Conflict Prevention
- Không chung file với 10a (10a giữ `src/shared/**`, `src/main/**`); bước 1-2 có thể chạy cùng 10a. 10c chỉ tạo file trong `tests/golden/`. P11/P12 không sở hữu file nào ở trên (P12: `color-adjust-*`, `transition-*`; P11: `audio-gain-*`).

## Rollback
- Revert commit 10b. Preview không vẽ chữ nữa, `collectExportRasters` lại trả `[]`: project không chữ/cue export bình thường; project có chữ (hoặc cue khi burn-in bật) bị main từ chối `raster-missing` (10a vẫn kiểm). Cần export được project có chữ ⇒ revert luôn 10a. Kiểm sau revert: `npm run test:unit -- tests/unit/renderer/preview tests/unit/main/export` → PASS. Fix capture (Low 2) mất theo, ghi lại carry-over.
- Dữ liệu: không migration; chữ/cue người dùng đã tạo vẫn hợp lệ schema v1.

## Next Steps
- 10c chạy golden qua UI (dùng `collectExportRasters` + preview thật). Cần T-059 Q3 trước bước golden.
