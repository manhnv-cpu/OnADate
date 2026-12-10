# Business Requirements Document

> Owner: `business-analyst` · Status: DRAFT v0.1 — 2026-11-11

Nguồn: `PROJECT_STATUS.md` (Scope, Owner decisions T-003 Q0-Q9), `plans/20261111-2311-video-editor-mvp/reports/brainstormer-261111-video-editor-stack-options.md` (gọi tắt **[BS]**), `plans/20261111-2311-video-editor-mvp/reports/researcher-261111-video-editing-engine-facts.md` (gọi tắt **[RS]**).

## Summary (for the owner)
- Sản phẩm: app dựng video desktop, offline, cho creator làm vlog ~5 phút. MVP chỉ macOS 13+ Apple Silicon.
- MVP gồm 4 nhóm tính năng: (1) timeline cắt/trim/split/nối, (2) chữ và phụ đề SRT (burn-in), (3) audio: nhạc nền, âm lượng, tách tiếng, fade, (4) chỉnh màu cơ bản, chuyển cảnh, export MP4 H.264+AAC.
- Kèm theo: lưu/mở project, relink media, import có proxy, preview realtime, autosave.
- Stack đề xuất (Proposed, chờ spike 1 tuần): Electron 45 + React/TS + FFmpeg 9.0.2 bản LGPL tự build, chạy tiến trình riêng.
- Ràng buộc cứng: giữ được khả năng đóng mã (không thành phần GPL), DMG ký Developer ID + notarize.
- Team giả định 2-3 dev TypeScript, MVP ~10-12 tuần lịch gồm 1 tuần spike (Q9).
- Gap còn mở: điểm khác biệt so với iMovie/CapCut (OQ-005), pháp lý patent H.264/AAC (OQ-004).

## Business objectives
- OBJ-1: người dùng mới hoàn thành "bài dựng chuẩn" trong ≤ 10 phút (xem Success metrics) [BS §1.4].
- OBJ-2: kiểm chứng team TS làm được editor có preview khớp export trước khi đầu tư v2 (Windows, App Store).
- OBJ-3: phát hành được hợp pháp dạng đóng mã: không GPL, có notice LGPL, notarized.

## Scope
- Project: tạo (chọn 16:9 hoặc 9:16, 30/60 fps), lưu, mở, autosave, khôi phục sau crash, relink media bị di chuyển, undo/redo.
- Media: import video/audio tới 4K, ffprobe, sinh proxy CFR, thumbnail, waveform.
- Timeline: nhiều track video/audio, track chữ, track phụ đề; cut, trim, split, xoá, nối (ripple), snap theo khung.
- Preview: phát/seek realtime trên proxy.
- Chữ và phụ đề: text overlay; import/sửa/export SRT; burn-in mặc định khi export.
- Audio: nhạc nền, âm lượng theo clip/track, tách audio khỏi video, fade in/out.
- Hiệu ứng: brightness/contrast/saturation; chuyển cảnh crossfade, fade to/from black.
- Export: MP4 H.264 (`h264_videotoolbox`) + AAC; preset 1080p, 720p, dọc 1080×1920; 1 thanh chất lượng; tiến độ + huỷ.
- Phát hành: DMG ký Developer ID, notarize, auto-update.

## Out of scope
- Bản web, mobile, Windows (v2), Linux (không kế hoạch), Intel Mac.
- Cloud sync, cộng tác, tài khoản người dùng, AI, plugin/marketplace.
- Color grading nâng cao, multi-cam, đổi tốc độ clip (speed), keyframe animation.
- Phụ đề mềm `mov_text`, định dạng ASS/VTT (v2). Lệnh "Collect files" (v2). Mac App Store (sau).
- Export HEVC, ProRes, > 1080p, codec ngoài H.264/AAC.

## Stakeholders
| Stakeholder | Quan tâm |
|---|---|
| Chủ sản phẩm (human owner) | Phạm vi, giấy phép, mô hình kinh doanh, duyệt ADR |
| Creator vlog (người dùng cuối) | Dựng nhanh, preview khớp file xuất, không mất dữ liệu |
| Dev team (2-3 TS) | Stack hợp kỹ năng, contract rõ để code song song |
| Người phát hành | Ký số, notarize, auto-update, notice LGPL |
| Bên cấp phép bên thứ ba | FFmpeg (LGPL 2.1+), patent pool H.264/AAC [RS Q1] |

## Personas
- **P1 "Creator vlog" (chính, Q0):** làm vlog ~5 phút cho YouTube (16:9) và TikTok/Reels/Shorts (9:16). Quay bằng điện thoại (H.264/HEVC, thường VFR, có thể 4K). Máy MacBook Air M1/M2 8-16 GB (MVP chỉ kiểm trên Apple M2 16 GB; M1 và 8 GB không kiểm, không cam kết: chủ sản phẩm 2026-11-27). Cần cắt nhanh, tiêu đề, phụ đề, nhạc nền, chuyển cảnh đơn giản. Không biết thuật ngữ codec.
- **Không phục vụ:** editor chuyên nghiệp (multi-cam, color grading, ProRes/RAW) [BS §1.3].

## Business rules (BR-NNN)
| ID | Quy tắc |
|---|---|
| BR-001 | Dựng không phá huỷ: app không bao giờ ghi đè hay sửa file media gốc. |
| BR-002 | Export luôn đọc media gốc; proxy chỉ dùng cho preview. |
| BR-003 | Import tới 4K; dựng và export tối đa 1080p, 30 hoặc 60 fps (Q3). |
| BR-004 | Mỗi project có đúng 1 tỉ lệ khung: 16:9 (1920×1080) hoặc 9:16 (1080×1920) (Q3). |
| BR-005 | Thời lượng timeline tối đa 60 phút; điển hình 5 phút (Q3). |
| BR-006 | Không phân phối thành phần GPL/nonfree: FFmpeg tự build LGPL, không libx264/libx265, không npm `ffmpeg-static` (GPL-3.0) (Q1, [RS Q1-Q2]). |
| BR-007 | Chạy offline, không tài khoản; mạng chỉ dùng cho kiểm tra cập nhật. |
| BR-008 | Mọi thời gian trong project là số nguyên micro giây (µs). |
| BR-009 | Phụ đề burn-in mặc định khi export; người dùng tắt được cho từng lần export (Q5). |
| BR-010 | Không đổi tốc độ clip trong MVP (Q6). |
| BR-011 | File xuất duy nhất: MP4, video H.264, audio AAC (Q8). |
| BR-012 | MVP chỉ chạy macOS 13+ Apple Silicon (Q2). |
| BR-013 | Project là 1 file JSON tham chiếu media gốc, không copy media (Q7). |

## Success metrics
Ngưỡng lấy từ [BS §5]; số có "(mục tiêu, chốt sau spike)" chưa được đo.

| Chỉ số | Ngưỡng | AC |
|---|---|---|
| FPS preview (2 track 1080p30 + 3 chữ + 2 audio, M2 16 GB) | ≥ 30 fps, rơi khung ≤ 5% | AC-015 |
| Seek | p95 ≤ 200 ms | AC-016 |
| Preview so với export | SSIM ≥ 0,95 trên 20 khung | AC-017, AC-027 |
| Thời gian export project 5 phút 1080p30 (M2 16 GB) | ≤ 2,5 phút (mục tiêu, chốt sau spike) | AC-030 |
| Lệch tiếng/hình | ≤ 1 khung sau 60 phút | AC-036 |
| Mất dữ liệu khi crash | ≤ 30 s thao tác | AC-004 |
| Bộ cài | Gatekeeper chấp nhận trên macOS sạch | AC-035 |
| Usability | Bài dựng chuẩn ≤ 10 phút, ≥ 4/5 người test | AC-038 |

"Bài dựng chuẩn": 3 clip, trim/split, 1 tiêu đề, phụ đề SRT, nhạc nền, 1 crossfade, export 1080p MP4 [BS §1.4].
Chưa có chỉ số kinh doanh (số user, doanh thu): xem OQ-005.

## Assumptions (A-NNN)
| ID | Giả định | Nếu sai thì |
|---|---|---|
| A-001 | Team 2-3 dev TS, MVP 10-12 tuần lịch gồm 1 tuần spike (Q9) | Ít người hơn: cắt FR Should (OQ-005) |
| A-002 | Media nguồn chủ yếu là video điện thoại H.264/HEVC, có thể VFR, tới 4K | ProRes/RAW: cần pipeline khác |
| A-003 | Một người dùng, một máy, offline | Có cộng tác: cần backend |
| A-004 | Tỉ lệ khung chọn khi tạo project, không đổi trong MVP | Cho đổi: phải tính lại toạ độ chữ |
| A-005 | Chữ và phụ đề cần hiển thị đúng dấu tiếng Việt; font đóng gói kèm app | Font hệ thống: preview/export có thể lệch (OQ-007) |
| A-006 | UI tiếng Việt và tiếng Anh, chuỗi tách ra file i18n | Một ngôn ngữ: bớt việc, không đổi kiến trúc (OQ-015) |
| A-007 | File SRT nhập vào là UTF-8 (có/không BOM) hoặc UTF-16 LE/BE có BOM, tối đa 10 MiB và 20000 cue hợp lệ | SRT Windows-1258: bị từ chối `SRT_ENCODING_UNSUPPORTED`, người dùng đổi sang UTF-8 (OQ-012 DECIDED 2026-11-27, không dò encoding) |
| A-008 | Auto-update qua feed HTTPS của nhà phát hành | Chưa có hạ tầng: OQ-008 |
