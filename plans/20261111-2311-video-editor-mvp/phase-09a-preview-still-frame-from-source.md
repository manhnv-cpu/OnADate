# Phase 09a — Khung dừng/chụp preview đọc từ media gốc qua chuỗi lọc của export (T-011, phương án A2)

> **Đã duyệt 2026-11-26.** Chủ sản phẩm duyệt phương án A2, ADR-004 Amendment 2026-11-26 (Accepted, văn bản ở `reports/planner-261126-t011-preview-export-1080p.md` §5) và phase này. Ticket dev: T-055.

## Context Links
- Đề xuất + so sánh A1/A2 + nháp ADR: `reports/planner-261126-t011-preview-export-1080p.md`
- ADR-001 điều kiện 1 (`docs/ARCHITECTURE_DECISIONS.md:29`), ADR-004 (`:73-85`) · NFR-004, quy ước SSIM (`requirements/ACCEPTANCE_CRITERIA.md:9`), AC-015/016 (`:30-31`)
- Spike E3: `reports/fullstack-developer-261113-spike-wave3-e3-e5.md:57-60` · P09 bước 5, 7, 8 · `PROJECT_STATUS.md:152,166`

## Overview
- Priority P0 (chặn P09 bước 7, P10, P12) · Status pending · Effort M-L (ước lượng 3-4 ngày, 1 dev; bất định lớn nhất: độ trễ giải mã 1 khung HEVC 4K).
- Phát lại giữ proxy 720p. Khi **tạm dừng** (sau debounce) và khi **chụp**, mỗi lớp video lấy 1 khung RGBA từ **media gốc**: main chạy ffmpeg với **đúng chuỗi seek + `fps` + `trim` + `scale` + `pad` của export** ở kích thước đích; WebGL vẽ 1:1 ⇒ hai phía co ảnh cùng bộ lọc (swscale) từ cùng khung nguồn.

## Key Insights
- Hiện trạng + số spike: xem báo cáo T-011 §1. `clipSourceChain` là nguồn sự thật duy nhất của seek/scale cho cả export lẫn khung gốc.
- Chỉ các preset 1920×1080, 1280×720, 1080×1920 (`src/shared/export-presets.ts:13-17`); project chỉ 1920×1080 hoặc 1080×1920 (`src/shared/project/project-types.ts:16-17`) ⇒ khung dừng trên màn hình giải mã ở kích thước project = preset 1080p ⇒ chụp golden 1080p trúng cache, không spawn thêm.
- Schema filter chỉ cho `format=yuv420p|yuva420p` (`src/shared/export-compiler/filter-option-schema.ts:16`) ⇒ đổi sang RGBA bằng tham số output `-pix_fmt rgba`, không thêm filter vào graph.
- `runProcess` hiện chỉ gom stdout dạng chuỗi (`src/main/ffmpeg/run-process.ts:76-78`) ⇒ cần tuỳ chọn gom nhị phân.
- Beto-media chỉ phục vụ thư mục derived (`src/main/media/media-protocol-handler.ts:73`) ⇒ khung gốc đi qua IPC (bản sao 8,3 MB/khung, đo ở bước 6/9).

## Requirements
- F1 Khung chụp `captureFrame(us, W, H)` của mỗi lớp video = khung ffmpeg giải mã từ gốc bằng chuỗi export ở W×H; lỗi lấy khung ⇒ chụp throw `PREVIEW_STILL_FAILED` (không lùi về proxy: lùi sẽ che R-001). Nguồn: ADR-001 đk 1.
- F2 Tạm dừng trên màn hình: vẽ proxy ngay (đường seek P07 không đổi), sau debounce `STILL_DEBOUNCE_MS` thay bằng khung gốc ở kích thước project; lỗi ⇒ giữ proxy, đếm `stillErrors` trong `getPreviewDebug`.
- F3 Đang phát: không yêu cầu khung gốc; bấm phát huỷ yêu cầu đang chờ.
- F4 Main: tối đa 1 tiến trình khung gốc; yêu cầu mới huỷ cái đang chạy (`JOB_CANCELLED`); `will-quit` huỷ nó.
- NF1 AC-015/016 (M2) vẫn đạt; báo số cạnh P07 (29,95 fps, p95 32 ms, `PROJECT_STATUS.md:173`).
- NF2 Bộ nhớ renderer: ≤ `STILL_CACHE_CAP` = 4 khung (≤ 4 × 8.294.400 B); main: 1 ffmpeg cùng lúc.
- NF3 Không đổi graph export (kiểm bằng test đặc tả ở bước 1).

## Interfaces
Consumes (đã có): `clipOnFrameGrid` (`frame-grid.ts:17`), `validateFilterScript`, `resolveAllowed` (`src/main/security/path-guard.ts`), `runProcess`, `installCancelOnQuit` (`src/main/jobs/cancel-on-quit.ts:14`), `setupExportHarness`, `frameCodes` (`tests/integration/export/export-harness.ts:32,93`), `capture`, `decodeCapturedCode` (`tests/e2e/preview/preview-helpers.ts:63,79`).

Produces:
```ts
// src/shared/export-compiler/clip-source-chain.ts
clipSourceChain(p: { inUs: number; frames: number; fps: Fps; width: number; height: number; pix: 'yuv420p' | 'yuva420p' }): { preArgs: string[]; filters: string[] }
// src/shared/export-compiler/still-frame-pass.ts
STILL_MAX_PIXELS = 1920 * 1080
stillSourceUs(clip: Clip, timelineFrame: number, fps: Fps): number | null
buildStillFramePass(i: { path: string; sourceUs: number; fps: Fps; width: number; height: number }): { inputs: ExportInput[]; filterGraph: string; outputArgs: string[] }
// src/shared/ipc-contract.ts (IPC_CONTRACT_VERSION 2 -> 3)
'media:stillFrame': { req: { asset: MediaAsset; sourceUs: number; fps: Fps; width: number; height: number }; res: { width: number; height: number; rgba: Uint8Array } }
// src/main/media/still-frame-service.ts
createStillFrameService(deps: { binPath(): string }): { render(req): Promise<Result<res>>; cancelAll(): Promise<void>; runs(): number }
// main test hook 'stillFrameCount' -> runs()
// src/main/ffmpeg/run-process.ts
RunProcessOptions.collectStdoutBinaryBytes?: number   // ProcessOutcome 'ok' thêm bytes?: Buffer
// src/renderer/preview-engine
type FetchStill = (req: IpcChannels['media:stillFrame']['req']) => Promise<ImageBitmap>
PreviewEngineOptions.fetchStill?: FetchStill
GlLayer.still?: ImageBitmap
createStillFrames(deps: { fetch: FetchStill; debounceMs: number; cap: number })
```

## Related Code Files
OWNED:
- Create: `src/shared/export-compiler/clip-source-chain.ts`, `src/shared/export-compiler/still-frame-pass.ts`, `src/main/media/still-frame-service.ts`, `src/renderer/preview-engine/still-frames.ts`; tests `tests/unit/shared/export-compiler/clip-source-chain.test.ts`, `tests/unit/shared/export-compiler/still-frame-pass.test.ts`, `tests/unit/main/media/still-frame-service.test.ts`, `tests/unit/renderer/preview/still-frames.test.ts`, `tests/integration/media/still-frame.test.ts`, `tests/e2e/preview/still-frame.spec.ts`.
- Modify: `src/shared/export-compiler/video-clip-chain.ts:66-75` (gọi `clipSourceChain`) · `src/main/export/export-job-spec.ts:20` (export `inputArgs`) · `src/main/ffmpeg/run-process.ts:13-31,72-79,102` · `src/shared/ipc-contract.ts:10,55,94` · `src/shared/ipc-schemas.ts:66` · `src/main/media/media-ipc.ts:15-24` · `src/renderer/preview-engine/engine-types.ts:14-19` · `gl-compositor.ts:11-22,136-148` · `layers.ts:32-43` · `frame-renderer.ts:39-73` · `preview-engine.ts:28-54` · `src/renderer/features/preview/use-preview-engine.ts:20` · `docs/API_CONTRACT.md` (version + 1 dòng Changelog) · tests `tests/unit/main/jobs/fake-ffmpeg.mjs` (mode `stdout-bytes`), `tests/unit/main/jobs/run-process.test.ts`, `tests/unit/shared/ipc-contract.test.ts`, `tests/unit/renderer/preview/{gl-compositor,frame-renderer}.test.ts`.
- Không đụng: `tests/golden/**`, `tests/unit/golden/**`, `tests/integration/golden/**`, `tests/e2e/integration/**`, `tsconfig.node.json` (P09) · `src/main/index.ts` (T-049) · `src/main/export/export-service.ts` (T-054) · `src/main/cache/**`, `src/main/media/derived-*.ts` (proxy giữ nguyên) · `tests/perf/**` (chỉ chạy).

## Implementation Steps
Lệnh chạy Electron luôn qua khoá `out/` (`npm run e2e:locked`, `npm run perf:locked`). Cần `vendor/ffmpeg/bin/ffmpeg` + `tests/fixtures/media/generated/`.
0. Cổng: `rg -n "T-011" PROJECT_STATUS.md`. Expected: dòng ghi chủ duyệt ADR-004 amendment + phase 09a. Thiếu ⇒ dừng.
1. Test đặc tả `clip-source-chain.test.ts`: `test_exportCompiler_two_track_segment_graph_unchanged_by_refactor` (project 2 track `makeProject/makeClip`, `segments[0].filterGraph` = chuỗi chép từ code hiện tại). `npm run test:unit -- tests/unit/shared/export-compiler/clip-source-chain.test.ts`. Expected: PASS (ghi lại trước khi sửa). Thêm `test_clipSourceChain_one_frame_seeks_half_frame_early_and_trims_one_frame`. Expected: FAIL (chưa có module). Tách dòng `video-clip-chain.ts:66-75` thành `clipSourceChain`, `buildSegmentPass` gọi nó. Expected: cả hai PASS; `npm run test:unit -- tests/unit/shared/export-compiler` PASS.
2. `still-frame-pass.test.ts`: `test_stillSourceUs_frame_inside_clip_equals_export_piece_inUs`, `test_stillSourceUs_frame_outside_clip_returns_null`, `test_buildStillFramePass_graph_passes_validateFilterScript`, `test_buildStillFramePass_outputs_one_rgba_frame_to_pipe` (`-frames:v 1 -f rawvideo -pix_fmt rgba pipe:1`), `test_buildStillFramePass_scale_pad_filters_equal_export_piece_filters`. Expected: FAIL. Viết `still-frame-pass.ts` dùng `clipOnFrameGrid` + `clipSourceChain`. Expected: PASS.
3. `fake-ffmpeg.mjs` thêm mode `stdout-bytes --bytes=<n>`. `run-process.test.ts`: `test_runProcess_binary_stdout_returns_exact_bytes`, `test_runProcess_binary_stdout_over_cap_cancels`. `npm run test:unit -- tests/unit/main/jobs`. Expected: FAIL → thêm `collectStdoutBinaryBytes` → PASS (các test cũ không đổi).
4. `ipc-contract.test.ts`: `test_ipcContract_version_3_lists_media_stillFrame`, `test_ipcSchema_stillFrame_rejects_extra_property`. Expected: FAIL → sửa `ipc-contract.ts`, `ipc-schemas.ts`, dòng Changelog `docs/API_CONTRACT.md`. `npm run typecheck` rc 0; PASS.
5. `still-frame-service.test.ts` (bin giả `tests/unit/main/jobs/fake-bin.ts`): `test_stillFrame_ungranted_asset_returns_media_not_found_not_granted`, `test_stillFrame_odd_or_oversized_size_returns_validation_error`, `test_stillFrame_source_time_past_duration_returns_validation_error`, `test_stillFrame_new_request_cancels_running_one_with_job_cancelled`, `test_stillFrame_short_stdout_returns_ffmpeg_exit_nonzero`. Expected: FAIL → viết service (đường dẫn chỉ từ `resolveAllowed(asset.originalPath,'read')`, mẫu `src/main/export/export-service.ts:47-62`; argv = `inputArgs` + `-filter_complex` + outputArgs; `STILL_TIMEOUT_MS`); đăng ký handler, hook `stillFrameCount`, `installCancelOnQuit(app, service, log)` trong `media-ipc.ts`. Expected: PASS.
6. Tích hợp FFmpeg thật `tests/integration/media/still-frame.test.ts`: `test_stillFrame_1080p_h264_frame_codes_equal_export_20_of_20` và `test_stillFrame_4k_hevc_vfr_frame_codes_equal_export_and_ssim_ge_095` (export 1 clip qua `setupExportHarness().run`, preset 1080p; 20 khung k rải đều; so mã khung bằng `frameCodes`; SSIM khung gốc RGBA vs khung export bằng `ffmpeg -lavfi ssim`; ghi p50/p95 thời gian mỗi khung vào báo cáo; mỗi khung < 5 s để bắt treo). `npm run test:integration -- tests/integration/media/still-frame.test.ts`. Expected: PASS. SSIM < 0,95 ⇒ dừng, báo planner (giả thuyết A2 sai), không hạ ngưỡng.
7. `still-frames.test.ts`: `test_stillFrames_scrub_within_debounce_fetches_once`, `test_stillFrames_cache_hit_does_not_fetch`, `test_stillFrames_play_cancels_pending_and_ignores_late_result`, `test_stillFrames_over_cap_evicts_and_closes_bitmap`. Expected: FAIL → viết `still-frames.ts`. PASS.
8. `gl-compositor.test.ts`: `test_glCompositor_layer_with_still_draws_full_frame_quad_from_still_texture`; `frame-renderer.test.ts`: `test_frameRenderer_capture_uses_still_at_capture_size_for_every_layer`, `test_frameRenderer_capture_still_failure_throws_preview_still_failed`, `test_frameRenderer_draw_while_playing_requests_no_still`. Expected: FAIL → sửa `engine-types.ts`, `gl-compositor.ts` (still: texture LRU sẵn có của overlay, `premultiply=false`, quad 0,0,W,H, kind 0), `layers.ts`, `frame-renderer.ts`, `preview-engine.ts` (khung đến ⇒ `controller.refresh()` nếu vẫn dừng). PASS. Không có `fetchStill` ⇒ hành vi như cũ (test P07 hiện có vẫn PASS).
9. Nối dây `use-preview-engine.ts`: `fetchStill` = `api.invoke('media:stillFrame')` → `createImageBitmap(new ImageData(...), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })`. E2E `tests/e2e/preview/still-frame.spec.ts`: `test_preview_capture_1080p_of_4k_clip_shows_target_frame_code_from_still` (`decodeCapturedCode` = k; `stillFrameCount` tăng). `npm run e2e:locked -- tests/e2e/preview tests/e2e/media/quit-kills-children.spec.ts`. Expected: PASS.
10. Hồi quy hiệu năng M2: `npm run perf:locked -- tests/perf/preview-playback.spec.ts`. Expected: PASS; ghi fps/drop/seek p95 cạnh số P07. Seek p95 > 64 ms (2× P07, ngưỡng tự đặt) ⇒ báo `debugger` trước khi đóng.
11. Golden (khi P09 bước 1-3 đã có): `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/baseline-cuts.spec.ts` và `.../harness-self-check.spec.ts`. Expected: PASS, min ≥ 0,95; ghi min/mean. Chỉ chạy, không sửa file P09.
12. Hoàn tất: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration -- tests/integration/media tests/integration/export`, `npm run gate:release` đều rc 0.

## Todo List
- [ ] bước 0 · [ ] 1 · [ ] 2 · [ ] 3 · [ ] 4 · [ ] 5 · [ ] 6 · [ ] 7 · [ ] 8 · [ ] 9 · [ ] 10 · [ ] 11 · [ ] 12

## Success Criteria
| Tiêu chí | Bước | Kiểm chứng |
|---|---|---|
| S-1 (derived) graph export không đổi | 1 | test đặc tả PASS |
| S-2 (derived) khung gốc đúng khung export | 6, 9 | mã khung 20/20 + e2e mã khung |
| S-3 (derived) SSIM khung gốc vs export ≥ 0,95 không cần Electron | 6 | `npm run test:integration -- tests/integration/media/still-frame.test.ts` rc 0 |
| NFR-004 ca nền 1080p ≥ 0,95 | 11 | lệnh golden `baseline-cuts.spec.ts` rc 0 |
| AC-015/016 không hồi quy (M2) | 10 | `npm run perf:locked -- tests/perf/preview-playback.spec.ts` rc 0 + số |
| Không lộ hook, tiến trình chết khi quit | 9, 12 | `quit-kills-children.spec.ts` PASS; `npm run gate:release` rc 0 |
Số M2 ở bảng trên là số máy chuẩn (Apple M2 16 GB, `PROJECT_STATUS.md` Owner decisions 2026-11-27); không còn phiên đo riêng trên máy khác ở P09 bước 8 / T-025.

## Risk Assessment
- Độ trễ khung gốc HEVC 4K phụ thuộc GOP nguồn (ước lượng 0,2-1 s M2, chưa đo). Giảm: debounce + proxy hiện ngay; bước 6 ghi p95; quá 2 s ⇒ thử `-hwaccel videotoolbox` chỉ khi SSIM bước 6 vẫn ≥ 0,95 (bộ giải mã khác export).
- Màu: khung gốc đổi YUV→RGB bằng swscale, proxy bằng Chromium ⇒ có thể "nháy" nhẹ khi thay khung. Golden không bị ảnh hưởng (trích khung export cũng qua swscale). Nguồn không gắn tag màu: chưa kiểm.
- P09 bước 5 (`spawnCount` sau − trước = 0 khi mở lại) sẽ đỏ vì khung dừng spawn ffmpeg ⇒ cần sửa 1 dòng ở P09 (trừ `stillFrameCount`); file đó thuộc P09, phase này không sửa.

## Security Considerations
- Renderer chỉ gửi số + `MediaAsset`; main lấy đường dẫn bằng `resolveAllowed(...,'read')`, không bao giờ từ renderer; graph dựng từ số, qua `validateFilterScript`; argv qua spawn policy; log chỉ mã lỗi. Cần security-auditor xem kênh IPC mới (đọc media gốc theo yêu cầu renderer).

## Conflict Prevention
- Song song được với P09 bước 1-6 (không chung file); chung `out/` ⇒ qua khoá.

## Rollback
- Tắt tính năng: bỏ `fetchStill` ở `use-preview-engine.ts:20` ⇒ preview về proxy-only; `npm run e2e:locked -- tests/e2e/preview` PASS. Gỡ hẳn: xoá 4 file mới + test, hoàn nguyên các file sửa, `IPC_CONTRACT_VERSION` về 2. Không có schema, dữ liệu, cache mới (khung chỉ nằm trong RAM).

## Next Steps
- P09 bước 7-8, P10/P12 golden. docs-manager sửa `docs/TECHNICAL_DESIGN.md`, ADR sau khi chủ duyệt.
