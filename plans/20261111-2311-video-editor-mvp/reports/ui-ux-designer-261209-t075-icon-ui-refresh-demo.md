# T-075 · Làm mới giao diện BETO + 3 phương án biểu tượng (demo, chỉ thiết kế)

## Summary
- Mode: design · Target: demo làm mới màn dựng BETO + biểu tượng app · Stack: html (tĩnh, chạy offline)
- Direction: "Phòng dựng ánh đèn tungsten". Panel bo tròn nổi trên nền khung tối hơn. Màu hổ phách chỉ dùng cho nút chính, vùng chọn và timecode. Đầu phát đỏ, clip video vẽ như cuộn phim. · Guidelines: proposed (token bên dưới; `docs/design-guidelines.md` chưa có)
- Files: tất cả nằm trong OWNED: yes. 1 demo HTML, 1 trang xem biểu tượng, 3 SVG, 18 PNG biểu tượng, 14 ảnh chụp màn hình, báo cáo này.
- Tokens: font hệ thống (D3). Cỡ chữ 11/12/13/15/20/30, timecode 20. Khoảng cách 4/8/12/16/24/32/40. Bo góc 5/7/12/16. Chuyển động 120 ms (màu), 180 ms (hộp thoại, thẻ), easing cubic-bezier(.2,.8,.2,1). Bảng màu ở §3.
- Validation: 1440×900 và 1100×760 không tràn ngang (`horizontalOverflow=false`, 14/14 ảnh). Không đo 360 px: đây là cửa sổ app desktop. Quét tương phản: 14 trạng thái × 2 theme, 0 nút chữ dưới ngưỡng. Font tiếng Việt: chỉ dùng font hệ thống, không tải font web. Ảnh chụp cho thấy đủ dấu ở cả 2 theme. Reduced motion: có. Ảnh chụp ở `design/refresh/screenshots/`.
- Data used: ui-ux-pro-max: style "Dark Mode (OLED)" (glow nhẹ, focus rõ), product "Developer Tool / IDE" (tối + tối giản), typography "Vietnamese Friendly" (Be Vietnam Pro chỉ cho chữ trên video, theo D3). Giữ token hướng A của T-067 (D1).
- Not done: chưa chạy `impeccable detect` (cần `npx -y`, tức tải gói qua mạng, bị cấm). Dùng bộ quét tương phản tự viết thay thế (§4). Chưa xuất ICNS/`.iconset`. Chưa vẽ bản pixel riêng cho 16 px. Không có ảnh chụp thật. Thumbnail là gradient CSS.

## 1. Định hướng thiết kế (6 dòng)
1. Đối tượng: BETO, app dựng video offline trên macOS (Electron).
2. Người dùng: người Việt làm vlog hoặc clip ngắn trên Mac, không phải dân chỉnh màu chuyên nghiệp.
3. Việc chính của màn dựng: đưa clip lên dòng thời gian, xem kết quả, xuất video.
4. Hướng: giữ cấu trúc và token hướng A (D1). Thêm chiều sâu bằng panel nổi bo 12 px có khoảng cách 8 px, toolbar chia thành các "đảo" nhóm, nút chính có ánh hổ phách, khung xem trước có viền tối.
5. Điểm dễ nhớ: ô timecode kiểu màn hình thiết bị (giếng tối, số hổ phách phát sáng, giữ tối ở cả 2 theme) và clip video dạng cuộn phim.
6. Theme sáng: cùng cấu trúc, panel trắng trên nền xám ấm. Hổ phách vẫn là màu nền nút. Khi dùng làm chữ thì đổi sang `#8A5600`.

## 2. Các tệp đã giao (`plans/20261111-2311-video-editor-mvp/design/refresh/`)
- `editor-ui-refresh-demo.html` (1.125 dòng, 1 tệp, không có URL ngoài). Thanh demo ở trên cùng: Màn hình (Bắt đầu / Màn dựng / Xuất video / Giới thiệu), Giao diện (Tối / Sáng), Dữ liệu (Có dự án / Trống), Trạng thái xuất (Thiết lập / Đang xuất / Xong / Lỗi).
  - Trong app cũng có nút đổi theme (biểu tượng mặt trời / mặt trăng) ở toolbar và ở màn Bắt đầu.
  - Có thể mở thẳng một màn bằng tham số URL: `?screen=…&theme=…&data=…&export=…`.
  - Màn Bắt đầu: tạo dự án ngang 16:9 / dọc 9:16 (mở hộp thoại "Dự án mới": tên, tỉ lệ, khung hình/giây), "Mở dự án…", băng "Khôi phục dự án chưa lưu", 5 thẻ "Gần đây" (có 1 thẻ "Không tìm thấy" kèm "Xoá khỏi danh sách"), trạng thái trống.
  - Màn dựng: đủ tính năng như T-067 (toolbar theo nhóm, thư viện media có cảnh báo và tiến độ proxy, xem trước, nút phát, Thuộc tính với số kiểu vi như "0,10", dòng thời gian 4 track, fade, chồng mờ, đầu phát, phóng to/thu nhỏ, cờ track, thanh trạng thái).
  - Xuất video: Kích thước (Full HD / HD / Dọc), Chất lượng (Thấp / Vừa / Cao), công tắc "Ghi phụ đề vào video". Có 4 trạng thái; bấm "Xuất" chạy tiến độ giả lập.
  - Giới thiệu: 0.1.0, hợp đồng IPC 4, FFmpeg 9.0.2 LGPL-2.1-or-later, lời báo LGPL, nguồn và sha256, dòng cấu hình (đánh dấu là mẫu), bảng giấy phép 10 dòng lấy từ `about-licences.ts`.
  - Nguồn FFmpeg hiện dạng `ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz`, không có scheme, để đạt điều kiện không chứa URL.
  - Hộp thoại: `role="dialog" aria-modal`, Tab không thoát ra ngoài, Esc đóng, focus trả về nút đã mở, nền phía sau đặt `inert`.
- `icon-option-{a,b,c}.svg` theo khung Big Sur (canvas 1024, thân siêu elip n=5 rộng 824, bóng dy 10 / blur 10).
- `icon-option-{a,b,c}-{16,32,128,256,512,1024}.png` (18 tệp), raster bằng headless Chrome từ puppeteer của skill chrome-devtools (không cài thêm gì).
  - Ở 16 và 32 px bỏ các chi tiết `class="fine"` (lỗ phim, sóng âm, lỗ ở thân chữ B), như icon nhỏ của macOS.
- `icon-preview.html`: 3 phương án ở 256/128/32/16 px đúng pixel, trên nền sáng và nền tối. Ảnh 16 px phóng ×8 và 32 px phóng ×4 để soi pixel. Giả lập Dock sáng và tối. Ứng dụng khác chỉ là ô xám, không vẽ logo hãng nào.
- `screenshots/`: `{welcome,editor,export,about}-{dark,light}.png`, `export-progress-{dark,light}.png`, `export-error-dark.png`, `welcome-empty-light.png`, `editor-dark-1100.png`, `icon-preview.png`.

## 3. Token đề xuất (tên mở rộng từ danh sách 14a)
| Token | Tối | Sáng |
|---|---|---|
| --bg / --s1 / --s2 / --s3 | #121110 / #1C1B19 / #252321 / #2F2C29 | #DEDCD8 / #F8F7F5 / #FFFFFF / #EEECE8 |
| --tx / --tx2 / --tx3 | #F2EFE9 / #BDB6AC / #A09A90 | #1A1816 / #4A4640 / #67625A |
| --line / --line-strong | #2E2B28 / #6E6961 | #E1DED9 / #8A857D |
| --primary / --on-primary | #F2B544 / #1E1606 | #F2B544 / #1E1606 |
| --accent-tx (MỚI, hổ phách dùng làm chữ) | #F2B544 | #8A5600 |
| --select / --playhead / --focus | #F2B544 / #FF5B4F / #8AB4FF | #9C6410 / #D93025 / #1D5FD0 |
| --danger / --danger-bg | #FFA294 / #3A1F1C | #A3241A / #FCEAE7 |
| --warn / --warn-bg | #F5CF7A / #33291A | #7A4A00 / #FBF0D9 |
| --ok / --ok-bg (MỚI) | #7FD1A8 / #1B3329 | #1D6B47 / #E3F4EA |
| --v/a/t/s-body | #2A4560 #1E4A3C #553C26 #3F3566 | #D3E4F5 #D2EEE2 #F7E3CC #E6E0F5 |
| --deck-bg / --deck-tx (MỚI, giữ nguyên ở 2 theme) | #0E0D0C / #F2B544 | như cột tối |

Khác với 14a (D1):
- `--bg` #161514 → #121110, vì nền giờ là khung và panel nằm nổi phía trên.
- `--tx` #EDEAE4 → #F2EFE9.
- Thêm token theme sáng. D2 đang chốt chỉ có 1 theme (xem câu hỏi 2).

## 4. Bằng chứng nghiệm thu
- Tệp tồn tại: `ls -la refresh refresh/screenshots` liệt kê đủ 1 demo, 1 trang preview, 3 SVG, 18 PNG biểu tượng, 14 ảnh chụp (kích thước trong log phiên, ví dụ demo 100.115 byte, `icon-option-a-16.png` 603 byte).
- `rg -n "https?://" refresh/*.html` không in gì, exit=1.
  - Chỉ có `http://www.w3.org/2000/svg` (namespace `xmlns` bắt buộc) xuất hiện ở dòng 1 của mỗi tệp `icon-option-*.svg`. Ngoài ra không có URL nào khác.
- Tràn ngang: `node shoot.mjs …` trả `horizontalOverflow=false` cho cả 14 ảnh (1440×900, cộng 1100×760 cho màn dựng).
- Tương phản (bộ quét tự viết `contrast-scan.mjs` trong scratchpad): duyệt mọi nút chữ đã render, lấy màu chữ so với nền đặc gần nhất (có cộng độ trong suốt).
  - 14 trạng thái: Bắt đầu, Màn dựng, Xuất (Thiết lập / Đang xuất / Xong / Lỗi), Giới thiệu, mỗi cái ở 2 theme. 0 nút dưới ngưỡng.
  - Cặp thấp nhất, tối: #A09A90/#1C1B19 = 6,16 · #BDB6AC/#3A311F = 6,41 · #A09A90/#0E0D0C = 6,95.
  - Cặp thấp nhất, sáng: #8A5600/#F7E8CE = 5,11 · #7A4A00/#DEDCD8 = 5,46 · #67625A/#F8F7F5 = 5,65.
  - Chữ chính: tối #F2EFE9/#1C1B19 = 15,0 · sáng #1A1816/#F8F7F5 = 16,54 · chữ trên nút chính #1E1606/#F2B544 = 9,78 · timecode #F2B544/#0E0D0C = 10,6.
  - Nút chữ nằm trên gradient bị bộ quét bỏ qua, nên tính tay: tx3 trên ánh hổ phách ở theme sáng = 4,14, không đạt. Đã sửa nhãn phiên bản sang `--tx2` (6,41). Chip thời lượng trên ảnh, trường hợp nền trắng nhất: 7,7.
- Thành phần không phải chữ (≥ 3): line-strong/s1 3,16 (tối), 3,42 (sáng) · focus 8,24 / 5,45 · đầu phát 5,9 / 4,77 · viền chọn ở theme sáng #9C6410 trên làn 4,95, trên clip video 3,81.
- Dấu tiếng Việt: đã xem tất cả ảnh chụp. Các chữ "Xuất video", "Dự án", "Thư viện media", "Hiệu ứng", "Ăn quả nhớ kẻ trồng cây, đường ưu ái ở Đà Nẵng", "Giấy phép phần mềm bên thứ ba" hiển thị đủ dấu, không bị cắt, ở cả 2 theme.
- Biểu tượng ở 16 px (xem bản phóng ×8 trong `screenshots/icon-preview.png`):
  - A: nhận ra được. Khối hổ phách với tam giác tối còn rõ. Trên Dock tối, thân than gần như chìm vào nền, chỉ còn khối hổ phách.
  - B: yếu. Ba vạch màu còn thấy, nhưng đầu phát đỏ lẫn vào các vạch. Ở 16 px trông như một mảng nhiều màu, khó hiểu nghĩa.
  - C: nhận ra được. Chữ B trắng trên nền xanh đêm còn đọc được ở 16 px. Tam giác hổ phách nhỏ thì mất.

## 5. Đề xuất biểu tượng: phương án A (Khung phim hổ phách)
- Rõ nhất ở 16 px và trên Dock. Ai nhìn cũng hiểu ngay là app video.
- Cùng họ màu với giao diện: hổ phách `#F2B544` là màu nút "Xuất video" và timecode, nền than trùng với theme tối. Biểu tượng và app trông như một bộ.
- Hạn chế: ý tưởng "khung phim + nút phát" khá phổ biến, ít riêng. C có tính thương hiệu cao hơn (chữ B). Nếu chủ sản phẩm ưu tiên nhận diện tên thì C là lựa chọn thứ hai tốt. B không nên chọn vì kém ở kích thước nhỏ.

## 6. Ghi chú bàn giao cho P14
- Demo dùng `:has()` cho thẻ chọn và nhóm chọn (Chromium/Electron hỗ trợ).
- Biểu tượng mới so với bộ 35 icon của 14b: `sun, moon, check, info, clock, sliders`. Vẽ lại `play/pause/back/fwd` có bo góc.
- Hộp thoại "Dự án mới" thêm bố cục nhóm chọn. Màn Bắt đầu thêm thẻ tạo nhanh 16:9 / 9:16.
- Tệp demo dài 1.125 dòng, vượt quy ước 200 dòng. Đây là ngoại lệ vì brief yêu cầu 1 tệp tự chứa. Code app thật vẫn phải tách theo 14a–14g.
- Raster dùng `headless: 'shell'`. Chế độ headless mới làm `Page.captureScreenshot` bị treo trên máy này. Script nằm trong scratchpad (`rasterize-icons.mjs`, `shoot.mjs`, `contrast-scan.mjs`), không nằm trong repo.
- Không có thư mục `.claude/` trong WS `src/OnADate`. Skill được dùng từ `/Users/nguyenvanmanh/AI-Workspace/.claude/`.

## Câu hỏi còn mở
1. Chọn biểu tượng nào?
   - Khuyến nghị: A, giữ C làm dự phòng thương hiệu.
   - Hệ quả nếu chọn sai: phải làm lại ICNS và ảnh cửa hàng, khoảng 0,5 ngày. Nếu chọn B thì app khó nhận ra trong Finder và danh sách.
   - Độ tin cậy: trung bình-cao (đã xem bản 16 px thật; chưa có ý kiến người dùng).
2. Có mở lại D2 để đưa theme sáng và công tắc theme vào P14 không?
   - Khuyến nghị: chưa. Ra 0.1.0 với theme tối trước, theme sáng để vào backlog. Token sáng trong demo đã qua kiểm tương phản nên dùng lại được.
   - Hệ quả nếu chọn sai: thêm theme sáng ngay sẽ làm 14a/14d thêm khoảng 1–1,5 ngày-dev, thêm e2e ảnh chụp cho 2 theme, và kiểm tương phản UI-02 tăng gấp đôi. Nếu bỏ hẳn thì phí phần token đã làm.
   - Độ tin cậy: trung bình.
3. Có nhận các thay đổi token so với 14a không (`--bg` #121110, `--tx` #F2EFE9, panel nổi có khoảng cách 8 px, thêm `--accent-tx`, `--ok*`, `--deck-*`)?
   - Khuyến nghị: nhận, nhưng chỉ cập nhật plan 14a sau khi chủ sản phẩm duyệt ảnh chụp. 14a đang chép token từ demo T-067.
   - Hệ quả nếu chọn sai: lưới panel nổi đổi kích thước vùng làm việc, nên `workspace-layout.spec` (UI-06) và `HEADER_PX` cần đo lại. Nếu giữ token cũ thì demo và app sẽ lệch nhau.
   - Độ tin cậy: trung bình.
4. Có cần bản pixel riêng cho 16/32 px và tệp ICNS ngay không?
   - Khuyến nghị: làm khi P13 đóng gói, dùng `iconutil` (có sẵn trên macOS) từ bộ PNG này. Chỉ vẽ bản pixel riêng nếu chọn C.
   - Hệ quả nếu chọn sai: biểu tượng nhỏ trong Finder hơi mờ. Không chặn release.
   - Độ tin cậy: cao.
