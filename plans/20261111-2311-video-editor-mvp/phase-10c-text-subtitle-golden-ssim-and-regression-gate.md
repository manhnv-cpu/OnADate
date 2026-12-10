# Phase 10c — Golden SSIM chữ + phụ đề và cổng hồi quy (gói E)

## Context Links
- Tổng quan + quyết định D1-D5: `phase-10-text-subtitles-shared-rasterizer.md`
- Phase trước: `phase-10a-srt-ipc-shared-overlay-spans-export-burn-in.md`, `phase-10b-fonts-text-rasterizer-preview-and-text-subtitle-ui.md`
- Harness: `tests/golden/golden-harness.ts` (`runGoldenCase`, `GoldenCase` `:25-34` có `burnSubtitles`, `keepArtifacts`), `phase-09-golden-ssim-harness-integration.md`
- NFR-004 · AC-017, AC-021 · R-001 · T-059 mục Q3 (`PROJECT_STATUS.md` T-059; chủ duyệt 2026-11-27: làm trước bước golden của P10)

## Overview
- Priority P0 · Status pending · Effort S-M (2-3 ngày; bất định: SSIM viền chữ sau 4:2:0 có thể sát 0,95, khi đó cần debugger).
- Khoá WYSIWYG chữ và phụ đề bằng golden: khung preview (chụp qua `capture()` của 10b) so với khung export (raster 10b + stage 10a), kể cả hai phía mối cắt đoạn và burn-in bật/tắt. Chỉ tạo file test; không sửa code sản phẩm.

## Key Insights
- Golden chạy qua UI thật: dự án nạp → chụp preview ở kích thước preset → export qua hộp thoại (checkbox "Ghi phụ đề vào video" theo `burnSubtitles`, `golden-harness.ts:56`) → trích khung → SSIM. Nên mọi đường 10a + 10b đều được kiểm.
- Chữ đặt ở y ≥ 0,2 để tránh dải mã khung của fixture (golden P09 đọc mã khung).
- `caseDir` hiện ở `test-results/golden/` (`golden-harness.ts:48`), nằm trong `outputDir` của Playwright nên bị xoá mỗi lần chạy ⇒ T-059 Q3 phải xong trước bước 2 để giữ ảnh của ca đỏ.

## Requirements
- AC-017: chữ tiếng Việt 1080p, 20 khung, SSIM ≥ 0,95; chữ chỉ có trong đúng khoảng của nó.
- AC-021: burn-in bật ⇒ cue khớp preview ở khung có cue, cả hai phía mối cắt đoạn; burn-in tắt ⇒ export không có phụ đề.
- Không hạ ngưỡng `DEFAULT_MIN_SSIM = 0.95` (NFR-004).

## Interfaces
Consumes: `runGoldenCase(c: GoldenCase): Promise<GoldenResult>`, `GoldenCase`, `DEFAULT_MIN_SSIM` (`tests/golden/golden-harness.ts`); `ssimOf`, `extractFrame` (`tests/golden/golden-frames.ts`); `planSegments(project, fps)` (`src/shared/export-compiler/segment-plan.ts`); từ 10a: `SUBTITLE_POSITION`; từ 10b: font `be-vietnam-pro` trong `BUNDLED_FONTS`, `collectExportRasters`, `captureOverlayBitmapsAt` (gián tiếp qua UI).

## Related Code Files
OWNED:
- Create: `tests/golden/text-subtitles.spec.ts`, `tests/golden/text-subtitle-cases.ts` (builder project cho các ca dưới; fixture A = `tests/fixtures/media/generated/coded-1080p30-h264-10s.mp4`).
- Không sửa: `tests/golden/golden-harness.ts`, `tests/golden/golden-frames.ts` (thuộc T-059/P09), mọi file OWNED của 10a/10b.

## Implementation Steps
Lệnh golden (Electron, giữ khoá `out/`): `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts`.

1. Điều kiện vào: 10a, 10b xong (tester GREEN); T-059 Q3 xong. Kiểm: `rg -n "'test-results'" tests/golden/golden-harness.ts` không còn khớp ở `caseDir`. Chưa xong ⇒ dừng, báo PM.
2. Ca AC-017 trong `text-subtitles.spec.ts` + builder trong `text-subtitle-cases.ts`:
   - `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095`: A ở 0 s, chữ "Ặ Ơ Ư đường phố Hà Nội" 2-8 s, preset 1080p, 20 khung đều trong 2-8 s.
   - `test_golden_text_over_cut_boundary_frames_ssim_ge_095`: A[0-4 s]@0 + A[6-10 s]@4 s, chữ 3-6 s; `sampleTimesUs` ở khung 89, 90, 119, 120, 179, 180.
   - `test_golden_text_only_inside_range_vs_no_text_export`: `keepArtifacts`; ngoài khoảng chữ SSIM(export có chữ, export không chữ) ≥ 0,99; trong khoảng < 0,99.
   Chạy lệnh golden. Expected lần đầu: FAIL chỉ khi 10a/10b sai; ghi min SSIM từng ca vào report. Expected cuối: PASS.
3. Ca AC-021: project 50 s = 5 × A nối nhau; cue 23-25 s và 25-27 s chạm nhau ở khung 750; cue lệch lưới 30,017-31,234 s. Spec khẳng định trước: `planSegments(project, 30)[1].startF === 750` (mối cắt đúng mép cue chạm).
   - `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095`: `burnSubtitles: true`, khung 689, 690, 749, 750, 809, 810, 900, 901, 936, 937.
   - `test_golden_burnin_off_export_has_no_subtitles`: SSIM(export burn-off, export project không cue) ≥ 0,99; SSIM(preview, export burn-off) < 0,99 ở khung có cue.
   Chạy lệnh golden → PASS.
4. Chạy golden 2 lần liên tiếp (cả `tests/golden`): `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` → PASS cả hai, min SSIM mỗi ca lệch ≤ 0,002 giữa hai lần (golden P09 không hồi quy).
5. Cổng hồi quy P10: `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integration -- tests/integration/export`, `npm run e2e:locked -- tests/e2e`, `npm run perf:locked -- tests/perf/export-time.spec.ts tests/perf/preview-playback.spec.ts`, `npm run gate:release` → rc 0 mỗi lệnh; số perf ghi vào report so với `reports/tester-261127-t025-m2-perf.md`.

## Todo List
- [x] 1 điều kiện vào · [x] 2 ca AC-017 · [x] 3 ca AC-021 · [x] 4 chạy lặp · [x] 5 cổng hồi quy

## Success Criteria
- AC-017: bước 2 PASS (3 ca), min SSIM ≥ 0,95.
- AC-021: bước 3 PASS (2 ca) + khẳng định `startF === 750`.
- Bước 4 ổn định giữa 2 lần; bước 5 rc 0 mọi lệnh.

## Risk Assessment
- SSIM viền chữ sau 4:2:0 < 0,95: không hạ ngưỡng, không đổi fixture; giữ ảnh (`keepArtifacts`), giao debugger tìm nguồn lệch (font, gốc toạ độ chẵn, `yuva420p`), sửa ở 10a/10b theo người sở hữu file.
- Ca "chỉ trong khoảng" phụ thuộc màu chữ đủ tương phản: dùng màu trắng viền đen (`outlinePx` > 0) để SSIM trong khoảng chắc chắn < 0,99.
- Perf export có chữ chậm hơn ngưỡng AC-030 bản đủ chữ: ghi số, chốt ở P14 (không đổi ngưỡng ở đây).

## Rollback
- Xoá 2 file `tests/golden/text-subtitles.spec.ts`, `tests/golden/text-subtitle-cases.ts` (revert commit 10c). Không đụng code sản phẩm, không dữ liệu.

## Next Steps
- P14 đo bản đủ chữ (AC-015, AC-030). T-059 phần còn lại (P4) không chặn.
