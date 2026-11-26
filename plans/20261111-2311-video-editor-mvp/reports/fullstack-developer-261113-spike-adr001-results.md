# P00 spike — báo cáo tổng ADR-001 (đợt 1 + 2A + 2B + 3)

- Ngày: 2026-11-13 · Plan: `plans/20261111-2311-video-editor-mvp/phase-00-spike-adr-001-gate.md` · Task: T-008
- Máy đo: Apple M2, 16 GB, macOS 15.7.4 · Electron 45.3.0 · FFmpeg 9.0.2 LGPL (build riêng) · Playwright 1.65.0
- Quy ước ×1,4: ngưỡng fps F ⇒ M2 phải đạt F×1,4; ngưỡng thời gian T ⇒ M2 phải ≤ T/1,4. Số M1 8 GB chưa đo (đo lại trước P14).
- Lệnh tái lập và số chi tiết nằm trong báo cáo từng đợt (cột "Nguồn"):
  - W1 = `fullstack-developer-261112-spike-wave1-ffmpeg.md`
  - W2A = `fullstack-developer-261112-spike-wave2-preview.md`
  - W2B = `fullstack-developer-261112-spike-wave2-export.md`
  - W3 = `fullstack-developer-261113-spike-wave3-e3-e5.md`

## 1. Kết quả E1-E6

| Mục | Ngưỡng gốc → ngưỡng M2 (×1,4) | Số đo M2 | Kết quả | Nguồn |
|---|---|---|---|---|
| E1 preview 2 track + 3 chữ + crossfade + nhạc, 60 s | ≥30 fps, rơi ≤5% → ≥42 fps, rơi ≤3,57% | Mất khung decoder→canvas: 0,61% / 1,41% ở tốc độ 1,0×; 1,58% / 1,65% khi stress 1,4× tốc độ (41,3 fps hiệu dụng). Chi phí dựng 1 khung p95 1,5 ms | **PASS, cần chủ chấp nhận metric** (xem Q1) | W2A §1, §2, §6 |
| E2 50 seek ngẫu nhiên | p95 ≤200 ms → ≤143 ms | p95 31,8 ms | **PASS** | W2A |
| E3 SSIM export vs preview, 20 khung | mọi khung ≥0,95 | Proxy 720p (mặc định): min 0,8198, 13/20 trượt. Sau 1 vòng sửa (proxy 1080p): min **0,9338** ở t=9,9 s, mean 0,9685, **19/20** đạt. PM tính lại khung t=9,9 s: `All:0.933800` (khớp) | **FAIL (trượt 1/20 khung)** | W3 |
| E4 export 5 phút 1080p30 | ≤150 s → ≤107 s | Graph đơn 162,6 s (FAIL); export theo segment (15×20 s + concat copy) **75,5 s** | **PASS khi export theo segment** | W2B |
| E5 DMG ký + notarize + `spctl` trên máy sạch | `accepted`, exit 0 | DMG chưa ký build được (exit 0), 130.540.245 B = 124,5 MiB. Máy này có 0 identity "Developer ID Application". ffmpeg + 7 dylib đã chuyển sang `@rpath`, chạy được trong app | **BLOCKED** (chờ chủ ký) | W3, `spike/sign/owner-signing-checklist.md` |
| E6 RAM/thời gian graph nhiều clip | 50 clip ≤4 GB RSS | 50 clip 3,4 GB OK; 100 clip 7,2 GB bị swap; 200 clip treo | **PASS ở 50 clip; phase 08 bắt buộc export theo segment** | W2B |

## 2. Mục thêm

| Mục | Kết quả | Nguồn |
|---|---|---|
| Gate giấy phép FFmpeg | PASS: buildconf không có `enable-gpl`, `nonfree`, `libx26*`. sha256 8c3850…002e | W1 |
| OQ-016 filter màu | `eq` chỉ có khi build GPL (`eq_filter_deps="gpl"`). Dùng `lutyuv=y='clip((val-128)*C+128+255*B,minval,maxval)',hue=s=S`, sai lệch ≤1 LSB trên 10 tổ hợp. Shader P12 phải tính trong YCbCr | W1 |
| OQ-013 `QUALITY_MAP` | `-q:v` tăng đơn điệu: q45/60/70 (chỉ arm64), dự phòng `-b:v`. Footage thật ở q60 cho 12-16 Mbps, khoảng 3× ước lượng đợt 1 ⇒ phải chỉnh lại map ở P08 | W1, W2B |
| Đọc graph từ file | `-/filter_complex <file>` chạy được; `-filter_complex_script` đã bị bỏ | W1 |
| Protocol Range | PASS với handler 206 viết tay; `net.fetch(file://)` bỏ qua header Range | W2A |
| AC-008 proxy 4K HEVC 60 s | 10,7 s (ngưỡng M2 ≤21 s) PASS. Nguồn là file đã chuyển đổi, CFR; chưa thử HEVC VFR gốc của iPhone | W2A |
| AC-010 thumbnail + waveform | Từ proxy 1,3 s PASS; từ nguồn 4K 9,1 s FAIL | W2A |
| AC-040 mở 200 clip / kéo | Mở 17,9 ms; kéo p95 16 ms. PASS | W2A |
| OQ-014 kích thước DMG | 124,5 MiB chưa ký (Electron 45 + ffmpeg 21 MB). Chưa có ngưỡng | W3 |
| Bước 18 VideoToolbox trên `macos-15` CI | **BLOCKED**: chưa được phép push `spike/adr-001` | — |

## 3. Áp luật go/no-go (phase-00 §Go/no-go)

- E1 PASS (với điều kiện chủ chấp nhận metric Q1), E2 PASS ⇒ **không có điều kiện NO-GO**. Stack Electron + React/TS + FFmpeg LGPL CLI đứng vững.
- E3 FAIL ⇒ **GO có điều kiện**: giữ stack, nhưng xem lại ADR-004 (renderer preview) và ADR-005 (export) trước P07/P08.
- E5 BLOCKED vì tài khoản ⇒ không chặn GO.
- E4 đạt nhờ export theo segment; E6 bắt buộc segment; AC-010 trượt khi đọc từ nguồn 4K ⇒ không chặn. Chủ chọn sửa ngưỡng AC hoặc giao việc cho phase.
- **Đề xuất: GO có điều kiện.** ADR-001 chuyển sang Accepted; mở P01 ‖ P02. Kèm 4 việc bắt buộc:
  1. ADR-004/005 xem lại trước P07/P08. Chẩn đoán E3: proxy 720p phóng lên 1,5× là nguyên nhân chính (round-trip 720p của chính khung export chỉ cho 0,919). Phần còn lại ở t=9,9 s nghi do preview (WebGL bilinear) và export (swscale bicubic) co ảnh bằng bộ lọc khác nhau; chưa chứng minh. Hướng xử lý: khi tạm dừng, preview đọc từ nguồn hoặc proxy 1080p; dùng cùng bộ lọc co ảnh ở hai phía; đo lại E3 trong golden test của P07.
  2. Phase 08 dùng export theo segment (E4, E6).
  3. Chỉnh lại `QUALITY_MAP` theo footage thật (P08).
  4. Thumbnail và waveform luôn sinh từ proxy (AC-010). P13 phải ghi lại install_name (đã có script `spike/sign/stage-ffmpeg.sh`).

## 4. Đề xuất ngưỡng AC (chờ chủ duyệt)

- AC-008: giữ ≤30 s. Đo lại với HEVC VFR gốc của iPhone trước P14.
- AC-010: ≤5 s, đo **từ proxy**. Sinh thumbnail và waveform sau khi tạo proxy.
- AC-015 (E1): đo bằng "mất khung decoder→canvas ≤5%". Hệ số ×1,4 chứng minh bằng stress 1,4× tốc độ.
- AC-030: ≤150 s, ghi rõ cách đo là **export theo segment**.
- AC-040: giữ nguyên (dư rất nhiều).

## 5. Chưa kiểm chứng

- M1 8 GB; VM macOS 13; ký, notarize và `spctl` thật; library validation của ffmpeg sau khi ký.
- E1/E2 với proxy 1080p.
- Nguyên nhân còn lại của E3 ở t=9,9 s.
- VideoToolbox trên runner CI.
- Không xác nhận được máy cắm sạc. Load lúc đo E3 là 1,6-3,9; các con số nên coi là cận trên.

## 6. Câu hỏi cho chủ sản phẩm

1. Chấp nhận metric E1 "mất khung decoder→canvas + stress 1,4× tốc độ", thay cho "≥42 fps tuyệt đối"?
   - Khuyến nghị: chấp nhận. Nội dung 30 fps không bao giờ cho ra 42 fps tuyệt đối. Khung nào cũng tới canvas (mất ≤1,65%).
   - Hệ quả nếu chọn sai: không chấp nhận thì E1 FAIL về hình thức ⇒ NO-GO sai cho một stack thật ra đủ nhanh. Chấp nhận mà metric có lỗ hổng thì giật hình sẽ lộ ở M1 8 GB trước P14 (vẫn kịp đổi).
   - Độ tin cậy: cao (số đo 2 lần, chi phí dựng khung p95 1,5 ms).
2. E3: chốt GO có điều kiện ngay, hay thêm 1 vòng spike sửa bộ lọc co ảnh?
   - Khuyến nghị: GO có điều kiện ngay. Đưa việc sửa vào phần xem lại ADR-004/005 trước P07. Luật phase không cho vòng tối ưu cho E3, và E3 không quyết stack.
   - Hệ quả nếu chọn sai: chạy thêm vòng spike thì P01/P02 trễ khoảng 1 ngày mà quyết định vẫn y nguyên. Bỏ qua hẳn E3 thì WYSIWYG (R-001) lộ ở P07, sửa tốn hơn.
   - Độ tin cậy: trung bình (chưa chứng minh nguyên nhân ở t=9,9 s).
3. E5: ai ký thật và khi nào?
   - Khuyến nghị: chủ chạy `spike/sign/owner-signing-checklist.md` trên máy có chứng chỉ Developer ID, gửi lại 5 dòng kết quả. Làm trước P13, không chặn P01.
   - Hệ quả nếu chọn sai: để tới P13 mới ký thì lỗi Gatekeeper hay library validation với ffmpeg lộ muộn, phải sửa gấp lúc release.
   - Độ tin cậy: cao.
4. Cho push nhánh `spike/adr-001` để đo VideoToolbox trên CI (bước 18)?
   - Khuyến nghị: cho phép trước khi P01 chốt runner (D4). Nếu không, chạy integration/golden test trên máy M2 tự host.
   - Hệ quả nếu chọn sai: chọn runner `macos-15` mà VideoToolbox không chạy được thì CI golden đỏ, phải đổi runner giữa P01.
   - Độ tin cậy: thấp (CHƯA XÁC MINH).
