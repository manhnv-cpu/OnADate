# Phase 10a — SRT + IPC v4 + overlay dùng chung + đốt chữ khi export (gói A + B)

## Context Links
- Tổng quan + quyết định D1-D5: `phase-10-text-subtitles-shared-rasterizer.md` · bằng chứng code: `reports/planner-261127-p10-refresh.md` §What the code says, §Mismatches
- Chủ sản phẩm duyệt 2026-11-27 (8 câu của report refresh): ADR-005 (a3), contract v4 `dialog:openSubtitle`, OQ-012 → `SRT_ENCODING_UNSUPPORTED`, vị trí phụ đề cố định, chấp nhận `too-many-inputs`
- FR-014..018 · NFR-004 · AC-017, AC-018, AC-020, AC-021 · S-03: `reports/security-auditor-261124-p08-export-audit.md:56-64` · ADR-004 Amendment 2026-11-24 (export theo đoạn)

## Overview
- Priority P0 · Status pending · Effort M (~1 tuần, 1 dev; bất định: chi phí `-loop 1` đo ở bước 8).
- Phía main + shared: đọc/ghi SRT qua hộp thoại mới, hàm khung hiện dùng chung, toạ độ dùng chung, stage export đặt PNG theo thời gian trong từng `SegmentWindow`, main kiểm PNG (đóng S-03). Chạy được end-to-end bằng integration test với PNG fixture, chưa cần font hay UI.

## Key Insights
- D1 (a3): mỗi khoảng hiện của một item trong một cửa sổ = 1 input `image2` `-loop 1 -framerate <fps> -t <dur>` → `trim,setpts,format=yuva420p,setsar` → `concat` với `color=c=black@0:s=<w>x<h>` trước/sau → `overlay=x:y:format=auto`. Không đổi `filter-option-schema.ts`, `export-job-spec.ts`, `ffmpeg-spawn-policy.ts`, build FFmpeg.
- D3: khung k hiện item khi `usToFrame(start) ≤ k < usToFrame(end)`. Không dùng `activeItemsAt` (so µs, `src/shared/project/timeline-index.ts:127-136`). Cue chồng: cue bắt đầu muộn nhất thắng. Dữ liệu giữ µs (AC-018).
- `planSegments` không cắt bên trong chữ/cue (`src/shared/export-compiler/segment-plan.ts:30-31`), cue chạm nhau vẫn cho cắt ở mép chung (`:47-56`).

## Requirements
- Functional: SRT UTF-8 ± BOM, UTF-16 LE/BE có BOM; khác ⇒ `SRT_ENCODING_UNSUPPORTED` (OQ-012 đóng 2026-11-27). Cue lỗi bỏ qua + `warnings[{line, reason}]`, reason ∈ `bad-timestamp|end-not-after-start|empty-text`; 0 cue hợp lệ ⇒ `SRT_PARSE_ERROR`; file > 10 MiB ⇒ `VALIDATION_ERROR` reason `srt-too-large`. Cue đặt ở `SUBTITLE_POSITION` (D5). Burn-off ⇒ không input cue nào.
- Non-functional: graph qua `validateFilterScript`; mỗi file < 200 dòng; chữ/phụ đề không ghi log.

## Interfaces
Consumes (có sẵn): `addTextOverlays(g, baseLabel, i, w: SegmentWindow)` (`src/shared/export-compiler/stages/overlay-stage.ts:7`, giữ chữ ký), `planSegments`, `buildTimelineIndex`, `TimelineIndex`, `usToFrame`, `Fps`, `ProjectV1`, `TextOverlay`, `SubtitleCue`, `ExportRequest`, `Result`, `PathResult`, `Empty`, `resolveAllowed(path, mode)` (`src/main/security/path-guard.ts`), `registerHandler`.
Produces (tên dùng nguyên văn ở 10b, 10c):
```ts
// src/shared/text-overlay/overlay-spans.ts
type OverlaySpan = { kind: 'textOverlay' | 'subtitleCue'; id: string; f0: number; f1: number };
overlaySpansIn(idx: TimelineIndex, fps: Fps, startF: number, endF: number, withCues: boolean): OverlaySpan[] // text theo track.order, cue trên cùng
requiredRasterIds(p: ProjectV1, burnSubtitles: boolean): string[]; hasVisibleText(text: string): boolean
// src/shared/text-overlay/overlay-geometry.ts
SUBTITLE_POSITION = { x: 0.5, y: 0.9, anchor: 'center' }
overlayOriginPx(pos: TextOverlay['position'], size: { width: number; height: number }, frame: { width: number; height: number }): { x: number; y: number } // số chẵn
// src/shared/srt/srt.ts
decodeSrtBytes(b: Uint8Array): Result<string>
parseSrt(text: string): { cues: Pick<SubtitleCue, 'startUs' | 'endUs' | 'text'>[]; warnings: { line: number; reason: string }[] }
serializeSrt(cues: Pick<SubtitleCue, 'startUs' | 'endUs' | 'text'>[]): string
// src/shared/ipc-contract.ts
'dialog:openSubtitle': { req: Empty; res: PathResult } // IPC_CONTRACT_VERSION = 4
// src/main/export/export-raster-check.ts
checkRasters(r: ExportRequest): Result<Record<string, never>> // reason raster-unknown-ref|raster-duplicate|raster-missing|raster-not-png|raster-size-mismatch|raster-too-large
// tests/support/png-fixture.ts
solidPng(width: number, height: number, rgba: [number, number, number, number]): Uint8Array
```
Kênh `subtitle:importSrt` / `subtitle:exportSrt` giữ nguyên chữ ký (`src/shared/ipc-contract.ts:60-61`), 10a cài handler.

## Related Code Files
OWNED (độc quyền; 10b/10c không sửa):
- Modify: `src/shared/export-compiler/stages/overlay-stage.ts` (thân `addTextOverlays`), `src/main/subtitle/subtitle-ipc.ts` (stub P01), `src/main/export/export-service.ts:63-75` (`writeRasters` tuần tự, bỏ `rasters-unsupported`), `src/shared/ipc-contract.ts:10,36-41,93-97`, `src/shared/ipc-schemas.ts`, `src/main/dialog/dialog-ipc.ts`, `src/main/dialog/allowed-extensions.ts`, `tests/unit/main/export/export-service-rasters.test.ts`, `tests/unit/shared/ipc-contract.test.ts`, `tests/integration/export/export-harness.ts` (option `rasters`, `burnSubtitles`).
- Create: `src/shared/srt/srt.ts`, `src/shared/text-overlay/overlay-spans.ts`, `src/shared/text-overlay/overlay-geometry.ts`, `src/main/subtitle/subtitle-service.ts`, `src/main/export/export-raster-check.ts`, `tests/support/png-fixture.ts`, `tests/fixtures/srt/{100-cues-2-bad,utf16le-bom,windows-1258}.srt`, `tests/unit/shared/srt/srt.test.ts`, `tests/unit/main/subtitle/subtitle-service.test.ts`, `tests/unit/main/dialog/open-subtitle-dialog.test.ts`, `tests/unit/shared/text-overlay/{overlay-spans,overlay-geometry}.test.ts`, `tests/unit/shared/export-compiler/overlay-stage.test.ts`, `tests/unit/main/export/export-raster-check.test.ts`, `tests/integration/export/text-overlay-burn.test.ts`.
- Không sửa: `filter-option-schema.ts`, `video-clip-chain.ts`, `export-job-spec.ts`, `ffmpeg-spawn-policy.ts`, `tests/golden/**`.

## Implementation Steps
Lệnh: unit `npm run test:unit -- <path>` · integration `npm run test:integration -- <path>`. Mỗi bước: test → `Expected: FAIL (<lý do>)` → sửa → `Expected: PASS`.

0. Điều kiện vào: ADR-005 đã ghi Accepted trong `docs/ARCHITECTURE_DECISIONS.md` (docs-manager, theo text ở report refresh). Kiểm: `rg -n "ADR-005" docs/ARCHITECTURE_DECISIONS.md` thấy "Accepted". Chưa có ⇒ dừng, báo PM (CLAUDE.md §6).

**A. SRT + IPC**
1. Tạo 3 fixture SRT (100 cue, dòng lỗi ở 2 cue; UTF-16 LE BOM; Windows-1258). `tests/unit/shared/srt/srt.test.ts`: `test_srt_parse_100_cues_2_bad_returns_98_cues_and_2_line_warnings`, `test_srt_ms_to_us_is_exact_times_1000`, `test_srt_serialize_then_parse_same_cues`, `test_srt_decode_utf16le_bom_ok`, `test_srt_decode_windows1258_returns_SRT_ENCODING_UNSUPPORTED`. `npm run test:unit -- tests/unit/shared/srt` → FAIL (chưa có module) → viết `srt.ts` → PASS.
2. `tests/unit/main/subtitle/subtitle-service.test.ts`: `test_subtitleService_import_zero_valid_cues_returns_SRT_PARSE_ERROR`, `test_subtitleService_import_over_10MiB_returns_srt_too_large`, `test_subtitleService_import_ungranted_path_refused`, `test_subtitleService_import_assigns_fresh_uuid_and_empty_trackId`, `test_subtitleService_export_writes_atomically_to_granted_path_only`. FAIL → `subtitle-service.ts` (đọc qua `resolveAllowed(path,'read')`, ghi qua `resolveAllowed(path,'write')` + tmp + rename) + 2 handler trong `subtitle-ipc.ts` → PASS.
3. `tests/unit/main/dialog/open-subtitle-dialog.test.ts`: `test_dialogIpc_openSubtitle_grants_read_only_to_srt_file`; trong `ipc-contract.test.ts`: `test_ipcContract_version_is_4_and_openSubtitle_req_empty`. FAIL → `SUBTITLE_EXTENSIONS = ['srt']` trong `allowed-extensions.ts`, handler theo mẫu `dialog:openProject` (`dialog-ipc.ts:55-61`), kênh + schema + `IPC_CONTRACT_VERSION = 4` → PASS. Chạy `npm run test:unit -- tests/unit/shared tests/unit/main/dialog` → PASS.

**B. Dùng chung + export + main**
4. `tests/unit/shared/text-overlay/overlay-spans.test.ts`: `test_overlaySpans_offgrid_cue_edges_round_like_usToFrame`, `test_overlaySpans_overlapping_cues_latest_start_wins_every_frame` (so `activeItemsAt` ở mọi khung đúng lưới), `test_overlaySpans_hidden_track_and_blank_text_excluded`, `test_overlaySpans_clamped_to_window`, `test_requiredRasterIds_burn_off_lists_no_cue`. FAIL → viết → PASS.
5. `tests/unit/shared/text-overlay/overlay-geometry.test.ts`: `test_overlayOrigin_center_anchor_returns_even_pixels`, `test_overlayOrigin_same_relative_place_at_720p_and_1080p`. FAIL → viết → PASS.
6. `tests/unit/shared/export-compiler/overlay-stage.test.ts`: `test_overlayStage_text_in_window_adds_one_image_input_with_loop_framerate_t`, `test_overlayStage_pre_gap_frames_local_to_window` (overlay 32-34 s, cửa sổ từ 25 s, 30 fps ⇒ gap 210 khung, PNG 60 khung), `test_overlayStage_graph_passes_validateFilterScript`, `test_overlayStage_burn_false_adds_no_cue_input`, `test_overlayStage_draw_order_text_by_track_then_cue`, `test_overlayStage_missing_raster_throws_raster_missing`. FAIL → thân `addTextOverlays` (dùng `overlaySpansIn` + `overlayOriginPx`) → PASS; `npm run test:unit -- tests/unit/shared/export-compiler` → PASS.
7. `tests/support/png-fixture.ts` (`node:zlib`, không dependency mới). `tests/unit/main/export/export-raster-check.test.ts`: `test_checkRasters_unknown_ref_refused`, `test_checkRasters_duplicate_ref_refused`, `test_checkRasters_missing_required_ref_refused`, `test_checkRasters_cue_raster_with_burn_off_refused`, `test_checkRasters_not_png_refused`, `test_checkRasters_ihdr_size_mismatch_refused`, `test_checkRasters_over_preset_size_or_8MiB_refused`, `test_checkRasters_total_over_256MiB_refused`; `export-service-rasters.test.ts`: ca đầu đổi kỳ vọng sang `raster-unknown-ref`, thêm `test_exportService_valid_rasters_written_one_at_a_time_then_job_starts`. FAIL → `export-raster-check.ts`, `export-service.ts:74-75` gọi `checkRasters`, `writeRasters` ghi tuần tự `wx` 0600 → PASS. `npm run test:unit -- tests/unit/main/export` → PASS.
8. `export-harness.ts` nhận `rasters`, `burnSubtitles`. `tests/integration/export/text-overlay-burn.test.ts` (ffmpeg thật, PNG từ `solidPng`): `test_export_text_png_visible_only_inside_its_frames`, `test_export_cues_on_both_sides_of_a_segment_cut` (`segmentRule` nhỏ). Ghi vào report thời gian export cùng project có/không chữ. `npm run test:integration -- tests/integration/export/text-overlay-burn.test.ts` → PASS; `npm run test:integration -- tests/integration/export` → PASS (không hồi quy P08).
9. Cổng cuối 10a: `npm run lint`, `npm run typecheck`, `npm run test:unit` rc 0.

## Todo List
- [x] 0 điều kiện ADR-005 · [x] A1-3 · [x] B4-8 · [x] 9 cổng cuối

## Success Criteria
- AC-018, AC-020 (phần dữ liệu): bước 1 PASS (98 cue, 2 cảnh báo có số dòng, ms×1000 đúng, serialize→parse giữ nguyên).
- AC-017, AC-021 (phần export): bước 6, 8 PASS; chữ chỉ xuất hiện trong đúng khung của nó, cue đúng ở hai phía mối cắt đoạn.
- S-03 đóng: bước 7 PASS, không còn chuỗi `rasters-unsupported` trong `src/` (`rg -n "rasters-unsupported" src` rỗng).
- Bước 9 rc 0.

## Risk Assessment
- `-loop 1` giải mã PNG mỗi khung: thời gian export có chữ tăng > 10% so không chữ (bước 8) ⇒ báo PM để hỏi chủ về filter `loop` (build lại FFmpeg); không tự đổi build.
- Input tính vào trần 64/đoạn: SRT dày + nhiều clip ⇒ `too-many-inputs` (chủ chấp nhận cho MVP 2026-11-27).
- Thay chữ ký `addTextOverlays` làm vỡ `video-clip-chain.ts:73` ⇒ giữ nguyên chữ ký, chỉ đổi thân.

## Security Considerations
- SRT đọc chỉ qua grant của `dialog:openSubtitle` (`resolveAllowed(..., 'read')`); ghi chỉ vào path từ `dialog:saveExport` `ext: 'srt'`. Không ghi nội dung chữ/cue vào log.
- Raster: id ∈ `requiredRasterIds`, không trùng, không thiếu, chữ ký PNG + IHDR khớp kích thước khai, ≤ kích thước preset, ≤ 8 MiB/ảnh, ≤ 256 MiB tổng, ghi tuần tự `wx` 0600. Sau 10a: security-auditor xem lại `checkRasters` + contract v4.

## Conflict Prevention
- 10b chạy sau 10a cho bước 11+; 10b bước 9-10 (font, rasterizer) không chung file với 10a, có thể chạy song song. P11/P12 không sở hữu file nào ở trên.

## Rollback
- Revert commit 10a. `IPC_CONTRACT_VERSION` về 3, mất `dialog:openSubtitle`; export có raster lại bị từ chối `rasters-unsupported`. Kiểm sau revert: `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts tests/unit/main/export` → PASS.
- Dữ liệu: không migration; project có chữ/cue vẫn hợp lệ schema v1. File SRT người dùng đã export giữ nguyên trên đĩa.

## Next Steps
- 10b (rasterizer, preview, UI) dùng `overlaySpansIn`, `overlayOriginPx`, `requiredRasterIds`, `dialog:openSubtitle`.
