# Acceptance Criteria

> Owner: `business-analyst` · Status: DRAFT v0.1 — 2026-11-11

Quy ước:
- Cột "Story" ghi `US / FR (NFR)` mà AC kiểm chứng.
- Máy chuẩn: **Apple M2 16 GB (8 lõi), macOS 13+** (gọi tắt "M2 16 GB"). Chủ sản phẩm chốt 2026-11-27: máy M1 và máy 8 GB không được kiểm và không được cam kết cho MVP; mọi AC hiệu năng đo trên máy chuẩn. Ngưỡng hiệu năng từ [BS §5], số ngưỡng không đổi.
- "(mục tiêu, chốt sau spike)" = ngưỡng chưa đo, spike 1 tuần (ADR-001) sẽ xác nhận hoặc sửa; xem OQ-001, OQ-002.
- SSIM đo bằng filter `ssim` của FFmpeg: khung export so với ảnh chụp preview cùng timestamp, cùng độ phân giải.
- "Lệch ±0 khung": trích khung từ file export bằng `ffmpeg`, so chỉ số khung với timeline.

## Criteria

| ID | Story | Given | When | Then |
|---|---|---|---|---|
| AC-001 | US-001 / FR-001, FR-029 | App vừa mở | Tạo project chọn 9:16, 30 fps, rồi lưu | File JSON có `schemaVersion: 1`, `settings.width=1080`, `height=1920`, `fps=30`; preview hiển thị khung dọc |
| AC-002 | US-002 / FR-001 | Project có 10 clip, 3 text, 20 cue, 2 transition | Lưu, đóng app, mở lại | State sau khi mở deep-equal state trước khi lưu; mọi trường thời gian giữ nguyên giá trị µs |
| AC-003 | US-002 / FR-001 | File project có `schemaVersion` lớn hơn bản app hỗ trợ | Mở file | Báo lỗi `PROJECT_SCHEMA_UNSUPPORTED`; file không bị ghi; app không crash |
| AC-004 | US-003 / FR-002, NFR-008 | Đang dựng, thao tác cuối cách autosave gần nhất ≤ 30 s | `kill -9` tiến trình app rồi mở lại | Hiện đề nghị khôi phục; chọn khôi phục thì mất ≤ 30 s thao tác |
| AC-005 | US-004 / FR-003 | Project tham chiếu 5 file; cả 5 đã chuyển sang thư mục khác | Mở project, chọn thư mục mới trong hộp thoại relink | Cả 5 asset được relink tự động theo fingerprint; không còn asset thiếu |
| AC-006 | US-004 / FR-003 | Asset thiếu; người dùng chọn file có fingerprint khác | Xác nhận relink | Hiện cảnh báo `FINGERPRINT_MISMATCH`; chỉ relink khi người dùng xác nhận lần 2 |
| AC-007 | US-005 / FR-004 | Project mới, thực hiện 50 thao tác sửa | Undo 50 lần, rồi redo 50 lần | Sau undo: state bằng state ban đầu; sau redo: bằng state cuối |
| AC-008 | US-006 / FR-005, FR-006 | Clip điện thoại 4K HEVC VFR dài 60 s | Import | Asset vào media bin ≤ 2 s kèm metadata; proxy CFR tạo xong ≤ 30 s (mục tiêu, chốt sau spike), có tiến độ; `ffprobe` proxy báo CFR đúng fps project |
| AC-009 | US-006 / FR-005, NFR-007 | File hỏng hoặc định dạng không hỗ trợ | Import | Báo `MEDIA_PROBE_FAILED` hoặc `MEDIA_UNSUPPORTED` cho riêng file đó; các file khác vẫn import; app tiếp tục chạy |
| AC-010 | US-006 / FR-007 | Clip đã import | Đặt clip lên timeline | Thumbnail và waveform hiển thị ≤ 5 s sau khi import xong (mục tiêu); lần mở sau đọc từ cache, không chạy lại FFmpeg |
| AC-011 | US-007 / FR-008, FR-012 | Project 30 fps, snap bật | Kéo clip thả ở vị trí bất kỳ | `timelineStartUs` = `round(n × 1e6 / fps)` với n nguyên; thả gần mép clip khác (≤ 8 px) thì dính mép |
| AC-012 | US-008 / FR-009, NFR-006 | Clip có khung đánh số | Trim đầu 15 khung, cuối 10 khung, export | Khung đầu/cuối của đoạn trong file export đúng khung mong đợi, lệch ±0 khung |
| AC-013 | US-009 / FR-010, NFR-006 | Clip trên timeline, playhead giữa clip | Split | Có 2 clip; `sourceOutUs` clip 1 = `sourceInUs` clip 2; export không lặp, không thiếu khung tại điểm cắt |
| AC-014 | US-010 / FR-011 | 3 clip liền nhau A-B-C | Xoá B với ripple bật, export | C bắt đầu đúng tại cuối A; file export không có khung đen giữa A và C |
| AC-015 | US-011 / FR-013, NFR-001 | Project 2 track video 1080p30 (proxy) + 3 text + 2 audio, M2 16 GB | Phát 60 s | ≥ 30 fps trung bình, rơi khung ≤ 5% (đếm bằng `requestVideoFrameCallback`) |
| AC-016 | US-011 / FR-013, NFR-002 | Cùng project AC-015 | 50 lần seek ngẫu nhiên | p95 thời gian tới khi khung đúng hiển thị ≤ 200 ms |
| AC-017 | US-012 / FR-014, NFR-004 | Text overlay có dấu tiếng Việt, đặt vị trí/màu/thời gian | Export 1080p | Chữ chỉ xuất hiện trong khoảng thời gian đặt; SSIM preview vs export ≥ 0,95 trên 20 khung mẫu |
| AC-018 | US-013 / FR-015 | File SRT UTF-8 100 cue, trong đó 2 cue sai timestamp | Import | 98 cue vào track, thời gian ms → µs chính xác (ms × 1000); kết quả import trả cảnh báo (`data.warnings`) nêu số dòng của 2 cue lỗi (`SRT_PARSE_ERROR` chỉ trả khi không có cue hợp lệ nào: `src/main/subtitle/subtitle-service.ts:65,68`) |
| AC-019 | US-013 / FR-016 | Track phụ đề có cue | Sửa text và dời thời gian 1 cue | Preview hiển thị nội dung mới đúng khoảng thời gian mới; undo khôi phục giá trị cũ |
| AC-020 | US-014 / FR-017 | SRT hợp lệ đã import | Export SRT | Import lại file vừa export cho ra cùng danh sách cue (text, start, end) |
| AC-021 | US-015 / FR-018, NFR-004 | Track phụ đề có cue | Export với burn-in bật; lần 2 với burn-in tắt | Lần 1: phụ đề xuất hiện, SSIM vs preview ≥ 0,95 trên khung có phụ đề; lần 2: không có phụ đề |
| AC-022 | US-016 / FR-019 | Timeline 5 phút, nhạc nền 7 phút | Export | Audio export có nhạc trộn với tiếng clip; thời lượng audio = thời lượng timeline (±1 khung) |
| AC-023 | US-017 / FR-020 | Clip có tiếng chuẩn (sine 1 kHz) | Đặt gain clip -6 dB, export | Mức đo bằng `volumedetect`/`ebur128` thấp hơn bản 0 dB 6 ± 0,5 dB; mute track thì im lặng |
| AC-024 | US-018 / FR-021, NFR-005 | Clip video có tiếng | Detach audio | Xuất hiện clip audio cùng `timelineStartUs` và độ dài; clip video không còn phát tiếng; export lệch tiếng/hình ≤ 1 khung |
| AC-025 | US-019 / FR-022 | Clip nhạc, fade in 1 s, fade out 1 s | Export | RMS 10 ms đầu < -50 dBFS; biên độ tăng đơn điệu trong 1 s đầu; 10 ms cuối < -50 dBFS |
| AC-026 | US-020 / FR-023, NFR-004 | Clip video, brightness/contrast/saturation khác mặc định | Export | SSIM preview vs export ≥ 0,95 trên 20 khung; nút reset trả 3 giá trị về mặc định |
| AC-027 | US-021 / FR-024, NFR-004 | Clip A 4K HEVC 30 fps, clip B 1080p H.264 60 fps, crossfade 1 s | Export project 30 fps | Export thành công; thời lượng = A + B − 1 s; SSIM preview vs export ≥ 0,95 trong vùng chuyển cảnh |
| AC-028 | US-022 / FR-025 | Fade from black 1 s ở clip đầu, fade to black 1 s ở clip cuối | Export | Khung đầu và khung cuối có luma trung bình (Y) ≤ 20; độ sáng tăng/giảm đơn điệu trong 1 s |
| AC-029 | US-023 / FR-026 | Project hợp lệ | Export lần lượt 3 preset | `ffprobe`: video `h264`, audio `aac`, kích thước 1920×1080 / 1280×720 / 1080×1920, fps = fps project, CFR, container MP4 |
| AC-030 | US-023 / FR-026, NFR-003 | Project 5 phút 1080p30, 2 track, 10 text, 50 cue, M2 16 GB | Export preset 1080p, chất lượng mặc định | Thời gian ≤ 2,5 phút (mục tiêu, chốt sau spike: OQ-002) |
| AC-031 | US-023 / FR-027 | Cùng project | Export ở mức chất lượng Thấp và Cao | Bitrate trung bình mức Cao > mức Thấp; cả hai file phát được trong QuickTime |
| AC-032 | US-024 / FR-028 | Export đang chạy | Theo dõi rồi bấm Huỷ ở 50% | Tiến độ cập nhật ≥ 1 lần/s; sau Huỷ tiến trình FFmpeg dừng ≤ 2 s; không còn file output dở |
| AC-033 | US-026 / NFR-007 | Export đang chạy | `kill -9` tiến trình `ffmpeg` | UI hiện `FFMPEG_CRASHED`, vẫn phản hồi; project không đổi; có thể export lại |
| AC-034 | US-025 / NFR-009 | Bản build phát hành | Chạy `ffmpeg -buildconf` bundle kèm; mở About | Không có `--enable-gpl`, `--enable-nonfree`, `libx264`, `libx265`; About hiển thị notice FFmpeg LGPL 2.1+ và link mã nguồn + dòng configure |
| AC-035 | US-025 / NFR-010, NFR-014 | DMG phát hành, máy macOS 13 arm64 sạch | Cài và mở app | `spctl --assess --type execute` chấp nhận; `codesign --verify --deep --strict` pass; `ffmpeg`/`ffprobe` trong bundle có chữ ký + hardened runtime |
| AC-036 | US-026 / NFR-005 | Clip test 60 phút có bíp + nháy hình mỗi 10 s | Import, export 1080p30 | Lệch tiếng/hình ở cuối file ≤ 1 khung |
| AC-037 | US-026 / FR-006, NFR-005 | Clip điện thoại VFR 5 phút | Import, export | Lệch tiếng/hình ≤ 1 khung trên toàn file; output CFR |
| AC-038 | US-023 / NFR-013 | 5 người dùng mới, không hướng dẫn | Làm "bài dựng chuẩn" (BRD Success metrics) | ≥ 4/5 người hoàn thành trong ≤ 10 phút |
| AC-039 | US-026 / NFR-011 | Bản build bất kỳ | Test tự động đọc `webPreferences` của mọi `BrowserWindow` | `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`; renderer chỉ gọi được API trong `docs/API_CONTRACT.md` |
| AC-040 | US-026 / NFR-012 | Project 60 phút, 200 clip, M2 16 GB | Mở project rồi kéo một clip | Mở xong ≤ 3 s; phản hồi kéo ≤ 100 ms (mục tiêu, chốt sau spike) |
| AC-041 | US-002 / FR-030 | Đã mở 3 project, 1 file đã bị xoá | Mở màn hình project gần đây | Hiện 3 mục, mục mất file đánh dấu "không tìm thấy" và gỡ được |
| AC-042 | US-025 / FR-031 | Feed cập nhật có bản mới hơn, có chữ ký hợp lệ | Mở app | Báo có bản mới; tải xong cài khi khởi động lại; bản tải có chữ ký sai thì từ chối cài |

## Coverage
- Mọi US-001..US-026 có ≥ 1 AC. Mọi FR-001..FR-031 có ≥ 1 AC (bảng Traceability trong `requirements/FRD.md`).
- AC phụ thuộc spike: AC-008, AC-010, AC-015, AC-016, AC-030, AC-040.
