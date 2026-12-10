# T-087 · Review giao diện P14 (14a–14h bước 1-3) so với demo T-075 và design guidelines

## Summary
- Mode: review · Target: app BETO sau P14 (14a–14g, 14h bước 1-3) · Stack: Electron + React (renderer CSS + token)
- Guidelines: so với `docs/design-guidelines.md` và demo `design/refresh/editor-ui-refresh-demo.html` (+ ảnh `design/refresh/screenshots/editor-dark*.png`, `export-dark.png`)
- Files: không sửa code. Chỉ tạo `tests/e2e/zz-ui-review-screens.spec.ts` (OWNED, chỉ chụp ảnh, tạm thời; PM quyết giữ hay bỏ) và báo cáo này.
- Tokens: per guidelines. Lệch lớn nhất: chưa có cỡ chữ gốc 13 px, `html` đang là 16 px (đo được).
- Validation: chụp bằng e2e harness, `npm run e2e:locked -- tests/e2e/zz-ui-review-screens.spec.ts` exit 0 (3 test, 17,4 s), lần 2 `-g measure` exit 0. 1440 rộng: OS giới hạn chiều cao còn 805 px (màn laptop), nên ảnh là 1440×805. 1100×760 đúng. `overflowX = 0` ở mọi ảnh. dpr 2.
  - Tương phản (tính bằng snippet): mọi cặp chữ đạt. Thấp nhất `--tx3 #A09A90 / --s1 #1C1B19` = 6,16. Không đạt: tay nắm trim khi hiện, `rgba(255,255,255,.12)` trên `--v-body` = 1,41:1 (cần ≥ 3:1).
  - Không chạy `impeccable detect` (cần `npx -y`, tức tải qua mạng, bị cấm). Font: dùng stack hệ thống, ảnh cho thấy đủ dấu tiếng Việt. Reduced motion: không kiểm lại trong lượt này (đã có e2e `ui-controls-states.spec.ts`).
- Data used: ảnh demo T-075, báo cáo T-075, guidelines, code renderer. Không dùng dữ liệu ui-ux-pro-max (review theo guideline đã có).
- Not done: không xem preview có hình (khung xem trước đen trong e2e, ở đây không đánh giá). Không kiểm gear ở 1x (máy chỉ có dpr 2). Không đo cache = 0 GB thật.
- Review findings: 13 phát hiện, gồm 0 Critical, 4 High, 6 Medium, 3 Low. Danh sách bên dưới.

## Ảnh chụp
Thư mục: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t087-screens/`
- `00-start-1440.png` (màn bắt đầu)
- `01-empty-{1440,1100}.png` (dự án trống)
- `02-clips-selected-{1440,1100}.png`, `02b-timeline-crop-1440.png` (3 clip video, fade vào/ra, chồng mờ 1 s, nhạc có fade, chữ, phụ đề, clip 2 đang chọn)
- `03-export-{1440,1100}.png`
- `04-settings-vi-{1440,1100}.png`, `04-settings-vi-invalid-1100.png`, `04-settings-en-{1440,1100}.png`
- `05-toast-{1440,1100}.png`, `05b-toast-crop-1100.png`, `05c-toast-focus-1100.png`
- `06-statusbar-long-{1440,1100}.png`, `06b-statusbar-crop-{1100,1440}.png` (tên dài 200 ký tự + lỗi mở tệp thật)
- `07-about-{1440,1100}.png`
- `08-focus-toolbar-project-group.png`, `08-focus-toolbar-full.png`, `08-focus-xfade-marker.png`, `08-focus-xfade-lane.png`, `08-focus-clip-selected.png`
- `10-trim-hover-c3.png`, `10-trim-selected-c2.png`
- `computed-styles.json` (cỡ chữ, chiều cao đo bằng `getComputedStyle`), `sizes-*.json` (kích thước cửa sổ từng ảnh)

## Phát hiện

### High
1. **Khung focus của dấu X chồng mờ bị cắt mất cạnh trái và cạnh trên.** Ảnh `08-focus-xfade-marker.png`, `08-focus-xfade-lane.png`: chỉ thấy viền xanh ở cạnh phải và cạnh dưới. Nguyên nhân: `.timeline-item { overflow: hidden }` (`src/renderer/features/timeline/timeline.css:18`) cắt outline 2 px + offset 2 px của nút nằm ở `left: 0; top: 2px` (`timeline.css:51`). Đây là đích bàn phím duy nhất của dấu X, đang nằm sát viền hổ phách của clip được chọn.
   - Sửa: đưa nút X ra ngoài clip (xem câu hỏi 5). Nếu chưa tách được thì tạm dùng `outline-offset: -2px` cho `.timeline-xfade:focus-visible`.
2. **Thanh điều khiển dòng thời gian xuống 2 hàng ở 1100 px (VI).** Ảnh `02-clips-selected-1100.png`: nút "Phóng to" đứng một mình ở hàng 2. Chiều cao `.timeline-controls` đo được 34 px ở 1440 và 68,8 px ở 1100 (`computed-styles.json`). Mất ~35 px cho track, track S1 bị đẩy khỏi màn hình. EN vẫn vừa 1 hàng (`04-settings-en-1100.png`), nên lỗi chỉ xảy ra với tiếng Việt.
   - Nguyên nhân: `flex-wrap: wrap` (`timeline.css:2`), 4 nút "+ Track …" có nhãn đầy đủ, 2 nút zoom dạng chữ (`TimelineControls.tsx:36-44`).
   - Sửa theo demo 1100: dưới 1280 px, các nút "+ Track" chỉ còn icon (cùng cơ chế `iconOnly: 'narrow'` của toolbar). Zoom đổi thành `.btn-ico` (câu hỏi 6). Dùng `flex-wrap: nowrap`.
3. **Chưa đặt cỡ chữ gốc 13 px. Toàn bộ chữ thừa hưởng 16 px.** Theo `computed-styles.json`: `html`/`body` 16 px, nút toolbar 16 px, chữ trống trong Thuộc tính 16 px, trong khi `.panel h2` là 15 px. Hệ quả:
   - Thứ bậc bị đảo: tên media "coded-1080p30…" (16 px) to hơn tiêu đề panel "Thư viện media" (15 px). Xem `02-clips-selected-1440.png`.
   - Toolbar ở 1440 to hơn rõ so với demo (13 px). Nhãn bị cắt thành "Lưu thành…".
   - Guidelines §Typography ghi 13 px là body.
   - `:root` ở `src/renderer/app/app.css:2` chỉ đặt `font-family` và `line-height`.
   - Sửa: thêm `font-size: 13px` vào `:root`, rồi chạy lại `toolbar-layout.spec.ts` và `workspace-layout.spec.ts` vì độ rộng nút sẽ đổi.
4. **Lỗi dự án ở thanh trạng thái bị cắt và không đọc được.** Ảnh `06b-statusbar-crop-1100.png`: "Tệp dự án bị hỏng ho…". Không có nút đóng, lỗi nằm lại đến lần mở hoặc lưu sau. Lỗi lưu dạng chuỗi đã dịch (`project-actions.ts:84,95,108,118,139`), nên khi đổi VI→EN chữ không đổi theo, khác toast vốn lưu mã lỗi. Xử lý theo câu hỏi 1.

### Medium
5. **Dấu X che nhãn clip.** Ảnh `08-focus-clip-selected.png`: "co[X]d-1080p30…". Nền X trong 70 % nên chữ lộ ra phía sau (`timeline.css:51`, `FadeMarkers.tsx:46-56`). Demo đặt X ở giữa vùng chồng, top 16 px, cao bằng track trừ 32 px. Tách nút X ra (câu hỏi 5) sẽ sửa luôn lỗi này.
6. **Tay nắm trim gần như không thấy kể cả khi đã hiện.** Lớp phủ trắng 12 % trên `--v-body` = 1,41:1 (`tokens.css:30`, `timeline.css:35-37`). Ảnh `10-trim-hover-c3.png` và `10-trim-selected-c2.png` gần như không thấy tay nắm. Demo dùng thanh hổ phách 3 px, cao 40 % (`--select` trên `--v-body` = 5,41:1).
7. **Toast tự tắt khi focus đang ở nút đóng thì focus rơi về `body`.** `notify-store.ts:24-27` hẹn giờ 8 s và không xét hover/focus. Ảnh `05c-toast-focus-1100.png`: focus nằm trong toast. Sửa theo câu hỏi 3.
8. **Ô Cài đặt sai giá trị chỉ báo bằng màu viền.** Ảnh `04-settings-vi-invalid-1100.png`: viền đỏ, dòng gợi ý vẫn màu `--tx3` như bình thường, không có câu báo lỗi (WCAG 1.4.1, 3.3.1). `SettingsDialog.tsx:119-122,135-138`.
   - Sửa: khi `aria-invalid`, dòng gợi ý chuyển màu `--danger` và có thêm icon `warn` (`--danger` trên `--s1` cần đo; trên `--danger-bg` là 7,79).
9. **"— chưa lưu" bị cắt cùng với tên dài.** `project/index.tsx:37` nối trạng thái vào cuối tên, nên tên 200 ký tự làm mất dấu hiệu chưa lưu (`06b-statusbar-crop-1440.png`). Demo tách thành chấm hổ phách + "chưa lưu", không bị co. Sửa: đặt `<span>` riêng với `flex: none`.
10. **Hộp thoại Xuất video lệch demo đã duyệt.** Radio gốc, "Xuất" là nút thường đứng trước "Đóng", không có `.btn-pri` (`ExportDialog.tsx:46-99`, ảnh `03-export-1440.png` so với `export-dark.png`). Không sub-phase 14a–14g nào nhận việc này (bảng sở hữu ở index P14 không có `ExportDialog.tsx`).
    - Đề xuất tối thiểu: "Xuất" dùng `.btn-pri` và đứng cuối bên phải (Huỷ, Xuất). Thẻ chọn kích thước như demo để backlog.

### Low
11. Chữ trên thước thời gian 10 px (`timeline.css:17`), dưới mức tối thiểu 11 px của guidelines.
12. Nút "Phiên bản & giấy phép" đứng sát tên khi tên ngắn (`02-clips-selected-1440.png`) và bị đẩy sang phải khi tên dài. Demo luôn đặt nút ở mép phải. Sửa: `.statusbar .panel.about { margin-left: auto }` (`app.css:23-28`).
13. Toast nằm đè lên vùng track (`05-toast-1100.png`, che A1/T1 và đuôi clip đang chọn). Chấp nhận được vì toast không chặn thao tác và tự tắt, nhưng nếu nhiều toast hơn thì nên dời lên phía trên khung timeline. Gear chưa có phím tắt ⌘, (macOS quen dùng).

### Đã kiểm, đạt
- Focus trên toolbar (`08-focus-toolbar-project-group.png`): vòng xanh 2 px rõ trên `--s1`. Focus trả về gear sau Esc (`05-toast-1100.png`). Clip vừa chọn vừa focus hiện đủ hai viền (`08-focus-clip-selected.png`).
- Gear 16 px (ảnh dpr 2): 8 răng + lõi tròn nhìn ra bánh răng, nét đều với icon lưu/mở. Không cần sửa. Chưa xem ở 1x.
- Không tràn ngang ở cả 1440 và 1100. Tên 200 ký tự cắt bằng "…" trong thanh 28 px. Tiếng Việt đủ dấu ở mọi ảnh, kể cả "Ăn quả nhớ kẻ trồng cây" và "đường ưu ái ở Đà Nẵng" trên clip.
- Tương phản: lỗi dự án `#FFA294/#121110` 9,74 · toast 7,79 · nhãn clip `#F2EFE9/#2A4560` 8,64 · `--tx2/--s1` 8,56 · X: chữ trên nền pha 13,03, viền 5,41 · focus trên làn 8,65.

## Câu hỏi còn mở (khuyến nghị cho 7 câu PM hỏi)

1. Có chuyển lỗi dự án từ thanh trạng thái sang toast không?
   - Khuyến nghị: **có**, cho các lỗi xảy ra một lần (mở, lưu, lưu thành, parse): gọi `pushError(r.error.code)` thay cho `projectUi.set({ error })`. Thanh trạng thái chỉ giữ trạng thái kéo dài (chưa lưu, tự lưu lỗi) dưới dạng chỉ báo ngắn, đúng quy tắc L1 "thanh trạng thái chỉ chứa dữ liệu". Bằng chứng: `06b-statusbar-crop-1100.png` cắt câu lỗi còn 3 chữ, còn toast hiện đủ câu và có nút đóng (`05b-toast-crop-1100.png`).
   - Phải sửa kèm: `tests/e2e/app/statusbar-overflow.spec.ts` (test `…real_project_error_has_title…` đang kiểm alert ở thanh trạng thái). Câu riêng `project.error.*` cần gộp vào `notify.error.*` hoặc truyền key vào toast.
   - Hệ quả nếu chọn sai: giữ nguyên thì người dùng ở 1100 px không đọc được lý do mở tệp thất bại, và lỗi không đổi ngôn ngữ. Chuyển mà không làm câu 3 thì lỗi biến mất sau 8 s trước khi kịp đọc.
   - Độ tin cậy: cao.
2. Tay nắm trim lúc nghỉ để opacity 0 (hiện tại) hay 0,35?
   - Khuyến nghị: **giữ 0**. Ở 0,35 tay nắm trên clip video chỉ đạt 1,13:1, tức không thấy gì mà vẫn thêm nhiễu. Demo cũng để 0 lúc nghỉ. Việc cần làm là trạng thái hiện (hover/chọn): thay lớp phủ 12 % bằng thanh `--select` 3 px, cao 40 %, như demo (5,41:1 trên `--v-body`). Con trỏ `ew-resize` giữ vai trò gợi ý khi rê chuột.
   - Hệ quả nếu chọn sai: 0,35 không giúp người dùng tìm ra tay nắm. Giữ trạng thái hiện như bây giờ (1,41:1) thì vẫn khó trim chính xác.
   - Độ tin cậy: cao (số đo + ảnh `10-trim-*.png`).
3. Toast có dừng đếm 8 s khi hover hoặc focus không?
   - Khuyến nghị: **có, cả hai**. Dừng khi `pointerenter`/`focusin` trên toast, chạy tiếp phần thời gian còn lại khi `pointerleave`/`focusout`. Nên dừng thêm khi cửa sổ mất focus. Khi toast có focus bị đóng, chuyển focus về phần tử trước đó hoặc toast kế tiếp (WCAG 2.2.1, tránh mất focus).
   - Hệ quả nếu chọn sai: người đọc chậm hoặc dùng bàn phím mất câu lỗi giữa chừng. Focus rơi về `body`, Tab bắt đầu lại từ đầu trang.
   - Độ tin cậy: cao.
4. Giới hạn cache có cho 0 GB, hay tối thiểu 1 GB?
   - Khuyến nghị: **tối thiểu 1 GB ở UI**: `parseCacheLimitGb` từ chối dưới 1 (`settings-model.ts:12-15`), gợi ý "Từ 1 đến 1.024 GB". Main vẫn nhận ≥ 0, schema giữ nguyên. Lý do: `evictToLimit` (`cache-manager.ts:139-151`) xoá mọi proxy/sprite/sóng âm không bận cho tới khi tổng ≤ 0. Với 0, hình thu nhỏ và sóng âm trên timeline mất sau mỗi job, còn proxy phải dựng lại. Người dùng muốn dọn chỗ đã có nút "Xoá bộ nhớ đệm".
   - Hệ quả nếu chọn sai: cho 0 thì gõ nhầm "0" làm timeline mất hình thu nhỏ và CPU dựng lại liên tục mà không có lời giải thích.
   - Độ tin cậy: trung bình (đọc code, chưa chạy thật ở 0 GB).
5. Nút X nằm lồng trong clip có `role=button aria-pressed` (14f L4): chấp nhận được không, hay cần đổi cấu trúc?
   - Khuyến nghị: **không chấp nhận lâu dài; đổi cấu trúc theo demo**. Đưa `<button class="timeline-xfade">` thành phần tử anh em của các clip trong `.timeline-lane`, định vị tuyệt đối giữa vùng chồng, `z-index` trên clip. Trong DOM, đặt nút ngay sau clip "from" để thứ tự Tab là A → X → B.
   - Lý do: ARIA coi con của `role=button` là trình bày, nên trình đọc màn hình có thể nuốt nút X vào tên clip (lỗi "nested-interactive"). Ngoài ra `overflow: hidden` của clip đang cắt focus ring (High #1) và X che nhãn (Medium #5). Cách này cũng bỏ được chốt `e.target !== e.currentTarget` ở `TimelineItemView.tsx:39`.
   - Hệ quả nếu chọn sai: giữ lồng thì VoiceOver đọc không ổn định, focus ring vẫn cắt. Đổi cấu trúc thì phải sửa `fade-markers.spec.ts` (đang tìm marker trong `itemLocator(b)`) và `settings.spec.ts` (tương tự).
   - Độ tin cậy: cao về vấn đề; trung bình về công sức (~0,5 ngày, gồm e2e).
6. Nút zoom dạng icon (backlog): làm bây giờ hay để sau?
   - Khuyến nghị: **làm ngay, cùng lần sửa High #2**. Icon `zin`/`zout` đã có (`icons.tsx:35-36`), demo dùng `.btn-ico`. Hiện 2 nút này là nút nền đặc, lạc tông giữa các nút ghost. Hai nhãn "Thu nhỏ"/"Phóng to" là một phần nguyên nhân làm hàng điều khiển xuống dòng ở 1100. Giữ `data-testid` thì `toolbar-layout.spec.ts:185` không phải sửa; `aria-label` + `title` giữ tên.
   - Hệ quả nếu chọn sai: để sau thì bản 0.1.0 ra với timeline mất ~35 px ở cửa sổ nhỏ nhất và một cặp nút lệch kiểu.
   - Độ tin cậy: cao.
7. Ô số trong Settings (L2): Esc bỏ nháp không báo, và nháp sai bị xoá khi ô khác lưu. Có chấp nhận được không?
   - Khuyến nghị: **Esc bỏ nháp thì chấp nhận được** (Esc = huỷ theo quy ước macOS). Tốt hơn nữa là làm Esc 2 bước: lần đầu trả ô về giá trị đã lưu, lần sau mới đóng. **Nháp sai bị xoá khi ô khác lưu thì không chấp nhận**: viền đỏ mất, ô hiện lại giá trị cũ, người dùng tưởng đã lưu. Sửa: `save()` chỉ reset nháp và cờ lỗi của đúng ô vừa lưu (`SettingsDialog.tsx:66-73`). Thêm câu báo lỗi bằng chữ (Medium #8).
   - Hệ quả nếu chọn sai: người dùng gõ "1,5x", đổi chất lượng, rồi đóng hộp thoại với niềm tin là giới hạn đã đổi.
   - Độ tin cậy: trung bình-cao (đọc code. Ảnh `04-settings-en-*` cho thấy nháp "abc" vẫn còn sau khi đổi ngôn ngữ, vì `saveLocale` không gọi `save`. Chưa chụp trường hợp đổi chất lượng).

## Ghi chú cho PM
- `tests/e2e/zz-ui-review-screens.spec.ts` chỉ chụp ảnh và đo style, không assert thiết kế. Đường dẫn ảnh đang ghi cứng vào scratchpad của phiên này. Nếu giữ lại thì nên đổi sang `test-results/` hoặc bỏ khỏi bộ e2e chính.
- Đề xuất cập nhật `docs/design-guidelines.md` sau khi sửa: ghi `:root font-size 13px`; tay nắm trim = thanh `--select`; thanh trạng thái không chứa lỗi một lần; quy tắc toast (dừng khi hover/focus, trả focus).
