# Phase 10 — Chữ + phụ đề SRT + rasterizer dùng chung preview/export

## Context Links
- FR-014..FR-018 · NFR-004 · BR-009 · AC-017, 018, 019, 020, 021 · R-001 · ADR-005 · OQ-007, OQ-012
- `database/DATABASE_DESIGN.md` TextOverlay, TextStyle, SubtitleCue · `docs/API_CONTRACT.md` `subtitle:*`, `ExportRequest.rasters` · `docs/TECHNICAL_DESIGN.md` "Export" (ffconcat phụ đề)
- phase-07 (`overlay-pass.ts` stub) · phase-08 (`overlay-stage.ts`, `collect-export-rasters.ts` stub) · phase-09 (`runGoldenCase`) · phase-05 (`ItemRef`, kéo/trim item)

## Overview
- Priority P0 · Status pending · Effort L (1 dev, ~2,5 tuần). Song song P11, P12.
- Lát dọc: thêm chữ / import SRT → sửa nội dung, style, thời gian → preview vẽ bằng rasterizer → export vẽ lại cùng rasterizer ở độ phân giải preset → PNG overlay; export/import SRT.

## Key Insights
- **Một** hàm `rasterizeText` cho cả hai đường; khác nhau chỉ ở kích thước khung đích (R-001, ADR-005).
- Phụ đề: mọi cue + PNG trong suốt cho khoảng trống gom thành 1 input ffconcat (tránh hàng trăm input); text overlay: mỗi cái 1 input PNG `-loop 1` + `overlay=enable='between(t,a,b)'`.
- Chỉ dùng font đóng gói (OQ-007, plan.md Q6), nạp bằng `FontFace` trước khi vẽ; chưa nạp xong thì không vẽ.
- `subtitle:importSrt` trả cue `trackId: ''`; renderer gán track phụ đề khi áp lệnh.
- **Export theo đoạn (P08, OQ-010 chốt 2026-11-24):** `addTextOverlays` có tham số thứ 4 `w: SegmentWindow` (`phase-08-export-pipeline-core.md:54`, `SegmentWindow` ở `phase-08-segment-export.md:39`) và được gọi 1 lần mỗi cửa sổ (`phase-08-segment-export.md:59`). `planSegments` không cắt trong text overlay hay cue (`:16`) ⇒ mỗi overlay/cue nằm trọn 1 cửa sổ. Thời gian `enable` tính theo giờ cục bộ đoạn (t − `w.startUs`). Input ffconcat phụ đề: 1 input mỗi cửa sổ, `preArgs` `-ss/-t` theo cửa sổ (`:88`).

## Requirements
- Functional: text overlay (nội dung nhiều dòng, font, cỡ `sizeRel`, màu, nền, căn lề, vị trí 0..1, thời gian); SRT UTF-8 ± BOM, UTF-16 BOM, khác → `SRT_ENCODING_UNSUPPORTED`; cue lỗi bỏ qua + cảnh báo số dòng (`SRT_PARSE_ERROR` chỉ khi 0 cue hợp lệ); ms → µs = ms × 1000 (AC-018); sửa/thêm/xoá cue, style chung track, undo (AC-019); export SRT tròn vòng (AC-020); burn-in bật/tắt (AC-021).
- Non-functional: SSIM ≥ 0,95 trên 20 khung (AC-017, AC-021); chữ chỉ xuất hiện trong khoảng đặt; raster cache theo (id, nội dung, style, khung) để preview giữ ≥ 30 fps.

## Interfaces
Consumes: `overlayBitmapsAt`, `OverlayBitmap` (P07); `addTextOverlays(g: GraphBuilder, baseLabel: string, i: ExportCompileInput, w: SegmentWindow): string`, `SegmentWindow`, `ExportInput`, `GraphBuilder`, `ExportCompileInput`, `RasterRef`, `collectExportRasters` (P08); `runGoldenCase`, `evenSampleTimesUs` (P09); `ItemRef` (P05); `projectStore`, `EditCommand`, `InspectorSection`, `ToolbarAction`, `registerHandler`, `isAllowedPath`, `usToFfmpegTime`, `msToUs`, `activeItemsAt` (P01).
Produces:
```ts
// src/renderer/text-rasterizer/rasterize-text.ts
RasterInput = { text: string; style: TextStyle; position: TextOverlay['position']; frameWidth: number; frameHeight: number }
rasterizeText(i: RasterInput): Promise<OverlayBitmap>
rasterToPng(b: OverlayBitmap, frame: { width: number; height: number }, fullFrame: boolean): Promise<Uint8Array>
// src/renderer/text-rasterizer/font-registry.ts
BUNDLED_FONTS: { id: string; family: string; file: string; license: 'OFL-1.1' }[]; ensureFontsLoaded(): Promise<void>
// src/shared/srt/srt.ts
decodeSrtBytes(b: Uint8Array): Result<string>
parseSrt(text: string): { cues: { startUs: number; endUs: number; text: string }[]; warnings: { line: number; reason: string }[] }
serializeSrt(cues: Pick<SubtitleCue, 'startUs' | 'endUs' | 'text'>[]): string
// commands
addTextOverlayCommand(trackId: string, atUs: number): EditCommand; updateTextOverlayCommand(id: string, patch: Partial<TextOverlay>): EditCommand
importCuesCommand(trackId: string, cues: SubtitleCue[]): EditCommand; updateCueCommand(id: string, patch: Partial<SubtitleCue>): EditCommand
addCueCommand(trackId: string, atUs: number): EditCommand; deleteCueCommand(id: string): EditCommand; setSubtitleStyleCommand(trackId: string, s: TextStyle): EditCommand
```

## Related Code Files
- Modify (stub P07/P08/P01): `src/renderer/preview-engine/passes/overlay-pass.ts`, `src/shared/export-compiler/stages/overlay-stage.ts`, `src/renderer/features/export/collect-export-rasters.ts`, `src/main/subtitle/subtitle-ipc.ts`.
- Create: `src/renderer/text-rasterizer/{rasterize-text,font-registry,raster-cache}.ts`, `src/shared/srt/srt.ts`, `src/main/subtitle/subtitle-service.ts`, `src/renderer/features/text/{text-commands.ts,inspector-section.tsx,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `src/renderer/features/subtitles/{subtitle-commands.ts,CueListEditor.tsx,inspector-section.tsx,toolbar-actions.ts,locales/vi.json,locales/en.json}`, `assets/fonts/*.ttf`, `licenses/fonts/*.txt`, `tests/fixtures/srt/{100-cues-2-bad.srt,utf16le-bom.srt,windows-1258.srt}`, `tests/unit/shared/srt/*.test.ts`, `tests/unit/main/subtitle-service.test.ts`, `tests/unit/shared/export-compiler/overlay-stage.test.ts`, `tests/unit/renderer/text/*.test.ts`, `tests/e2e/subtitles/*.spec.ts`, `tests/e2e/text/*.spec.ts`, `tests/golden/text-subtitles.spec.ts`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa.
1. Test `tests/unit/shared/srt/srt.test.ts`: `test_srt_parse_100_cues_2_bad_returns_98_cues_and_2_line_warnings` (AC-018), `test_srt_ms_to_us_is_exact_times_1000`, `test_srt_serialize_then_parse_same_cues` (AC-020), `test_srt_decode_utf16le_bom_ok`, `test_srt_decode_windows1258_returns_SRT_ENCODING_UNSUPPORTED`, `test_srt_overlapping_and_empty_cues_warned`. Chạy `npm run test:unit -- tests/unit/shared/srt`. Expected: FAIL. Viết `srt.ts`. Expected: PASS.
2. `subtitle-service.ts` + `subtitle-ipc.ts` (`subtitle:importSrt`, `subtitle:exportSrt` ghi atomic). Test `tests/unit/main/subtitle-service.test.ts`: `test_importSrt_zero_valid_cues_returns_SRT_PARSE_ERROR`. FAIL → viết → PASS.
3. Test `overlay-stage.test.ts`: `test_overlayStage_text_png_overlay_enable_between_start_end`, `test_overlayStage_subtitles_single_ffconcat_input_with_gap_pngs`, `test_overlayStage_burnSubtitles_false_adds_no_subtitle_input`, `test_overlayStage_enable_times_local_to_window` (overlay 32-34 s, cửa sổ bắt đầu 25 s ⇒ `between(t,7,9)`), `test_overlayStage_subtitle_input_ss_t_match_window`. FAIL → thay thân `addTextOverlays` → PASS.
4. Test `tests/unit/renderer/text/text-commands.test.ts`: `test_addTextOverlay_default_style_bundled_font_2s_duration`, `test_updateCue_text_and_time_then_undo_restores` (AC-019 phần state), `test_importCues_assigns_subtitle_track_id`. FAIL → viết commands → PASS.
5. Font: chép 3 font OFL đã chốt (plan.md Q6) vào `assets/fonts/`, license vào `licenses/fonts/`; `font-registry.ts`. Viết `rasterize-text.ts` (OffscreenCanvas; cỡ px = `sizeRel × frameHeight`; tách dòng `\n` + ngắt từ ở 90% bề rộng; nền, viền theo tỉ lệ `frameHeight/1080`; căn lề; neo `center`/`topLeft`).
6. E2E `tests/e2e/text/rasterizer.spec.ts` (OffscreenCanvas chỉ có trong renderer): `test_rasterizer_vietnamese_diacritics_glyph_bbox_taller_than_ascii` ("Ặ" so "A"), `test_rasterizer_same_input_same_png_bytes`. Chạy `npm run test:e2e -- tests/e2e/text`. Expected: FAIL trước bước 5, PASS sau.
7. Thay thân `overlay-pass.ts` (text + cue đang active, qua raster cache) và `collect-export-rasters.ts` (vẽ ở W×H preset; cue = PNG toàn khung trong suốt; bỏ cue khi `burnSubtitles=false`).
8. UI: toolbar "Thêm chữ", "Import SRT", "Export SRT"; inspector chữ (nội dung, font, cỡ, màu, nền, căn, vị trí, thời gian); `CueListEditor` cho track phụ đề (sửa text/start/end, thêm/xoá, style chung).
9. E2E `tests/e2e/subtitles/subtitles.spec.ts`: `test_cue_edit_text_and_shift_time_preview_shows_new_text_in_new_range_undo_restores` (AC-019), `test_srt_export_then_reimport_same_cue_list` (AC-020 qua UI). Chạy `npm run test:e2e -- tests/e2e/subtitles`. Expected: PASS.
10. Golden `tests/golden/text-subtitles.spec.ts`: `test_golden_vietnamese_text_overlay_1080p_20_frames_ssim_ge_095` (AC-017), `test_golden_text_absent_outside_range_matches_no_text_export_ssim_ge_099` (AC-017 "chỉ trong khoảng"), `test_golden_burnin_on_cue_frames_ssim_ge_095` và `test_golden_burnin_off_matches_no_subtitle_export_ssim_ge_099` (AC-021). Chạy `npm run test:golden -- tests/golden/text-subtitles.spec.ts`. Expected: PASS.

## Todo List
- [ ] SRT parse/serialize/decode · [ ] subtitle IPC · [ ] overlay stage · [ ] commands · [ ] font + rasterizer
- [ ] e2e rasterizer · [ ] overlay pass + rasters · [ ] UI chữ/cue · [ ] e2e AC-019/020 · [ ] golden AC-017/021

## Success Criteria
- `npm run test:unit -- tests/unit/shared/srt`, `npm run test:e2e -- tests/e2e/subtitles tests/e2e/text`, `npm run test:golden -- tests/golden/text-subtitles.spec.ts` PASS; AC-017..AC-021 PASS.

## Risk Assessment
- Khung ffconcat lệch 1 khung ở mép cue → thời lượng mỗi mục làm tròn theo lưới khung (`snapToFrameUs`); golden kiểm khung biên.
- Nhiều cue → nhiều PNG lớn qua IPC → PNG toàn khung trong suốt nén nhỏ; đo với 50 cue trong perf P14.
- Emoji không có trong font đóng gói → vẽ ô thay thế, ghi giới hạn đã biết.
- Input `kind: 'concat'` được main gắn whitelist `concat,mov` (`phase-08-export-pipeline-core.md:82`); ffconcat của PNG có thể cần thêm demuxer ảnh, mà `ALLOWED_FORMAT_WHITELISTS` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:30`) không có `concat,image2` ⇒ test bước 10 sẽ báo `format-not-whitelisted`. Hướng xử lý cần chốt trước bước 3 (câu hỏi Q-R3-1 trong `reports/planner-261124-p08-refresh.md`).

## Security Considerations
- Nội dung chữ/phụ đề là dữ liệu riêng: không ghi vào log. SRT đọc từ path qua `isAllowedPath`.

## Conflict Prevention
- Song song P11/P12: chỉ sửa `overlay-pass.ts`, `overlay-stage.ts`, `collect-export-rasters.ts`, `subtitle-ipc.ts`; không đụng `color-adjust-*`, `transition-*`, `audio-gain-*`.
