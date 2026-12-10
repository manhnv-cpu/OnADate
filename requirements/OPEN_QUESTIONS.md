# Open Questions

> Owner: `business-analyst` · Status: DRAFT v0.1 — 2026-11-11

Câu hỏi Blocking Q0-Q6 đã được chủ sản phẩm trả lời (T-003, `PROJECT_STATUS.md`). Dưới đây là câu hỏi còn lại.
Không câu nào đổi phạm vi MVP; OQ-001 chặn việc chuyển ADR-001 sang Accepted. Nguồn [BS]/[RS] như trong `requirements/BRD.md`.

## Questions

| ID | Question | Impact (Blocking/High/Low) | Options | Suggested default | Status | Answer |
|---|---|---|---|---|---|---|
| OQ-001 | Electron 45 có đạt preview ≥ 30 fps, seek p95 ≤ 200 ms trên máy chuẩn Apple M2 16 GB (chủ sản phẩm 2026-11-27; M1 không kiểm)? | Blocking (ADR-001) | Đạt → A · Không đạt → engine native/Qt+MLT | Chạy spike 1 tuần | OPEN | |
| OQ-002 | Ngưỡng export project 5 phút 1080p30 | High | ≤ 0,5× / ≤ 1× thời lượng | ≤ 2,5 phút (0,5×) | OPEN | |
| OQ-003 | Quy tắc ký/hardened runtime/notarize cho `ffmpeg`/`ffprobe` lồng trong bundle | High | Ký trong-ra-ngoài thủ công / qua `@electron/osx-sign` | Thử notarize từ tuần 1 spike | OPEN | |
| OQ-004 | Nghĩa vụ patent H.264/AAC khi bán thương mại | High | Miễn phí / bán; hỏi luật sư | Hỏi luật sư trước khi bán | OPEN | |
| OQ-005 | Điểm khác biệt so với iMovie/CapCut và chỉ số kinh doanh | High | Tiếng Việt-first / offline-privacy / workflow phụ đề / khác | Chọn 1 điểm trước khi code | OPEN | |
| OQ-006 | Độ phân giải proxy và có bắt buộc proxy cho mọi clip | High | 540p / 720p; mọi clip / chỉ > 1080p hoặc VFR | 720p, mọi clip video | OPEN | |
| OQ-007 | Font đóng gói cho chữ/phụ đề (giấy phép, hỗ trợ tiếng Việt) | High | 2-4 font OFL / font hệ thống | 3 font OFL có dấu tiếng Việt | DECIDED 2026-11-27 | 6 file TTF đóng gói, giấy phép OFL-1.1: Be Vietnam Pro, Noto Sans, Noto Serif, mỗi họ Regular + Bold; không subset; rasterizer không dùng font hệ thống (ADR-005) |
| OQ-008 | Cơ chế + hạ tầng auto-update | High | `electron-updater` + feed HTTPS (S3/GitHub Releases) / Sparkle | `electron-updater` + feed HTTPS | OPEN | |
| OQ-009 | WebCodecs H.264 trong Electron 45 có dùng được làm đường lui seek? | Low | Có / không | Không dùng ở MVP | OPEN | |
| OQ-010 | Hiệu năng `xfade`/`filter_complex` với 50-200 clip | High | 1 graph / render từng đoạn rồi ghép | 1 graph, benchmark trong spike | DECIDED 2026-11-24 | Export theo đoạn: render từng đoạn, ghép bằng concat demuxer `-c copy`. Bằng chứng spike: E4 một graph 162,6 s > 150 s (5 phút 1080p30); E6 100 clip dùng 7,2 GB RAM |
| OQ-011 | Ghim phiên bản FFmpeg: 9.0.2 hay nhánh 8.1.x | Low | 9.0.2 / 8.1.3 | 9.0.2 | OPEN | |
| OQ-012 | Hỗ trợ SRT không phải UTF-8 (Windows-1258, UTF-16) | Low | Chỉ UTF-8 / dò encoding | UTF-8 + UTF-16 BOM; khác thì báo lỗi | DECIDED 2026-11-27 | Nhận UTF-8 có/không BOM và UTF-16 LE/BE có BOM; encoding khác báo `SRT_ENCODING_UNSUPPORTED` |
| OQ-013 | Ánh xạ thanh chất lượng sang `h264_videotoolbox` | High | `-q:v` constant quality / `-b:v` theo mức | Bitrate 3 mức theo preset | OPEN | |
| OQ-014 | Mục tiêu kích thước bộ cài | Low | Không giới hạn / ≤ 200 MB | Đo trong spike, ghi lại | OPEN | |
| OQ-015 | Ngôn ngữ UI MVP | Low | VI / EN / cả hai | Cả hai, i18n từ đầu | OPEN | |
| OQ-016 | Filter chỉnh màu nào có trong build LGPL | High | `eq` / `lutyuv`+`hue` / `colorlevels` | Kiểm `ffmpeg -filters` trên build LGPL trước khi chốt | OPEN | |
| OQ-017 | Giới hạn dung lượng cache proxy | Low | Không giới hạn / LRU N GB | LRU 20 GB, chỉnh trong Settings | OPEN | |

## Chi tiết

**OQ-001 — Spike preview Electron (ADR-001).**
- Khuyến nghị: spike 1 tuần, 1 dev, theo [BS §4.3]; tiêu chí thoát ghi trong ADR-001.
- Hệ quả nếu chọn sai: chốt Electron mà preview không đạt thì phải thay engine preview sau khi đã viết timeline UI (mất nhiều tuần).
- Độ tin cậy: thấp (chưa đo).

**OQ-002 — Ngưỡng thời gian export.**
- Khuyến nghị: giữ ≤ 0,5× thời lượng (5 phút → ≤ 2,5 phút) như [BS §5], đo lại trong spike với `h264_videotoolbox`.
- Hệ quả nếu chọn sai: ngưỡng quá chặt làm AC-030 fail giả; quá lỏng thì creator chờ lâu, mất lợi thế.
- Độ tin cậy: thấp.

**OQ-003 — Ký binary lồng.**
- Khuyến nghị: đọc tài liệu Apple "Notarizing macOS software before distribution" (chưa tải được ở [RS Q2]), thử notarize DMG có `ffmpeg` ngay trong spike.
- Hệ quả nếu chọn sai: Gatekeeper chặn app hoặc notarize fail sát ngày phát hành.
- Độ tin cậy: thấp (CHƯA XÁC MINH ở nguồn chính).

**OQ-004 — Patent H.264/AAC.**
- Khuyến nghị: hỏi luật sư trước khi bán; MVP miễn phí/nội bộ vẫn ghi nhận rủi ro. Đây không phải tư vấn pháp lý.
- Hệ quả nếu chọn sai: nghĩa vụ phí bản quyền bất ngờ sau khi bán [RS Q1].
- Độ tin cậy: thấp (ffmpeg.org: "We do not know, we are not lawyers").

**OQ-005 — Điểm khác biệt.**
- Khuyến nghị: chủ sản phẩm chọn 1 điểm khác biệt đo được (ví dụ workflow phụ đề tiếng Việt nhanh) và 1 chỉ số kinh doanh.
- Hệ quả nếu chọn sai: 10-12 tuần ra sản phẩm ngang công cụ miễn phí, không ai chuyển sang [BS Q0].
- Độ tin cậy: thấp.

**OQ-006 — Proxy.**
- Khuyến nghị: proxy 720p CFR cho mọi clip video (seek đều, phát được mọi codec, chuẩn hoá VFR).
- Hệ quả nếu chọn sai: 540p làm chữ nhỏ trong preview khó đọc; bỏ proxy cho clip 1080p thì clip VFR/HEVC seek chậm, lệch tiếng (R-004).
- Độ tin cậy: trung bình.

**OQ-007 — Font.**
- Quyết định (DECIDED 2026-11-27, chủ sản phẩm duyệt): đóng gói 6 file TTF giấy phép OFL-1.1 (Be Vietnam Pro, Noto Sans, Noto Serif; Regular + Bold), không subset để tránh câu hỏi Reserved Font Name; rasterizer chỉ dùng font đóng gói (ADR-005). Trạng thái: file font và `licenses/fonts/` thêm ở P10, chưa có trong repo; kích thước thật đo ở P10 (OQ-014 vẫn mở).
- Khuyến nghị (lúc hỏi): đóng gói 3 font giấy phép OFL có đủ dấu tiếng Việt; rasterizer chỉ dùng font đóng gói (ADR-005).
- Hệ quả nếu chọn sai: dùng font hệ thống thì project mở trên máy khác hiển thị khác; font không đủ glyph làm vỡ dấu.
- Độ tin cậy: trung bình.

**OQ-008 — Auto-update.**
- Khuyến nghị: `electron-updater` (electron-builder) + feed HTTPS tĩnh; bản cập nhật phải được ký.
- Hệ quả nếu chọn sai: không có kênh vá lỗi FFmpeg/bảo mật sau phát hành; đổi cơ chế sau phải phát hành lại thủ công.
- Độ tin cậy: thấp (chưa nghiên cứu, chưa có trong [RS]).

**OQ-009 — WebCodecs.**
- Khuyến nghị: không dùng ở MVP; chỉ xét nếu spike cho thấy `<video>` seek không đạt AC-016.
- Hệ quả nếu chọn sai: dựa vào WebCodecs mà Electron không hỗ trợ H.264 thì phải viết lại preview [RS câu hỏi 5].
- Độ tin cậy: thấp-trung bình (CHƯA XÁC MINH).

**OQ-010 — Hiệu năng filter graph.**
- Quyết định (DECIDED 2026-11-24, chủ sản phẩm duyệt): export theo đoạn. Một job chạy nhiều tiến trình ffmpeg tuần tự: audio render một lần toàn thời lượng; video chia đoạn ~25 s trong [20, 30] s, cắt trên lưới khung ở chỗ không có chuyển cảnh hay chữ đi qua; nối bằng concat demuxer `-c copy`. Project không có tiếng xuất MP4 chỉ có video. Trạng thái: lên kế hoạch trong P08 (`phase-08-segment-export.md`), chưa có trong `src/`.
- Bằng chứng (spike P00, M2, `plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261112-spike-wave2-export.md`): E4 export 5 phút 1080p30 một graph 162,6 s (trượt AC-030 ≤ 150 s) so với 15 đoạn + concat `-c copy` 75,5 s, RSS đỉnh 0,89 GB; E6 một graph xfade 50 clip 3,41 GB, 100 clip 7,16 GB (swap), 200 clip dừng ở khung 189; concat 50 clip 8,11 GB.
- Hệ quả nếu đổi lại sang một graph: AC-030 trượt, project 100+ clip ngốn 7 GB trở lên hoặc bị kết thúc giữa chừng. Cắt đoạn sai biên thì lộ mối nối (khung giật, tiếng click, chữ cắt đôi): P08 kiểm bằng test mã khung và lệch A/V qua mọi mối nối.
- Độ tin cậy: cao cho kết luận trên M2; số liệu hiệu năng đo trên máy chuẩn M2 16 GB ở T-025 (M1 không kiểm, chủ sản phẩm 2026-11-27); giới hạn fd với 200+ clip kiểm ở P14.

**OQ-011 — Phiên bản FFmpeg.**
- Khuyến nghị: 9.0.2 (latest stable trên ffmpeg.org, 2026-09-18 [RS Q1]); ghim tag `n9.0.2`, cập nhật theo bản vá bảo mật.
- Hệ quả nếu chọn sai: nhánh cũ thiếu bản vá demuxer; nhảy major giữa chừng đổi hành vi filter.
- Độ tin cậy: trung bình.

**OQ-012 — Encoding SRT.**
- Quyết định (DECIDED 2026-11-27, chủ sản phẩm duyệt): nhận UTF-8 (có hoặc không BOM) và UTF-16 LE/BE có BOM; mọi encoding khác trả `SRT_ENCODING_UNSUPPORTED` (mã đã có trong `src/shared/ipc-error-codes.ts`), không phải `SRT_PARSE_ERROR` như đề xuất ban đầu, để người dùng biết cần chuyển file sang UTF-8. Trạng thái: bộ giải mã nằm ở P10, chưa có trong `src/`.
- Khuyến nghị (lúc hỏi): nhận UTF-8 (có/không BOM) và UTF-16 có BOM; còn lại báo lỗi kèm gợi ý chuyển UTF-8.
- Hệ quả nếu chọn sai: phụ đề tiếng Việt từ công cụ cũ hiện ký tự lỗi.
- Độ tin cậy: thấp.

**OQ-013 — Thanh chất lượng.**
- Khuyến nghị: ánh xạ sang bitrate đích theo preset (ví dụ 1080p: 6/10/16 Mbps); chỉ dùng `-q:v` nếu spike chứng minh `h264_videotoolbox` hỗ trợ trên Apple Silicon.
- Hệ quả nếu chọn sai: thanh chất lượng không đổi gì, hoặc file quá lớn để tải lên.
- Độ tin cậy: thấp (CHƯA XÁC MINH, không có trong [RS]).

**OQ-014 — Kích thước bộ cài.**
- Khuyến nghị: không đặt ngưỡng cứng; đo trong spike (runtime Electron darwin-arm64 zip 121.100.277 B [RS Q6] + FFmpeg).
- Hệ quả nếu chọn sai: kỳ vọng sai về dung lượng tải/cập nhật.
- Độ tin cậy: thấp.

**OQ-015 — Ngôn ngữ UI.**
- Khuyến nghị: VI + EN, mọi chuỗi qua file i18n từ ngày đầu.
- Hệ quả nếu chọn sai: chuỗi viết cứng phải tách lại sau; chi phí nhỏ.
- Độ tin cậy: trung bình.

**OQ-016 — Filter chỉnh màu trong build LGPL.**
- Khuyến nghị: trước khi viết shader, chạy `ffmpeg -filters` trên build LGPL; nếu `eq` không có (có thể phụ thuộc `--enable-gpl`, CHƯA XÁC MINH) thì dùng tổ hợp filter LGPL và viết shader preview khớp công thức đó.
- Hệ quả nếu chọn sai: chọn filter GPL thì vi phạm BR-006; đổi filter sau thì golden test SSIM phải làm lại.
- Độ tin cậy: thấp.

**OQ-017 — Cache proxy.**
- Khuyến nghị: LRU theo dung lượng, mặc định 20 GB, có nút xoá cache.
- Hệ quả nếu chọn sai: đầy ổ máy 256 GB, hoặc proxy bị xoá liên tục làm import lại chậm.
- Độ tin cậy: thấp.
