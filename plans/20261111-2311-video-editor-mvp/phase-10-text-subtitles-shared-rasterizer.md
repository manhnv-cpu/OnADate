# Phase 10 — Chữ + phụ đề SRT + rasterizer dùng chung preview/export (chỉ mục)

## Context Links
- FR-014..018 · NFR-004 · BR-009 · AC-017..021 · R-001 · OQ-007, OQ-012 · ADR-005 · ADR-004 Amendments 2026-11-24, 2026-11-26
- Bằng chứng code + 10 điểm lệch plan cũ: `reports/planner-261127-p10-refresh.md` · tách phase: `reports/planner-261127-p10-split.md`
- Chủ sản phẩm duyệt 8 câu ngày 2026-11-27 (`PROJECT_STATUS.md` Owner decisions): ADR-005 (a3), 6 TTF OFL-1.1, contract v4 `dialog:openSubtitle`, OQ-012 → `SRT_ENCODING_UNSUPPORTED`, T-059 Q3 trước bước golden, tách 10a/10b/10c, vị trí phụ đề cố định, chấp nhận `too-many-inputs`.

## Overview
- Priority P0 · Status pending · Effort tổng L (~2,5 tuần, 1 dev). Song song P11, P12. Phần việc nằm hết ở 3 file con; file này không chứa bước.

| Phase | Gói | Nội dung | Phụ thuộc | Effort |
|---|---|---|---|---|
| [10a](phase-10a-srt-ipc-shared-overlay-spans-export-burn-in.md) | A + B | SRT parse/serialize, IPC v4 `dialog:openSubtitle`, `overlaySpansIn`/`overlayOriginPx`, stage đốt chữ theo đoạn, `checkRasters` (S-03) | 09, ADR-005 ghi Accepted trong docs | M |
| [10b](phase-10b-fonts-text-rasterizer-preview-and-text-subtitle-ui.md) | C + D | 6 font, rasterizer, overlay preview + cache, capture giữ bitmap riêng (Low 2), raster export, commands + UI + e2e | 10a (bước 1-2 song song được) | M-L |
| [10c](phase-10c-text-subtitle-golden-ssim-and-regression-gate.md) | E | Golden SSIM chữ/phụ đề + cổng hồi quy | 10a, 10b, T-059 Q3 | S-M |

## Key Insights (quyết định D1-D5, đã duyệt cùng ADR-005)
- **D1 đốt chữ (a3):** 1 PNG cắt sát mỗi chữ/cue ở kích thước preset; trong mỗi `SegmentWindow`, mỗi khoảng hiện = 1 input `image2 -loop 1`, đặt thời gian bằng `concat` với `color=black@0`, rồi `overlay=x:y`. Không đổi schema filter S-01, whitelist, build FFmpeg. Loại: ffconcat (cần whitelist `concat,image2`), `enable=between` (cần biểu thức trong S-01).
- **D2 capture:** khung chụp tự lấy bitmap riêng, đóng trong `finally`; bitmap đã đóng ⇒ `PREVIEW_OVERLAY_LOST`.
- **D3 khung hiện:** `usToFrame(start) ≤ k < usToFrame(end)`, preview và export cùng gọi `overlaySpansIn`; cue chồng: cue bắt đầu muộn nhất thắng; dữ liệu giữ µs.
- **D4 S-03:** main kiểm raster (id cần vẽ, không trùng/thiếu, PNG + IHDR, ≤ preset, ≤ 8 MiB/ảnh, ≤ 256 MiB tổng, ghi tuần tự).
- **D5 vị trí cue:** `SUBTITLE_POSITION {x: 0.5, y: 0.9, anchor: 'center'}`, style `track.subtitleStyle`.

## Success Criteria
| AC | Phase / bước | Kiểm chứng |
|---|---|---|
| AC-017 | 10a/6, 10a/8, 10c/2 | golden `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095` ≥ 0,95 |
| AC-018 | 10a/1, 10b/8 | `npm run test:unit -- tests/unit/shared/srt`; `npm run e2e:locked -- tests/e2e/subtitles` |
| AC-019 | 10b/6, 10b/8 | unit undo + e2e sửa cue |
| AC-020 | 10a/1, 10b/8 | serialize→parse; e2e export → import lại |
| AC-021 | 10a/6-7, 10c/3 | golden burn-in bật/tắt qua mối cắt đoạn |
| Low 2 (09a review) | 10b/4 | RED rồi GREEN `test_frameRenderer_capture_overlay_survives_text_edits_during_ensure` |

## Rollback
- Theo từng file con. Revert cả P10: `IPC_CONTRACT_VERSION` về 3, export có raster lại bị từ chối `rasters-unsupported`; không migration, project có chữ/cue vẫn hợp lệ schema v1.
