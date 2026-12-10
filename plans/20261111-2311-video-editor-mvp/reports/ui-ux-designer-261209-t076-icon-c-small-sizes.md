# T-076 bước 1 · Biểu tượng C: bản nhỏ 16/32 px + bộ PNG cho `iconutil`

## Summary
- Mode: design (nhỏ) · Target: icon option C (BETO, chữ B phim) · Stack: SVG + PNG (headless Chrome, không cài thêm gì)
- Direction: giữ nền xanh đêm + chữ B trắng + tam giác hổ phách; bản nhỏ bỏ lỗ phim, bóng, gloss; B vẽ lại trên lưới 16 ô để mọi cạnh rơi đúng pixel
- Guidelines: n/a (không có `docs/design-guidelines.md` cho icon; token lấy từ T-075)
- Files: tạo mới, tất cả nằm trong OWNED: có. Không đụng `src/`, `build/`, `scripts/`, `tests/`, `package.json`, `electron-builder.yml`.
- Tokens: nền `#2A507A` → `#0B1626` (chéo), chữ B `#FFFFFF`, nhấn `#F2B544`, viền trong trắng 16% dày 1 px (cho nền Dock tối). Lưới 1 ô = 64 đơn vị viewBox = 1 px ở 16 px, 2 px ở 32 px. Thân 14×14 px (lề 1 px) thay vì 824/1024.
- Validation: `iconutil -c icns` exit 0 (641.906 byte, chỉ ghi vào scratchpad). `sips` đúng kích thước cả 10 tệp. Cả 10 tệp PNG 8-bit, colortype 6 (RGBA). Tương phản (tính bằng snippet): trắng/`#2A507A` 8,31 · trắng/`#0B1626` 18,15 · hổ phách/`#2A507A` 4,54 · hổ phách/`#0B1626` 9,91 (đều ≥ 3 cho đồ họa). Quét `impeccable` không áp dụng (không phải trang). Font: không dùng. Reduced-motion: n/a.
- Data used: bản T-075 `icon-option-c.svg` + báo cáo T-075; không dùng ui-ux-pro-max (icon, không phải giao diện).
- Not done: không có `.icns` trong repo (chỉ làm ở scratchpad theo ràng buộc); chưa vẽ bản riêng cho 64 px (xem câu hỏi 1); chưa xem trên Dock/Finder thật, chỉ xem bản phóng trong preview.

## 1. Tệp đã giao (`plans/20261111-2311-video-editor-mvp/design/refresh/icon-c-final/`)
- `icon-c-small.svg`: bản 16/32 px. Chữ B một đường `evenodd`, thanh ngang 1 px, thân và vòng 2 px, góc bo r = 1. Tam giác hổ phách (7,8)-(7,11)-(9.3,9.5), cạnh trái nằm đúng biên pixel.
- `AppIcon.iconset/`: đúng 10 tên `iconutil` cần.
  - Bản nhỏ: `icon_16x16.png` (16), `icon_16x16@2x.png` (32), `icon_32x32.png` (32).
  - Bản đầy đủ `icon-option-c.svg` (còn lỗ phim, bóng, gloss): `icon_32x32@2x.png` (64), `icon_128x128.png`, `icon_128x128@2x.png` (256), `icon_256x256.png`, `icon_256x256@2x.png` (512), `icon_512x512.png`, `icon_512x512@2x.png` (1024).
- `alt/icon_32x32@2x-small-variant-alt.png`: bản nhỏ ở 64 px, để thay `icon_32x32@2x.png` nếu chọn (câu hỏi 1). Nằm ngoài `.iconset` nên không ảnh hưởng `iconutil`.
- `preview-small-sizes.png`: 16/32/64 ở 1x và ×8, nền sáng `#EEECE8` và tối `#161514`, hàng "Cũ C" so với "Mới nhỏ".

## 2. Kiểm chứng (đã chạy)
```
iconutil -c icns AppIcon.iconset -o <scratchpad>/test.icns   -> exit 0, 641906 byte
sips pixelWidth x pixelHeight:
icon_16x16 16x16 · icon_16x16@2x 32x32 · icon_32x32 32x32 · icon_32x32@2x 64x64
icon_128x128 128 · icon_128x128@2x 256 · icon_256x256 256 · icon_256x256@2x 512
icon_512x512 512 · icon_512x512@2x 1024
PNG header: cả 10 tệp depth 8, colortype 6
```
Đường dẫn test: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/test.icns`.

## 3. Đánh giá thẳng (đã đọc ảnh phóng ×8 và ×24 của 16 px)
- Ở 16 px: chữ B đọc được. Thân 2 px trắng, ô đếm trên 3×3 tối rõ, vòng dưới rộng hơn vòng trên 1 px nên ra dáng B. Vạt hổ phách thấy được, cỡ khoảng 2×3 pixel, hình ra "tam giác hướng phải" mờ, không phải tam giác sắc nét. Kết luận: B rõ, hổ phách rõ như một điểm nhấn màu, hình play chỉ nhận ra khi biết trước.
- Ở 32 px: B sạch, tam giác hổ phách nhận ra đúng là nút play.
- Điểm yếu: cạnh phải của B (vòng bo) có 1-2 pixel xám do khử răng cưa, không tránh được ở 16 px. Chữ B của bản cũ ở 16/32 vẫn có nét mềm hơn; bản mới cứng và vuông hơn, đổi lấy tam giác không mất.
- Ở 16 px bản mới khác bản đầy đủ: B to hơn, vị trí tam giác khác, không có lỗ phim. Giống họ, không giống từng chi tiết. Đây là thiết kế chủ ý (tối ưu theo cỡ).
- Đã thử và bỏ: B kiểu pixel khối (trông như tài liệu hoặc pin), B vòng nửa tròn (khử răng cưa làm cạnh phải xám, chữ nhòe).

## 4. Ghi chú bàn giao
- Tạo lại: script `t076-gen-small-svg.mjs`, `t076-raster.mjs`, `t076-preview.mjs` nằm trong scratchpad (không nằm trong repo). SVG là nguồn thật; sửa SVG rồi raster lại.
- Raster dùng `headless: 'shell'` (headless mới làm `captureScreenshot` treo trên máy này).
- `icon_16x16@2x.png` và `icon_32x32.png` cùng nội dung (cùng 32 px). `icon_128x128@2x.png` = `icon_256x256.png`, `icon_256x256@2x.png` = `icon_512x512.png` (cùng cỡ, cùng nguồn).
- Chưa có icon tối/sáng riêng cho macOS Tahoe (không có yêu cầu).

## Câu hỏi còn mở
1. Dùng bản nhỏ cho `icon_32x32@2x.png` (64 px) thay bản đầy đủ?
   - Khuyến nghị: Có. Preview cho thấy ở 64 px bản đầy đủ có tam giác hổ phách rất nhỏ và lỗ phim li ti, bản nhỏ rõ hơn. Chép `alt/icon_32x32@2x-small-variant-alt.png` đè lên `AppIcon.iconset/icon_32x32@2x.png`.
   - Hệ quả nếu chọn sai: giữ bản đầy đủ thì 64 px hơi rối (chỉ thấy khi macOS hiển thị icon 32 pt trên màn Retina, như Finder list/Dock nhỏ). Đổi sang bản nhỏ thì icon 64 px kém tinh xảo so với 128 px, nhưng không ai thấy lệch rõ.
   - Độ tin cậy: trung bình (đã nhìn preview, chưa xem trên Finder thật).
2. Có chấp nhận hình play ở 16 px chỉ là "điểm hổ phách" không?
   - Khuyến nghị: Chấp nhận. Muốn play đúng hình ở 16 px cần B nhỏ lại hoặc bỏ ô đếm trên, sẽ làm B kém rõ hơn, mà chữ B là nhận diện chính.
   - Hệ quả nếu chọn sai: nếu chủ cần play thấy rõ ở 16 px, phải đổi nhận diện (ví dụ bỏ B ở cỡ này, chỉ để khối hổ phách như phương án A), tốn thêm một vòng thiết kế.
   - Độ tin cậy: trung bình-cao.
3. Bản nhỏ có cần bóng/gloss ở 16/32 px như bản lớn không?
   - Khuyến nghị: Không. Ở 16 px bóng mờ làm viền thân lem; đã thay bằng viền trong 1 px.
   - Hệ quả nếu chọn sai: nếu muốn đồng bộ cảm giác với bản lớn thì thêm gloss rất nhẹ, nhưng 16 px sẽ kém sắc.
   - Độ tin cậy: cao.
