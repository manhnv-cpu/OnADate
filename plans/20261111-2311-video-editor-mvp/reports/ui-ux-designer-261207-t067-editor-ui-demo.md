# T-067: Demo giao diện màn dựng chính (2 hướng)

## Summary
- Mode: design · Target: màn dựng chính BETO (toolbar, thư viện media, xem trước, thuộc tính, dòng thời gian, thanh trạng thái) · Stack: html tĩnh (demo), đích là Electron + React/TS
- Direction: A "Phòng dựng" (tối, graphite ấm, clip video dạng dải phim, chọn màu hổ phách, đầu phát đỏ tally) · B "Bàn soi" (sáng, bàn soi phim + thư viện dạng contact sheet, đánh dấu đỏ bút sáp, nút chính màu mực) · Guidelines: chưa có `docs/design-guidelines.md`, đề xuất ở §5
- Files: tạo `plans/20261111-2311-video-editor-mvp/design/editor-ui-demo.html` (724 dòng, tự chứa) và báo cáo này. Không đụng `src/`, `tests/`, `docs/`.
- Tokens: system font SF Pro · cỡ 11/12/13/15/22 px · lưới 4/8/12/16/24/32 · bo góc A 4/6/10, B 3/5/8 · chuyển động 120 ms `cubic-bezier(.2,.7,.2,1)` chỉ cho màu nền/viền/chữ · bảng màu ở §3
- Validation: 1100×700, 1440×900, 1920×1080 đều `horizontalOverflow: false` (cả A, B, 9:16, dự án trống). Quét impeccable bằng URL: 0 low-contrast cho cả A và B sau khi sửa (lần đầu 4 lỗi, đều ở huy hiệu ghi chú của lớp demo, 4,48 → 6,12). Tương phản tính bằng script ở §3. Font: hệ thống, đọc ảnh chụp thấy dấu tiếng Việt đầy đủ (không chạy kiểm tra curl Google Fonts vì không dùng font mạng). Reduced-motion: có. Viền focus: đã khai báo trong CSS nhưng chưa chụp ảnh trạng thái focus.
- Data used: ui-ux-pro-max: product "Developer Tool / IDE" (Dark Mode + Minimalism, nhấn xanh cho focus), typography "Vietnamese Friendly" (Be Vietnam Pro + Noto Sans, dùng để bàn câu hỏi Q1), ux "Focus States" và "Keyboard Navigation" (mức High). Kết quả màu cho "video" chỉ ra bảng màu OTT/podcast, không hợp nên không dùng.
- Not done: không chạy Electron (theo brief); ảnh thu nhỏ đều là gradient CSS giữ chỗ; không làm theme động trong app; không chụp trạng thái hover/focus; hộp thoại (Xuất video, Liên kết lại, Màn hình bắt đầu) không nằm trong demo.

Ảnh chụp tự kiểm (scratch, không thuộc repo): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/design-t067/` gồm `a-1440.png`, `a-1100.png`, `a-1920.png`, `a-1440-916.png`, `a-1440-empty.png`, `b-1440.png`, `b-1920.png`, `b-1100-916.png`, `b-1100-empty.png`.

Cách xem demo: mở file HTML trong Chrome/Safari. Thanh đen phía trên chỉ dùng cho demo: Hướng A/B, Khung 16:9/9:16, Dữ liệu "Đang dựng"/"Dự án trống", Ghi chú hiện/ẩn. Có thể mở trực tiếp bằng tham số URL, ví dụ `editor-ui-demo.html?dir=b&aspect=916&state=empty&notes=off`. Bấm clip để chọn, bấm dấu X chồng mờ để nhảy tới ô "Chồng mờ với clip sau". Các nút Phát, Lùi/Tiến một khung, kéo thước thời gian, kéo thanh seek, thu phóng, Tắt tiếng/Khoá/Ẩn track, Bắt dính và ripple đều bấm được.

## 1. Định hướng (ground)
- Chủ thể: BETO, trình dựng video cá nhân trên macOS (vlog 16:9, bản dọc 9:16).
- Người dùng: chủ sản phẩm, và 5 người mới trong buổi usability AC-038 (bài dựng chuẩn ≤ 10 phút, không có hướng dẫn).
- Việc chính của màn hình: làm xong bài dựng chuẩn (nhập → kéo clip → cắt → chữ → SRT → nhạc → chồng mờ → xuất), mắt luôn ở khung hình.
- Thứ bậc: khung hình > dòng thời gian > thuộc tính > lệnh. Nút "Xuất video" là nút chính duy nhất.
- A, điều người dùng nhớ: clip video trông như dải phim có lỗ răng cưa, bộ đếm timecode lớn màu hổ phách.
- B, điều người dùng nhớ: thư viện như tờ contact sheet trên bàn soi, mục đang chọn được khoanh đỏ như bút sáp, màn hình xem trước là một "màn hình tối" đặt trên mặt bàn sáng.

Đã loại khi tự phê bình: nền gần đen + 1 màu nhấn neon (hay gặp ở bản AI), slate xanh `#0F172A`, gradient tím, glassmorphism, nhãn chữ in hoa kiểu monospace, nút dạng viên thuốc. A dùng graphite ấm, không phải xám lạnh. Màu hổ phách (đèn tungsten) chỉ để chọn và cho nút chính. Đỏ chỉ dùng cho đầu phát.

## 2. Vấn đề của giao diện hiện tại (đọc code, chưa chạy app)
| # | Mức | Vị trí | Vấn đề | Hướng sửa (P14) |
|---|---|---|---|---|
| H1 | Cao | `src/renderer/app/app.css:6`, `src/renderer/app/Toolbar.tsx:46-48` | 15 nút ngang hàng, không nhóm, không có nút chính; "Xuất video" trông giống "Làm lại". Theo báo cáo T-060, thanh này chiếm 2 hàng (79 px) ở mọi độ rộng từ 1100 tới khoảng 1700 px. | Chia nhóm. Chuyển Cắt, Xoá và 4 nút "+ Track" xuống thanh dòng thời gian. Hoàn tác/Làm lại chỉ hiện icon. Dưới 1280 px, nhóm Dự án và nhóm SRT chỉ hiện icon. Kết quả là 1 hàng 48 px từ 1100 px trở lên (đã đo trong demo). |
| H2 | Cao | `app.css:9-11` | Cả app chỉ có một kiểu nút. 0 luật `:hover` trong toàn bộ CSS renderer (`rg -c ":hover"` không trả về gì). Không có kiểu chính, phụ hay nguy hiểm. Nút tắt chỉ mờ đi bằng `opacity .45`, đạt 3,48:1 (số của T-060). | Có 4 kiểu: ghost, sec, pri, ico. Mỗi kiểu có đủ hover/active/focus-visible/disabled/pressed (§4). |
| H3 | Cao | `src/renderer/features/preview/Transport.tsx:25,28,31` | Nút phát dùng ký tự ASCII `\|<`, `>`, `\|\|`, `>\|` làm icon. | Dùng bộ icon SVG. Nút phát/tạm dừng giữ `aria-pressed`. |
| H4 | Cao | `src/renderer/features/timeline/TrackHeader.tsx:33`, `timeline/locales/vi.json` (`glyph.muted/locked/hidden` = "T", "K", "Ẩ"), `timeline.css:10` | Tắt tiếng, khoá và ẩn track chỉ hiện một chữ cái, người mới không đoán được nghĩa. Nút cao khoảng 18 px. | Icon loa/khoá/mắt, hình icon đổi theo trạng thái (không chỉ đổi màu). Nút 24×24. |
| M1 | TB | `app.css:1`, `src/renderer/text-rasterizer/font-registry.ts:41-50`, `rasterize-text.ts:30` | CSS khai báo `'Be Vietnam Pro'` cho UI nhưng không có `@font-face`. Font chỉ vào `document.fonts` khi bộ raster chữ chạy lần đầu, nên font của UI có thể đổi giữa phiên (system-ui → Be Vietnam Pro). App chỉ đóng gói 400/700, nên `font-weight: 600` (`app.css:14`) bị trình duyệt tự tạo đậm. | Chọn một trong hai (Q1). Đề xuất dùng font hệ thống cho UI và giữ Be Vietnam Pro cho chữ trên video. |
| M2 | TB | `app.css:12` | Lưới `1fr 2fr 1fr` × `1fr 1fr`: dòng thời gian chiếm 50% chiều cao, khung xem trước chỉ được một nửa chiều rộng. | Dùng `clamp(224px,19vw,288px) / 1fr / clamp(280px,22vw,336px)` × `1fr / clamp(236px,38vh,344px)`. |
| M3 | TB | `timeline/TimelineItemView.tsx:47-72`, `effects/EffectsInspector.tsx:57-62` | Fade và chồng mờ chỉ là con số trong Thuộc tính. Trên dòng thời gian không thấy dấu hiệu nào. Bài dựng chuẩn có 1 chồng mờ. | Đề xuất 1 (§6). |
| M4 | TB | `media-bin/MediaBinItem.tsx:17-28` | Thư viện chỉ có tên tệp và thời lượng, không có ảnh, dù sprite ảnh thu nhỏ đã có (FR-007). | Đề xuất 2 (§6). |
| M5 | TB | 8 file CSS | 63 mã màu hex viết cứng (`rg -c` theo từng file: timeline 16, text 12, app 9, project 7, media-bin 6, relink 6, export 5, preview 2). Không có token, nên mỗi lần đổi giao diện phải sửa cả 8 file. | Gom vào `src/renderer/app/tokens.css`. |
| M6 | TB | `text/fields.tsx:117-140` | `NumberField` dùng `type=number` gốc. `String(value)` hiển thị "0.1" (dấu chấm), không theo kiểu Việt "0,1". Giá trị có khoảng cố định (độ sáng −1…1) không có thanh kéo. | Thêm thanh kéo tuỳ chọn và định dạng số `vi` (Q3). |
| M7 | TB | `EffectsInspector.tsx:58-59` và `audio/AudioInspector.tsx:35-36`; thứ tự ở `audio/inspector-section.tsx:6` (10) và `effects/inspector-section.tsx:7` (40) | Có 2 loại "fade" tên gần giống nhau ("Hiện dần từ đen" là hình, "Mờ dần vào" là tiếng) nằm ở 2 mục khác nhau. Mục Âm thanh lại đứng trước Hiệu ứng khi chọn clip video. | Với clip video, đưa Hiệu ứng lên trước. Đặt tên nhóm rõ là "Chuyển cảnh" (hình) và "Âm thanh" (tiếng). Câu chữ cuối cùng do chủ sản phẩm chốt (Q4). |
| L1 | Thấp | `app.css:17-19`, `about/index.tsx:5`, `Panel.tsx:9` | Thanh trạng thái hiện các tiêu đề h2 "Dự án / Xuất video / Liên kết lại media / Giới thiệu" kể cả khi không có nội dung. | Thanh trạng thái chỉ hiện dữ liệu: tên dự án, trạng thái lưu, định dạng, cảnh báo media thiếu. |
| L2 | Thấp | `timeline/timeline.css:20,23` | Trạng thái chọn và trạng thái focus cùng dùng `outline`, nên khi clip vừa được chọn vừa có focus thì mất màu vàng. | Chọn dùng `border` + `box-shadow`, focus dùng `outline` lệch 2 px. |
| L3 | Thấp | `timeline.css:28` | Tay cắt đầu/cuối luôn ở `rgba(255,255,255,.12)`, không có trạng thái hover. | Tay cắt hiện khi hover hoặc khi clip đang được chọn. |
| L4 | Thấp | `app.css` (không có luật cho input/select/range) | Ô nhập, thanh trượt và select giữ kiểu gốc của Chromium, lệch với nút đã chỉnh kiểu. | Thêm kiểu `.num` và `input[type=range]` (§4). |
| L5 | Thấp | `timeline/TimelineControls.tsx:16-27` | Bắt dính và ripple dùng checkbox gốc. Thu phóng không hiện mức hiện tại. | Nút bật/tắt có `aria-pressed`, hiện số "18 px/giây". |

## 3. Bảng màu (token) và tương phản đã tính
Tất cả tỉ lệ dưới đây tính bằng hàm WCAG ở `scratchpad/design-t067/contrast.py`.

| Token | A Phòng dựng | B Bàn soi | Vai trò |
|---|---|---|---|
| `--bg` | `#161514` | `#E1E4E9` | khe giữa các panel / "mặt bàn" |
| `--s1` / `--s2` / `--s3` | `#1E1D1B` / `#272523` / `#322F2C` | `#F7F8FA` / `#FFFFFF` / `#ECEEF2` | panel / ô nhập, nút phụ / hover |
| `--line` / `--line-strong` | `#34312E` / `#6E6961` | `#D9DDE3` / `#848B96` | đường chia / viền ô nhập |
| `--tx` / `--tx2` / `--tx3` | `#EDEAE4` / `#B5AFA6` / `#9A948A` | `#15171C` / `#464B55` / `#5F6571` | chữ chính / nhãn / phụ |
| `--primary` / `--on-primary` | `#F2B544` / `#1E1606` | `#1B1D22` / `#FFFFFF` | nút "Xuất video" |
| `--select` | `#F2B544` | `#C8302A` | mục đang chọn |
| `--playhead` | `#FF5B4F` | `#C8302A` | đầu phát |
| `--focus` | `#8AB4FF` | `#1D5FD0` | viền focus |
| `--danger` / bg | `#FFA294` / `#3A1F1C` | `#9F1F16` / `#FCE9E6` | lỗi |
| `--warn` / bg | `#F5CF7A` / `#33291A` | `#7A4A00` / `#FBF0D9` | cảnh báo |
| clip video | `#2C4257` / viền `#5D8DB8` | `#CFE0F2` / `#4F7FB0` | |
| clip âm thanh | `#24453A` / `#4FA383` | `#CDEBDD` / `#3F8F6C` | |
| clip chữ | `#4E3A2A` / `#C98A55` | `#F3DEC8` / `#B5763F` | |
| clip phụ đề | `#3D3550` / `#9A86C9` | `#E2DCF2` / `#7D6BB3` | |

Khung xem trước ở cả hai hướng đều có nền tối (`#0E0D0C` / `#121317`). Lý do: màu của video phải được đánh giá trên nền tối trung tính, nên B cũng không đặt khung hình trên nền trắng.

Tương phản (≥ 4,5 cho chữ, ≥ 3 cho viền điều khiển):
- A: tx/s1 14,03 · tx2/s1 7,74 · tx3/s1 5,60 · tx3/s2 5,07 · tx2 khi hover (s3) 6,11 · on-primary/primary 9,78 · hổ phách trên s1 9,20 · chữ nút đang bật 6,87 · focus/s1 8,06 · đầu phát/làn 5,79 · danger 7,79 · warn 9,57 · chữ trên thân clip 8,64 đến 9,59 · nhãn clip trên ảnh sáng nhất 7,16 · viền ô nhập/s1 3,09
- B: tx/s1 16,87 · tx2 8,24 · tx3 5,51 (trên s3 5,04) · on-primary 16,86 · đỏ chọn/làn 5,37 · focus/s1 5,49 · focus/bg 4,67 · danger 6,69 · warn 6,61 · chữ trên thân clip 11,37 đến 11,78 · viền ô nhập/s1 3,23 · focus trên thân clip video 4,33
- Ngoại lệ có chủ ý: chữ nút tắt ở A là 2,62 (WCAG miễn cho điều khiển không hoạt động). Chữ tiêu đề trên nền trời trong demo là 1,5:1, nhưng đó là nội dung video giả lập (kiểu chữ do người dùng chọn), không phải chữ của giao diện. Phụ đề trên nền đen .62 đạt 7,94.

## 4. Chữ, khoảng cách, quy tắc thành phần
- Font giao diện: `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Helvetica Neue", "Noto Sans", sans-serif`. Timecode dùng `font-variant-numeric: tabular-nums`, không cần font mono. `line-height: 1.4` để dấu chồng (ỗ, ẫ, ữ) không bị cắt ở cỡ 11 px. Không dùng chữ nhỏ hơn 11 px (quét lần đầu báo 19 chỗ 10 px, đã nâng lên 11).
- Thang cỡ chữ: 11 (meta, thước thời gian, huy hiệu) · 12 (nhãn, nút nhỏ) · 13 (nội dung, nút) · 15 (tiêu đề mục trong Thuộc tính) · 22/500 (bộ đếm timecode). Độ đậm 400/500/600/700.
- Khoảng cách: 4/8/12/16/24/32. Nút cao 28, nút nhỏ 24, ô số 72×24. Đầu panel 36, toolbar 48, thanh trạng thái 28. Đầu track 160 px (hiện tại `HEADER_WIDTH_PX = 148`). Chiều cao track giữ nguyên `TRACK_HEIGHT_PX` 64/48/36/36.
- Nút: `.btn` (ghost, mặc định trong toolbar) · `.sec` (có nền, viền) · `.pri` (chỉ cho "Xuất video") · `.ico` (vuông, bắt buộc có `aria-label` + `title` kèm phím tắt đã kiểm trong code: ⌘N, ⌘O, ⌘S, ⇧⌘S, ⌘Z, ⇧⌘Z, S, Delete, Space, ←/→). Hover chỉ áp dụng trong `@media (hover:hover) and (pointer:fine)`. Trạng thái bật/tắt dùng `aria-pressed` (nền + viền đổi, icon đổi hình nếu có).
- Focus: `:focus-visible` viền 2 px màu `--focus`, lệch 2 px. Ô nhập lệch 1 px. Clip: focus dùng outline, chọn dùng border + box-shadow, nên hai trạng thái thấy được cùng lúc.
- Ô số: căn phải, số tabular, hiển thị dấu phẩy thập phân. Thanh kéo nằm dưới khi giá trị có khoảng cố định. Ô không hợp lệ: `aria-invalid` đổi màu viền, giữ viền focus (đúng quy tắc N2 của T-060).
- Chuyển động: chỉ đổi màu nền, viền và chữ trong 120 ms `ease-out`. Không có `transition: all`. Phím tắt và thao tác lặp hằng ngày không có hiệu ứng. `prefers-reduced-motion` tắt cả transition. Đầu phát chạy theo thời gian thực vì đó là nội dung, không phải trang trí.
- Icon: một bộ SVG nét 1,5 trên lưới 16, tự vẽ (31 symbol), không dùng emoji.
- Riêng A: clip video có dải lỗ phim 6 px ở mép trên và dưới. Bộ đếm timecode màu `--primary`. Thanh seek tô màu hổ phách.
- Riêng B: thư viện dạng lưới 2 cột (contact sheet), thời lượng in trên mép ảnh. Mục chọn có viền đỏ, clip được chọn có thêm tam giác đỏ ở góc. Khung xem trước là thẻ tối có đổ bóng.

## 5. Ánh xạ sang code (P14) và ước lượng công sức
| Việc | File | Công sức |
|---|---|---|
| Token + thay 63 mã hex | tạo `src/renderer/app/tokens.css`; sửa 8 file `*.css` | S (0,5–1 ngày) |
| Biến thể nút, ô nhập, range, focus | `app.css`, `text/text.css` | S (0,5 ngày) |
| Bộ icon | tạo `src/renderer/app/icons.tsx` (sprite + `<Icon name>`) | S (0,5 ngày) |
| Toolbar có nhóm + nút chính; Cắt/Xoá/+Track xuống thanh dòng thời gian | `app/toolbar-action-types.ts` (thêm `group`, `icon`, `variant`, `placement`), `app/Toolbar.tsx`, `timeline/toolbar-actions.ts`, `timeline/TimelineControls.tsx` | M (1–1,5 ngày) + sửa `toolbar-layout.spec.ts` |
| Đầu panel, lưới workspace, thanh trạng thái | `app/Panel.tsx`, `app/AppShell.tsx`, `app.css`, `about/index.tsx` | S (0,5 ngày) |
| Nút phát + bộ đếm timecode | `preview/Transport.tsx`, `preview.css` | XS |
| Đầu track dùng icon, clip, tay cắt, đầu phát | `timeline/TrackHeader.tsx`, `timeline.css`, `Playhead.tsx`, `timeline-view-model.ts` (`HEADER_WIDTH_PX`) | M (1 ngày) |
| Thuộc tính: thẻ mục đang chọn, thanh kéo, thứ tự mục | `inspector/InspectorPanel.tsx`, `text/fields.tsx`, `effects/inspector-section.tsx` (order) | M (1 ngày) |
| Thư viện (danh sách A hoặc contact sheet B) | `media-bin/MediaBinItem.tsx`, `media-bin.css` | S |
| Đề xuất 1 + 2 | §6 | M + S |

Tổng cho một hướng, không tính đề xuất: khoảng 5–6 ngày-dev. Đề xuất 1 thêm 1–1,5 ngày, đề xuất 2 thêm 0,5–1 ngày. Hai hướng có công sức gần bằng nhau. Làm cả hai kèm công tắc sáng/tối trong Settings: thêm khoảng 1 ngày, và đó là mở rộng phạm vi (Q2). Lưu ý: kế hoạch P14 hiện chỉ ghi "M (3 dev × ~4 ngày)" cho settings, i18n, perf và usability, chưa có phần làm đẹp giao diện này.

Test có thể vỡ (cần cập nhật cùng lúc): `toolbar-busy.spec` kiểm `opacity 0.45` (demo dùng .55); `cue-list-editing.spec` kiểm viền `rgb(255,138,128)` (A đổi danger thành `#FFA294`); `toolbar-layout.spec` (số hàng, từ 2 hàng còn 1). Nếu có test dựa vào ký tự glyph T/K/Ẩ thì cũng vỡ. Chưa đọc hết các spec, cần `tester` rà lại.

Đề xuất tạo `docs/design-guidelines.md` sau khi chủ sản phẩm chọn hướng, nội dung lấy từ §3 và §4 (token, chữ, khoảng cách, thành phần, trạng thái, chuyển động, quy tắc tiếng Việt). Chưa tạo vì brief chỉ cho ghi 2 file.

## 6. Hai đề xuất (đánh dấu ① ② trong demo)
1. ① Hiện fade và chồng mờ ngay trên clip: nêm tối kèm đường chéo ở đầu/cuối clip, dấu X tại vị trí cắt cho chồng mờ, dốc âm lượng vẽ trên dạng sóng. Ở mức đầu chỉ hiển thị, dữ liệu lấy từ `@shared/transition-geometry` có sẵn. Bấm vào dấu X thì chọn clip và đưa focus tới ô "Chồng mờ với clip sau". Kéo tay nắm fade để chỉnh là việc làm sau, không thuộc đề xuất này.
2. ② Ảnh thu nhỏ trong thư viện media: lấy ô đầu tiên của sprite thumbnails đã sinh (FR-007, `derived-store`). Asset chưa có sprite thì giữ ô màu trung tính kèm icon.

## 7. Còn để ngỏ / không làm
- Không chạy app Electron. Mọi vấn đề ở §2 lấy từ việc đọc code. Vấn đề M1 (font UI đổi giữa phiên) cần kiểm trên app thật.
- Không chụp trạng thái hover và focus. CSS đã khai báo nhưng chưa có ảnh làm bằng chứng.
- Ở 1440×900, phần Âm thanh trong panel Thuộc tính phải cuộn mới thấy (panel có cuộn). Đây là giới hạn của chiều cao, không phải lỗi.
- Hộp thoại (Xuất, Liên kết lại, Màn hình bắt đầu, Settings của P14) chưa được vẽ.
- Trong file demo, HTML, CSS và JS dài 724 dòng, vượt quy ước 200 dòng cho code. Đây là bản mẫu tĩnh dùng một lần, không phải code của app.

## Câu hỏi cho chủ sản phẩm
1. Chọn hướng A (tối) hay B (sáng)?
   - Khuyến nghị: A. Phần lớn thời gian người dùng nhìn video, và giao diện tối giữ mắt ở khung hình. Màu clip ở A đọc rõ hơn trong phòng tối. App hiện tại đã tối (`color-scheme: dark`, `backgroundColor #17181c` ở `create-main-window.ts`), nên chuyển sang A ít rủi ro hơn.
   - Hệ quả nếu chọn sai: phải đổi lại toàn bộ token (khoảng 1 ngày nếu token đã gom ở `tokens.css`), cộng thêm việc chụp lại ảnh golden/e2e có kiểm màu.
   - Độ tin cậy: trung bình. Đây là gu thẩm mỹ, chủ sản phẩm chưa đưa ảnh tham chiếu.
2. Có làm cả hai hướng và cho đổi sáng/tối trong Settings của P14 không?
   - Khuyến nghị: không, ở MVP chỉ làm một hướng. Nhưng vẫn gom token theo `[data-theme]` để sau này thêm hướng thứ hai mà không sửa thành phần.
   - Hệ quả nếu chọn sai: làm cả hai thì thêm khoảng 1 ngày, gấp đôi số trường hợp phải kiểm tương phản, và đó là mở rộng phạm vi P14.
   - Độ tin cậy: cao.
3. Font giao diện: dùng SF Pro hệ thống hay nạp Be Vietnam Pro đã đóng gói?
   - Khuyến nghị: dùng font hệ thống cho UI. Bỏ `'Be Vietnam Pro'` khỏi `app.css:1`. Be Vietnam Pro vẫn dùng cho chữ và phụ đề trên video. Font hệ thống có đủ dấu tiếng Việt, đủ độ đậm, không phải nạp, và hết hiện tượng font UI đổi giữa phiên.
   - Hệ quả nếu chọn sai: giữ như hiện tại thì font UI đổi giữa chừng phiên làm việc và độ đậm 600 bị trình duyệt tự tạo. Nạp Be Vietnam Pro cho UI thì cần thêm file 500/600 (giấy phép OFL, sha256 mới trong `licenses/fonts/SOURCES.md`).
   - Độ tin cậy: trung bình. Chỉ đọc code, chưa quan sát trên app chạy thật.
4. Số thập phân trong Thuộc tính viết "0,1" (kiểu Việt) hay giữ "0.1"? Và có đổi tên nhóm fade không?
   - Khuyến nghị: hiển thị và nhận cả "0,1" lẫn "0.1" khi ngôn ngữ là `vi`. Giữ nguyên nhãn trong locale, chỉ tách 2 nhóm "Chuyển cảnh" (hình) và "Âm thanh" (tiếng), và đưa Hiệu ứng lên trước với clip video.
   - Hệ quả nếu chọn sai: người dùng gõ "0,5" vào `type=number` sẽ bị từ chối hoặc bị đặt lại mà không có lời nào (theo `fields.tsx:118-121`). Người mới dễ chỉnh nhầm fade tiếng thay cho fade hình.
   - Độ tin cậy: trung bình. Chưa thử `type=number` với locale `vi` trên Electron.
5. Có nhận đề xuất ① (fade/chồng mờ hiện trên clip) và ② (ảnh thu nhỏ trong thư viện) vào P14 không?
   - Khuyến nghị: nhận ①, vì bài dựng chuẩn của AC-038 có chồng mờ và hiện nay người dùng không nhìn thấy nó. ② để sau, nếu P14 thiếu thời gian.
   - Hệ quả nếu chọn sai: không có ① thì trong buổi usability, người dùng dễ bị vướng ở bước "1 crossfade". Nhận cả hai mà không thêm thời gian thì P14 trễ khoảng 2 ngày.
   - Độ tin cậy: trung bình.
