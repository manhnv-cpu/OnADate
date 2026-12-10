# Functional Requirements Document

> Owner: `business-analyst` · Status: DRAFT v0.1 — 2026-11-11

Nguồn: `requirements/BRD.md`, `PROJECT_STATUS.md` (Q0-Q9), báo cáo [BS]/[RS] trong `plans/20261111-2311-video-editor-mvp/reports/`.
Ưu tiên MoSCoW: M = Must, S = Should. Thời gian luôn là số nguyên µs (BR-008).

## Functional requirements (FR-NNN)

### Project
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-001 | Tạo, lưu, "lưu thành", mở project dạng 1 file JSON có `schemaVersion` (`database/DATABASE_DESIGN.md`). | M |
| FR-002 | Autosave ≤ 30 s/lần vào thư mục app data; khi mở lại sau crash, đề nghị khôi phục. | M |
| FR-003 | Khi mở project, phát hiện media thiếu; hộp thoại relink tìm theo fingerprint (chọn file hoặc thư mục). | M |
| FR-004 | Undo/redo mọi thao tác sửa timeline (≥ 100 bước). | M |
| FR-029 | Khi tạo project chọn tỉ lệ 16:9 (1920×1080) hoặc 9:16 (1080×1920) và 30/60 fps. | M |
| FR-030 | Danh sách project gần đây (mở nhanh, gỡ mục không còn file). | S |

### Media
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-005 | Import video/audio (kéo thả hoặc hộp thoại); `ffprobe` đọc metadata (thời lượng, kích thước, fps, VFR, xoay, kênh audio). Tới 4K. | M |
| FR-006 | Sinh proxy CFR H.264 GOP ngắn cho mọi clip video (chạy nền, có tiến độ, huỷ được); cache theo fingerprint. | M |
| FR-007 | Sinh thumbnail và waveform để vẽ trên timeline; cache đĩa. | M |

### Timeline
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-008 | Đặt clip lên track (video/audio/text/subtitle), kéo đổi vị trí, đổi track cùng loại. Track video trên phủ track dưới. | M |
| FR-009 | Trim đầu/cuối clip, giới hạn trong thời lượng nguồn. | M |
| FR-010 | Split clip tại playhead thành 2 clip liền nhau. | M |
| FR-011 | Xoá clip; tuỳ chọn ripple (dồn clip sau để nối liền, không khoảng trống). | M |
| FR-012 | Snap theo lưới khung của project, và snap vào mép clip/playhead. | M |

### Preview
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-013 | Phát/dừng/seek/scrub preview theo timeline, hiển thị chữ, phụ đề, màu, chuyển cảnh, trộn audio. | M |

### Chữ và phụ đề
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-014 | Thêm text overlay: nội dung, font (đóng gói), cỡ, màu, nền, căn lề, vị trí, khoảng thời gian. | M |
| FR-015 | Import SRT (UTF-8) vào track phụ đề; dòng lỗi được báo kèm số dòng, phần còn lại vẫn nhập. Giới hạn: file tối đa 10 MiB và 20000 cue hợp lệ; danh sách dòng lỗi báo tối đa 200 dòng, phần dư bị bỏ im lặng. | M |
| FR-016 | Sửa nội dung/thời gian cue, thêm/xoá cue, chỉnh style chung của track phụ đề. | M |
| FR-017 | Export track phụ đề ra file SRT. | S |
| FR-018 | Burn-in phụ đề vào video khi export (mặc định bật, tắt được cho từng lần export, BR-009), dùng chung bộ raster chữ với preview (ADR-005). | M |

> Ghi chú (chủ sản phẩm duyệt 2026-11-27, ADR-005 Amendment; đã có trong code từ P10): phụ đề đặt cố định ở x 0,5, y 0,9, căn giữa (schema v1 không có vị trí riêng cho cue; MVP không có vị trí theo cue hay theo track). Encoding SRT nhận được theo OQ-012: UTF-8 có/không BOM và UTF-16 LE/BE có BOM (FR-015 ghi UTF-8 là mức tối thiểu); encoding khác báo `SRT_ENCODING_UNSUPPORTED`. Ảnh chữ và phụ đề được vẽ ở kích thước preset khi export: 1080p = 1920×1080, 720p = 1280×720, dọc = 1080×1920. Phụ đề rất dày cộng nhiều clip trong một đoạn export có thể bị từ chối `too-many-inputs` (trần 64 input video mỗi đoạn); chấp nhận ở MVP, đo lại ở P14.

### Audio
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-019 | Thêm nhạc nền trên track audio; nhạc dài hơn timeline bị cắt ở cuối project. | M |
| FR-020 | Âm lượng theo clip và theo track (dB, -60…+12), mute track. | M |
| FR-021 | Tách audio khỏi clip video thành clip audio riêng, cùng thời điểm; clip video không còn phát tiếng. | M |
| FR-022 | Fade in/out audio theo clip (độ dài µs). | S |

### Hiệu ứng, chuyển cảnh, export
| ID | Yêu cầu | Ưu tiên |
|---|---|---|
| FR-023 | Chỉnh brightness/contrast/saturation cho clip video; reset về mặc định. | S |
| FR-024 | Chuyển cảnh crossfade giữa 2 clip kề nhau trên cùng track. | M |
| FR-025 | Fade from black ở đầu clip và fade to black ở cuối clip. | S |
| FR-026 | Export MP4 H.264 (`h264_videotoolbox`) + AAC với 3 preset: 1080p, 720p, dọc 1080×1920; luôn đọc media gốc (BR-002). | M |
| FR-027 | Một thanh chất lượng (Thấp → Cao) ánh xạ sang tham số encoder (OQ-013). | M |
| FR-028 | Tiến độ export (%, ETA) và huỷ; huỷ thì xoá file dở. | M |
| FR-031 | Auto-update: kiểm tra phiên bản mới, tải, cài khi khởi động lại. | S |

## Non-functional requirements (NFR-NNN)
| ID | Yêu cầu | AC |
|---|---|---|
| NFR-001 | Preview ≥ 30 fps, rơi khung ≤ 5% (2 track 1080p30 proxy + 3 chữ + 2 audio, M2 16 GB) [BS §5] | AC-015 |
| NFR-002 | Seek p95 ≤ 200 ms | AC-016 |
| NFR-003 | Export project 5 phút 1080p30 ≤ 2,5 phút trên M2 16 GB (mục tiêu, chốt sau spike: OQ-002) | AC-030 |
| NFR-004 | WYSIWYG: SSIM preview vs export ≥ 0,95 trên 20 khung mẫu | AC-017, AC-021, AC-026, AC-027 |
| NFR-005 | Lệch tiếng/hình ≤ 1 khung sau 60 phút, kể cả nguồn VFR (R-004) | AC-036, AC-037 |
| NFR-006 | Cắt chính xác ±0 khung | AC-012, AC-013 |
| NFR-007 | Ổn định: FFmpeg crash/treo không làm sập hay đơ UI; project không hỏng | AC-033 |
| NFR-008 | Autosave/khôi phục: mất ≤ 30 s thao tác | AC-004 |
| NFR-009 | Giấy phép: FFmpeg LGPL, không `--enable-gpl`/`--enable-nonfree`, có notice + link mã nguồn + dòng configure [RS Q1] | AC-034 |
| NFR-010 | Ký Developer ID, hardened runtime cho mọi binary lồng (gồm `ffmpeg`, `ffprobe`), notarize, Gatekeeper chấp nhận | AC-035 |
| NFR-011 | Bảo mật: renderer sandbox + `contextIsolation`, không `nodeIntegration`; media không tin cậy chỉ được giải mã ở tiến trình FFmpeg hoặc Chromium sandbox | AC-039 |
| NFR-012 | Quy mô: project 60 phút, 200 clip mở ≤ 3 s, thao tác timeline phản hồi ≤ 100 ms (mục tiêu, chốt sau spike) | AC-040 |
| NFR-013 | Usability: bài dựng chuẩn ≤ 10 phút, ≥ 4/5 người test | AC-038 |
| NFR-014 | Nền tảng: macOS 13+ arm64 (BR-012) | AC-035 |

## Use cases (UC-NNN)
- **UC-001 Dựng vlog từ đầu:** tạo project 16:9 → import 3-10 clip → proxy chạy nền → kéo clip vào V1 → trim/split → thêm tiêu đề → import SRT → nhạc nền → crossfade → export 1080p. (FR-001, 005-014, 015, 018, 019, 024, 026)
- **UC-002 Làm bản dọc:** tạo project 9:16 → các bước như UC-001 → export preset dọc. (FR-029, FR-026)
- **UC-003 Mở lại và relink:** mở project, media đã chuyển sang ổ khác → relink theo thư mục → tiếp tục dựng. (FR-001, FR-003)
- **UC-004 Khôi phục sau crash:** app bị kill → mở lại → chọn khôi phục bản autosave. (FR-002)
- **UC-005 Sửa phụ đề:** import SRT, chỉnh lệch thời gian, sửa lỗi chính tả, export SRT để đăng kèm YouTube. (FR-015-017)

## Edge cases
- Clip điện thoại VFR, có metadata xoay 90°: proxy và export chuẩn hoá CFR + xoay đúng.
- Clip không có audio; file chỉ có audio; file hỏng/không hỗ trợ → `MEDIA_PROBE_FAILED`, app không dừng.
- Trim/split tại khung cuối hoặc khung đầu clip: không tạo clip độ dài 0 (từ chối thao tác).
- Crossfade dài hơn clip ngắn hơn: giới hạn `durationUs ≤ min(len A, len B)/2`.
- Hai clip khác fps/độ phân giải/pix_fmt: export chuẩn hoá trước `xfade` (yêu cầu CFR, cùng res/pix_fmt/timebase) [RS Q5].
- Ổ đĩa đầy khi tạo proxy/export → `DISK_FULL`, xoá file dở.
- Project mở bởi bản app mới hơn (schemaVersion cao hơn) → `PROJECT_SCHEMA_UNSUPPORTED`, không ghi đè.
- File media đổi nội dung nhưng giữ tên: fingerprint lệch → cảnh báo khi relink.
- SRT cue chồng thời gian, cue rỗng, timestamp sai định dạng.
- Huỷ export khi FFmpeg đang flush; app thoát khi đang export → kill tiến trình con.
- Text có dấu tiếng Việt, emoji, nhiều dòng; chữ tràn khung.

## Traceability (FR → US → AC)
| FR | US | AC |
|---|---|---|
| FR-001 | US-001, US-002 | AC-001, AC-002, AC-003 |
| FR-002 | US-003 | AC-004 |
| FR-003 | US-004 | AC-005, AC-006 |
| FR-004 | US-005 | AC-007 |
| FR-005 | US-006 | AC-008, AC-009 |
| FR-006 | US-006 | AC-008, AC-037 |
| FR-007 | US-006 | AC-010 |
| FR-008 | US-007 | AC-011 |
| FR-009 | US-008 | AC-012 |
| FR-010 | US-009 | AC-013 |
| FR-011 | US-010 | AC-014 |
| FR-012 | US-007 | AC-011 |
| FR-013 | US-011 | AC-015, AC-016 |
| FR-014 | US-012 | AC-017 |
| FR-015 | US-013 | AC-018 |
| FR-016 | US-013 | AC-019 |
| FR-017 | US-014 | AC-020 |
| FR-018 | US-015 | AC-021 |
| FR-019 | US-016 | AC-022 |
| FR-020 | US-017 | AC-023 |
| FR-021 | US-018 | AC-024 |
| FR-022 | US-019 | AC-025 |
| FR-023 | US-020 | AC-026 |
| FR-024 | US-021 | AC-027 |
| FR-025 | US-022 | AC-028 |
| FR-026 | US-023 | AC-029, AC-030 |
| FR-027 | US-023 | AC-031 |
| FR-028 | US-024 | AC-032 |
| FR-029 | US-001 | AC-001 |
| FR-030 | US-002 | AC-041 |
| FR-031 | US-025 | AC-042 |
| NFR-005/007/009-013 | US-025, US-026 | AC-033 – AC-040 |
