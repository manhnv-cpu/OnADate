# Phase 09 — Golden SSIM harness (preview vs export) + e2e liên phase

## Context Links
- NFR-004, AC-010, quy ước SSIM (`requirements/ACCEPTANCE_CRITERIA.md:9`) · R-001 · ADR-001 điều kiện 1, 6 và ADR-004 (`docs/ARCHITECTURE_DECISIONS.md:28-34`, `:73-85`)
- Spike E3: `reports/fullstack-developer-261113-spike-wave3-e3-e5.md` §E3, rulings dòng 90-92
- P08: `reports/fullstack-developer-261124-p08-export.md`, `reports/tester-261124-t046-p08-verify.md`, `reports/project-manager-261126-p08-reconcile.md`
- `PROJECT_STATUS.md` T-025, T-011, T-036, T-050, T-053 · `reports/planner-261126-p09-refresh.md`

## Overview
- Priority P0 · Status pending · Effort S (~3 ngày, 1 dev) cho bước 1-6 và 8; bước 7 (ca nền ≥ 0,95) phụ thuộc T-011, không nằm trong ước lượng.
- **Cổng bắt đầu:** không viết code P09 trước khi (1) T-025 có số M1 8 GB của `tests/perf/preview-playback.spec.ts` (AC-015/016) và (2) chủ sản phẩm duyệt bắt đầu P09. Bước 7 còn cần (3) quyết định + bản sửa T-011.
- Harness dùng chung: import fixture → nạp project → chụp preview ở kích thước preset → export qua dialog → trích đúng khung → SSIM. Kèm 2 e2e liên phase: AC-010 (hiển thị + cache) và luồng import → thả lên timeline → export.

## Key Insights
- **Ca nền 1080p gần như chắc FAIL với code hiện tại.** Preview chụp từ proxy 720p (`src/main/media/derived-jobs.ts:12`) phóng bằng `LINEAR` (`src/renderer/preview-engine/gl-textures.ts:33-34`); export đọc gốc, `scale` bicubic mặc định (`src/shared/export-compiler/video-clip-chain.ts:72`). Spike E3 cùng cấu hình: min 0,8198; proxy 1080p: 0,9338. ADR-001 điều kiện 1 chưa làm: T-011 vẫn BACKLOG.
- Ca 720p trên nguồn 1080p tránh lỗi đó (hai phía cùng co bằng swscale, GL vẽ 1:1) → dùng tự kiểm harness, độc lập T-011.
- Trích khung: `-ss` đặt **trước** `-i` tại `frameToUs(k) − 1000` µs, `-frames:v 1`; spike chứng minh trùng từng byte với `select=eq(n\,k)` 20/20. Thời điểm mẫu là **đầu khung** `frameToUs(k, fps)` (preview tại thời điểm đó vẽ khung k: `tests/e2e/preview/playback.spec.ts:100-101`); không dùng giữa khung vì `usToFrame` làm tròn (`src/shared/time.ts:21-23`).
- Asset phải import qua media bin (cấp quyền đọc); `loadProject` với đường dẫn tuỳ ý bị export từ chối.
- Code dùng Node API để ở `tests/golden/**`, không ở `tests/support/**` (`tsconfig.web.json` include nó không có kiểu node; bài học P08).

## Requirements
- Functional: `runGoldenCase` trả SSIM từng khung + min; mặc định 20 khung, ngưỡng 0,95 (NFR-004); chụp ở W×H của preset (`EXPORT_PRESETS`, `src/shared/export-presets.ts:14-16`); cặp ảnh trượt ngưỡng lưu ở `test-results/golden/<case>/`.
- Functional (AC-010): clip vừa import, thả lên timeline → `.timeline-thumb` và `.timeline-wave` có pixel; mở lại project → `spawnCount` không tăng.
- Non-functional: 1 ca golden ≤ 3 phút trên M1 8 GB (bước 8); tự dọn thư mục tạm và file export (test-standards).

## Interfaces
Consumes (đều đã có trong code):
- Hooks: `capturePreviewFrame(us, width, height) → Promise<string>` (PNG data URL, `src/renderer/features/preview/test-hooks.ts:15`), `getProjectState`, `loadProject` (`src/renderer/main.tsx:11-12`), main `spawnCount` (`src/main/jobs/jobs-ipc.ts:20`).
- `tests/e2e/support/launch-app.ts`: `launchApp`, `closeApp`, `stubDialog` · `tests/e2e/support/media-import.ts`: `importFixtures`, `loadCleanProject` · `tests/e2e/preview/preview-helpers.ts`: `importWithProxies`, `loadComposition`, `capture`, `decodeCapturedCode` · `tests/e2e/export/export-helpers.ts`: `outputFolder`, `startExport` · `tests/e2e/project/project-helpers.ts`: `relaunch`, `saveViaToolbar` · `tests/support/project-builder.ts`: `makeProject`, `makeClip`, `makeTrack` · `src/shared/time.ts`: `frameToUs`, `usToFrame`, `usToFfmpegTime` · `src/shared/dnd-mime.ts`: `ASSET_DRAG_MIME`.
- UI export (P08): nút "Xuất video", radio `export-preset` nhãn chứa `${width}x${height}`, checkbox "Ghi phụ đề vào video", testid `export-start`, `export-done`, `export-error`.

Produces (P10, P12, P14 dùng; giữ nguyên chính tả):
```ts
// tests/golden/golden-frames.ts (Node thuần + ffmpeg; không Playwright)
parseSsimAll(stderr: string): number                       // số sau "All:"; không có thì throw
evenSampleTimesUs(durationUs: number, count: number, fps: 30 | 60): number[] // frameToUs(k) rải đều, bỏ khung đầu và cuối
extractFrame(videoPath: string, tUs: number, fps: 30 | 60, outPng: string): Promise<void>
ssimOf(pngA: string, pngB: string): Promise<number>
probeDurationUs(videoPath: string): Promise<number>
// tests/golden/golden-harness.ts (Playwright _electron)
GoldenCase = { name: string; fixtures: string[]; build: (assets: Map<string, MediaAsset>) => Partial<ProjectV1>; presetId: ExportPresetId; sampleTimesUs?: number[]; burnSubtitles?: boolean; minSsim?: number; keepArtifacts?: boolean }
GoldenResult = { ssims: { tUs: number; ssim: number }[]; min: number; exportDurationUs: number; artifactsDir: string | null }
runGoldenCase(c: GoldenCase): Promise<GoldenResult>
```
Khác bản cũ: `project` → `fixtures` + `build` (cần import thật); `exportPath` → `exportDurationUs` (harness tự xoá file; P12 AC-027 cần thời lượng); thêm `keepArtifacts`, `fps`.

## Related Code Files
OWNED (độc quyền của dev P09):
- Create: `tests/golden/golden-frames.ts`, `tests/golden/golden-harness.ts`, `tests/golden/harness-self-check.spec.ts`, `tests/golden/baseline-cuts.spec.ts`, `tests/unit/golden/golden-frames.test.ts`, `tests/integration/golden/golden-frames.test.ts`, `tests/e2e/integration/thumbnails-waveform.spec.ts`, `tests/e2e/integration/import-place-export.spec.ts`.
- Modify: `tsconfig.node.json:7-20` thêm 1 dòng `"tests/unit/golden/**/*"` vào `include`.
- Chỉ đọc: `src/**`, `tests/e2e/{support,preview,export,project,timeline}/**`, `tests/support/**`, `package.json`, `playwright.config.ts`, `vitest.config.mts`, `.github/**`.
- Không đụng: 8 file của lô T-050/T-053 (`cache-manager.ts`, `export-tmp-sweep.ts`, `export-cache-clear`, `part-file-safety`, `export-publish`, `export-service-temp-files`, `run-job-steps-verify`, `cache-manager` test), `src/main/index.ts` (T-049), `tests/perf/**` (T-025).

## Implementation Steps
Mọi lần chạy Electron đi qua khoá `out/`: `npm run e2e:locked -- <path>` và `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- <path>` (`golden:locked` chưa có, T-036). Cần sẵn `vendor/ffmpeg/bin/ffmpeg` và `tests/fixtures/media/generated/` (`npm run ffmpeg:build`, `npm run fixtures:gen`).
0. Cổng: `rg -n "T-025|T-011" PROJECT_STATUS.md`. Expected: T-025 DONE có số M1 cho `preview-playback.spec.ts` và dòng chủ sản phẩm duyệt P09. Thiếu → dừng, báo PM.
1. Thêm dòng include vào `tsconfig.node.json`. Test `tests/unit/golden/golden-frames.test.ts`: `test_golden_parseSsimAll_reads_all_value_from_stderr` (dòng stderr mẫu có `All:0.951234 (13.1)` → 0,951234), `test_golden_parseSsimAll_without_all_line_throws`, `test_golden_evenSampleTimesUs_20_frame_starts_skip_first_and_last` (12 s @30: 20 giá trị tăng dần, đều là `frameToUs(k,30)`, không có khung 0 và 359). `npm run test:unit -- tests/unit/golden`. Expected: FAIL (chưa có module). Viết `parseSsimAll`, `evenSampleTimesUs`. Expected: PASS; `npm run typecheck` rc 0.
2. Test `tests/integration/golden/golden-frames.test.ts` (FFmpeg thật, dọn thư mục tạm trong `afterEach`): `test_golden_extractFrame_seek_frame_equals_select_by_index_bytes` (k = 1, 150, 298 của `coded-1080p30-h264-10s.mp4`: md5 PNG từ `extractFrame` = md5 từ `select=eq(n\,k)`), `test_golden_ssimOf_same_png_twice_equals_1`, `test_golden_ssimOf_neighbor_frames_below_1`, `test_golden_probeDurationUs_coded_10s_within_one_frame`. `npm run test:integration -- tests/integration/golden`. Expected: FAIL. Viết `extractFrame`, `ssimOf` (`ffmpeg -i A -i B -lavfi ssim -f null -`, qua `parseSsimAll`), `probeDurationUs`. Expected: PASS.
3. Viết `runGoldenCase`: `launchApp` → `importWithProxies(fixtures)` → `loadComposition(build(assets))` → mỗi `tUs`: `capture(page, tUs, W, H)` ghi PNG → mở dialog, chọn radio preset, đặt checkbox phụ đề theo `burnSubtitles ?? true`, `startExport(outputFolder()/case.mp4)` → chờ `export-done` (thấy `export-error` thì throw kèm `data-code`) → `extractFrame` + `ssimOf` từng mẫu → `probeDurationUs` → chép cặp < `minSsim ?? 0.95` (hoặc mọi cặp khi `keepArtifacts`) vào `test-results/golden/<name>/` → `finally`: xoá thư mục tạm `beto-golden-*` + thư mục export, `loadCleanProject`, `closeApp`.
4. Tự kiểm harness `tests/golden/harness-self-check.spec.ts`: `test_golden_harness_720p_single_clip_20_preview_and_export_frame_codes_match` (1 clip `coded-1080p30-h264-10s.mp4`, preset `720p`, `keepArtifacts: true`; `decodeCapturedCode` trên 2 PNG mỗi mẫu bằng nhau 20/20; `ssims.length === 20`; sau khi chạy không còn `beto-golden-*` trong tmp). Chạy `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/harness-self-check.spec.ts`. Expected: FAIL trước bước 3, PASS sau. Ghi min SSIM vào báo cáo dev (số tham chiếu cho T-011, không phải assert).
5. E2E `tests/e2e/integration/thumbnails-waveform.spec.ts`: `test_timeline_imported_clip_shows_thumbnails_and_waveform_then_reopen_spawns_no_ffmpeg` (AC-010: import `coded-1080p30-h264-10s.mp4` qua `stubDialog` → thả lên V1 bằng `dragover`+`drop` mang `ASSET_DRAG_MIME` (mẫu `tests/e2e/timeline/edit.spec.ts:188-209`) → poll ≤ 30 s: `.timeline-thumb` có `background-image` và `.timeline-wave` có pixel alpha > 0 → `saveViaToolbar` → `relaunch` → mở lại → hình hiện lại, `spawnCount` sau − trước = 0). Chạy `npm run e2e:locked -- tests/e2e/integration/thumbnails-waveform.spec.ts`. Expected: PASS. Ngưỡng ≤ 5 s không assert ở đây (thuộc spec perf của T-025, M1).
6. E2E `tests/e2e/integration/import-place-export.spec.ts`: `test_flow_import_drop_on_timeline_export_1080p_playable_mp4` (import thật → thả lên V1 → Export qua dialog → `ffprobe`: h264 1920x1080 30 fps, có audio AAC (fixture có sine), thời lượng 10 s ± 1 khung). Chạy `npm run e2e:locked -- tests/e2e/integration/import-place-export.spec.ts`. Expected: PASS.
7. **(chờ T-011)** Ca nền `tests/golden/baseline-cuts.spec.ts`: `test_golden_two_tracks_cuts_1080p_20_frames_ssim_ge_095`. Project 16:9 30 fps 12 s: V1 = A[0-4 s] tại 0, A[6-10 s] tại 4 s, B[10-14 s] tại 8 s; V2 = B[20-23 s] tại 2 s; A = `coded-1080p30-h264-10s.mp4`, B = `coded-2160p30-hevc-vfr-60s.mp4`; preset `1080p`. Chạy lệnh golden với file này. Expected trước T-011: FAIL (spike: ~0,82). Khi FAIL: ghi min/mean, mã khung 2 phía (loại trừ lệch thời điểm), đường dẫn ảnh trong báo cáo, **không** hạ ngưỡng, không đánh dấu skip. Expected sau bản sửa T-011: PASS, min ≥ 0,95.
8. Hoàn tất: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run gate:release` đều rc 0; chạy bước 4 và 7 một lần trên M1 8 GB, ghi thời gian mỗi ca (dòng thời lượng của Playwright) và min SSIM.

## T-025 Dependency per Step
| Bước | Dùng số M1 nào | M1 xấu thì |
|---|---|---|
| 0, mọi bước | AC-015/016 `preview-playback.spec.ts` | Trượt rõ: ADR-001 "Không đạt 1-2" → chủ sản phẩm xét lại engine preview; P09 không bắt đầu (harness gắn đường chụp proxy + WebGL). Trượt nhẹ, sửa trong `src/renderer/preview-engine/**`: chạy lại T-025, P09 không đổi. |
| 3, 4, 7 | AC-008 proxy 4K trên M1 | > 60 s: tăng `test.setTimeout` trong spec golden (mẫu `tests/e2e/export/export.spec.ts:11`), báo NFR "≤ 3 phút/ca" trượt; không giảm 20 khung. |
| 5 | AC-010 ≤ 5 s (perf `tests/perf/media/**` của T-025) | Bước 5 không đổi; ticket cho hàng đợi derived P04; AC-010 vẫn "chưa xác minh". |
| 8 | SSIM trên M1 (VideoToolbox khác máy) | M2 đạt, M1 < 0,95 → `debugger`; nghi `QUALITY_MAP` tạm (P14). |
| 1, 2, 6 | không | — |

## Todo List
- [ ] cổng T-025 + duyệt · [ ] parse SSIM + mẫu thời điểm · [ ] extract/ssim/probe với FFmpeg thật · [ ] `runGoldenCase`
- [ ] tự kiểm 720p · [ ] e2e AC-010 · [ ] e2e luồng import→export · [ ] ca nền 1080p (sau T-011) · [ ] chạy M1

## Success Criteria
| Tiêu chí | Bước | Kiểm chứng |
|---|---|---|
| G-1 (derived) parse + mẫu thời điểm đúng | 1 | `npm run test:unit -- tests/unit/golden` rc 0 |
| G-2 (derived) trích đúng khung, SSIM hợp lý | 2 | `npm run test:integration -- tests/integration/golden` rc 0 |
| G-3 (derived) harness căn khung 20/20 | 4 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/harness-self-check.spec.ts` rc 0 |
| NFR-004 ca nền, min ≥ 0,95 | 7 | lệnh golden với `tests/golden/baseline-cuts.spec.ts` rc 0 (sau T-011) |
| AC-010 hiển thị + cache | 5 | `npm run e2e:locked -- tests/e2e/integration/thumbnails-waveform.spec.ts` rc 0 |
| G-4 (derived) luồng import→export | 6 | `npm run e2e:locked -- tests/e2e/integration/import-place-export.spec.ts` rc 0 |
| NFR ≤ 3 phút/ca trên M1 | 8 | thời lượng Playwright từng ca trong báo cáo |
| Không lộ test hook, không rác tạm | 8 | `npm run gate:release` rc 0; `ls "$TMPDIR" \| rg beto-golden` không in gì |
P09 chỉ `done` khi đủ cả 8 dòng; thiếu dòng NFR-004 thì `partial`, chờ T-011.

## Risk Assessment
- T-011 chưa quyết → bước 7 đỏ, P10/P12 (AC-017/021/026/027) không có nền. Giảm: bước 1-6 vẫn làm được; số bước 4 + 7 phục vụ quyết định T-011.
- Range màu: spike đã loại trừ (cả hai `yuv420p tv bt709`); bước 7 lệch đều mọi khung thì `ffprobe` lại cả hai PNG.
- Build `out/` chung với lô T-050/T-053 và tester khác → luôn qua `with-out-lock.mjs`.
- `QUALITY_MAP` còn tạm; harness dùng chất lượng mặc định của dialog ("Vừa").

## Security Considerations
- Chỉ dùng hook có sẵn, không thêm hook vào `src/`; `npm run gate:release` (`check:test-hooks`) rc 0.

## Conflict Prevention
- Song song được với lô T-050/T-053 (không chung file). Tester P09 so tên test với baseline **sau** khi T-050 làm mới `reports/test-name-baselines/`.
- P11 không sửa `tests/golden/**`, `tests/e2e/integration/**`, `tsconfig.node.json`.

## Rollback
- Xoá 8 file đã tạo + bỏ dòng include trong `tsconfig.node.json`; `npm run typecheck` rc 0. Không có schema, dữ liệu người dùng, CI.

## Next Steps
- P10 (`tests/golden/text-subtitles.spec.ts`), P12 (`tests/golden/effects-transitions.spec.ts`) gọi `runGoldenCase`; ca export-vs-export dùng `extractFrame` + `ssimOf`.
- Không thêm golden vào `ci-verify.yml`: job `integration` đang `if: false` (chưa có runner macOS arm64, PM ruling 2026-11-15).
