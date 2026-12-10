# docs-manager: T-060 P10 docs merge (2026-12-02)

Mode: update. Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate. Contract: `IPC_CONTRACT_VERSION = 4` (`src/shared/ipc-contract.ts:10`), unchanged.

## Đã thay đổi

Line numbers: "trước" = file before this run, "sau" = file now.

### 1. FRD FR-015 / BRD A-007 (requirements/)
- `requirements/FRD.md:45` (FR-015): trước và sau cùng dòng 45. Thêm: file tối đa 10 MiB, 20000 cue hợp lệ, danh sách dòng lỗi tối đa 200, phần dư bỏ im lặng. Code: `subtitle-service.ts:17,19`, `srt.ts:18,72`.
- `requirements/FRD.md:48` (FR-018): thêm "tắt được cho từng lần export". Code: `ExportDialog.tsx:46`, `export-model.ts:20` (mặc định bật).
- `requirements/FRD.md:50` (ghi chú): "chưa có trong code" thành "đã có trong code từ P10" (sai thời, `SUBTITLE_POSITION` ở `overlay-geometry.ts:7`). Thêm kích thước preset: 1080p 1920×1080, 720p 1280×720, dọc 1080×1920 (`export-presets.ts:14-16`; ảnh chữ vẽ ở kích thước preset: `collect-export-rasters.ts:16-25`).
- `requirements/BRD.md:95` (A-007): trước và sau cùng dòng 95. Thêm UTF-16 LE/BE có BOM, 10 MiB, 20000 cue. Cột rủi ro: Windows-1258 nay bị `SRT_ENCODING_UNSUPPORTED`, không dò encoding (OQ-012 DECIDED 2026-11-27; `srt.ts:22-33`).
- Không đổi AC, scope, FR-026 (đã đúng 1080×1920).

### 2-4. docs/API_CONTRACT.md
- Dòng 34 (`dialog:openSubtitle`): thêm "chỉ cho file đầu tiên", "kênh mới ở v4". Code: `dialog-ipc.ts:65-71`.
- Dòng 67-68 trước, 67-68 sau (`subtitle:importSrt`, `subtitle:exportSrt`): viết lại đủ request, response, lỗi.
  - Import: `srt-too-large`, `srt-too-many-cues`, `not-granted`, `extension-mismatch`, `not-a-file`, errno; `details.warnings: { line, reason }[]` tối đa 200, bỏ im lặng.
  - Export: `not-granted`, `extension-mismatch`, errno, trần 20000 cue (schema `ipc-schemas.ts:78`).
- Dòng 73 (`export:start`): lỗi trỏ tới ghi chú 2026-11-25 và 2026-12-02.
- Dòng 90 trước; dòng 90-93 sau: thêm 3 gạch đầu dòng: kích thước preset, `burnSubtitles` quyết định danh sách `rasters`, `rasters` tối đa 20000 (`ipc-schemas.ts:86-89`).
- Dòng 114 trước, 117 sau (`VALIDATION_ERROR`); 122 trước, 125 sau (`SRT_*`); 126 trước, 129 sau (`IO_PERMISSION_DENIED`): thêm lý do mới. Cột retryable giữ nguyên (test đọc cột này).
- Dòng 162-171 trước (mục "v4 — P10a ... chưa hợp nhất", 4 hàng): xoá heading và bảng, thay bằng một ghi chú hành vi ở dòng 165-172 sau, cùng kiểu với các ghi chú cũ. Không đổi chữ trong dấu ngoặc của các quyết định đã duyệt.
- Dòng 168 sau (mục 4): `details.warnings`, `line` tính từ 1 (dòng đầu khối nếu thiếu `-->`, ngược lại dòng thời gian), `reason` ∈ `bad-timestamp`, `end-not-after-start`, `empty-text`.
- Dòng 170 sau (mục 3 và 6): thứ tự kiểm `raster-*` kèm dòng trong `export-raster-check.ts`. Dòng 171: `RASTER_*`, `raster-failed`, `start-failed` chỉ ở renderer; `raster-missing` là `Error` ném ở `overlay-stage.ts:57,59`, không tới được sau `checkRasters`.
- Dòng 172 sau (mục 5): `outlinePx` = px trên khung cao 1080, độ rộng thật `outlinePx * frameHeight / 1080` (`text-layout.ts:48-54`); 3 → 3 px ở 1080p, 2 px ở 720p, khoảng 5,33 px ở dọc 1920. Đặt ở đây vì API_CONTRACT không có bảng `TextStyle`; xem câu hỏi 2.
- Dòng 180 trước, 181 sau: câu "Xem mục v4 — kế hoạch P10" đổi thành "Xem ghi chú hành vi 2026-12-02". Dòng 182 sau: hàng changelog mới 2026-12-02, version `4 (không đổi)`, chỉ sửa tài liệu.

### 6. Dòng tham chiếu cũ trong ghi chú P08 (API_CONTRACT)
Số dòng đã kiểm lại từng cái trong code.
- `export-service.ts`: `:52` → `:53`, `:56` → `:57`, `:52,56` → `:53,57`, `:94,128,129` → `:99,133,134`, `:41,136` → `:41,141`, `:90,91,104` → `:95,96,109` (dòng 119 và 159-161 sau).
- `dialog-ipc.ts:44` → `:45`; `media-ipc.ts:17,23` → `:6,21`; `ipc-contract.ts:76` → `:80` (dòng 109 sau).
- Còn đúng, không đổi: `export-service.ts:76,77,79,84,85,89`, `compile-export.ts:23,25,31,44,48`, `frame-grid.ts:20`, `export-limits.ts:4-5`, `validate-filter-script.ts:70-84`, `ipc-dispatch.ts:13`, `export-publish.ts:69,76,78`, `job-errors.ts:51,67`, `ffmpeg-spawn-policy.ts:6-14,39-52`, `cache-manager.ts:47,161,172`, `export-activity.ts:13-14`.
- `raster-not-png` ở ghi chú P08 (dòng 158 sau): nghĩa đủ = ngắn hơn 33 byte, sai chữ ký 8 byte, loại chunk đầu khác `IHDR`, hoặc độ dài chunk đầu khác 13 (`export-raster-check.ts:22-27`). Cùng nghĩa ở dòng 170. Hộp thoại export gom nó chung thông báo với `raster-size-mismatch` (`raster-refusal.ts:9-10`).

### docs/TECHNICAL_DESIGN.md (ghi chú P08 và các câu P10 đã sai)
- Dòng 71 trước và sau: bỏ `rasters-unsupported` và `export-service.ts:75` (cả hai không còn trong code), thay bằng `checkRasters` (`export-service.ts:79`); "Chưa có: chữ..." đổi thành chữ đã cài ở P10, còn lại P11 và P12 (3 stage rỗng: `audio-gain-stage.ts`, `color-adjust-stage.ts`, `transition-stage.ts`).
- Dòng 56: lớp chữ preview không còn là stub (`overlay-pass.ts:77,99`).
- Dòng 65: chụp khung đã cài (`frame-renderer.ts:98-124`, `PREVIEW_OVERLAY_LOST` ở `:110`); bỏ cờ "kế hoạch P10, chưa có trong code".
- Dòng 78: bỏ "hiện collectExportRasters trả []".
- Dòng 109: bỏ "chưa cài" (`overlay-stage.ts:49-63`, `-loop 1` ở `:39`); "v4 kế hoạch" thành "ghi chú 2026-12-02".
- Dòng 194: font nay có ở `src/renderer/assets/fonts/` (6 file TTF), sha256 ở `licenses/fonts/SOURCES.md`.

### 7. docs/ARCHITECTURE_DECISIONS.md
- Thêm một gạch đầu dòng ở dòng 103 (trước "Related requirements" của ADR-005): `SUBTITLE_POSITION = { x: 0.5, y: 0.9, anchor: 'center' }` (`overlay-geometry.ts:7`); text mới tạo `{ x: 0.5, y: 0.5, anchor: 'center' }` (`text-commands.ts:33`, đổi được qua `updateTextOverlayCommand`). Không đổi chữ của quyết định. Đối chiếu từng mệnh đề của Decision/Consequences ADR-005 với code (vị trí, quy tắc khung, cue chồng, kiểm PNG, `-loop 1`, `PREVIEW_OVERLAY_LOST`, font): không thấy mệnh đề nào sai.

## Đã kiểm chứng
- `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts`: rc 0, 14/14 pass (sau mọi sửa API_CONTRACT).
- `rg -q "srt-too-many-cues|details.warnings|outlinePx" docs/API_CONTRACT.md`: rc 0, 6 dòng khớp (67, 125, 167, 168, 172, 182).
- Chỉ file được phép đổi: sha256 trước/sau toàn repo (không tính node_modules, .git, dist, out, release). Khác biệt đúng 5 file: `docs/API_CONTRACT.md`, `docs/TECHNICAL_DESIGN.md`, `docs/ARCHITECTURE_DECISIONS.md`, `requirements/FRD.md`, `requirements/BRD.md`. Bằng chứng ở thư mục scratchpad `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10-docs/`: `before.sha`, `after.sha`, `test.out`, bản sao `TECHNICAL_DESIGN.before.md`. File report này tạo sau khi chụp sha.
- Mọi số dòng trong ghi chú mới đã đọc lại trong code ở phiên này: `subtitle-service.ts`, `srt.ts`, `export-raster-check.ts`, `export-service.ts`, `ipc-schemas.ts`, `overlay-stage.ts`, `text-layout.ts`, `raster-refusal.ts`, `export-flow.ts`, `dialog-ipc.ts`, `io-errors.ts`.
- Không dùng git, không rm, không chạy Electron.

## Chưa kiểm chứng
- Dòng tham chiếu P06 trong API_CONTRACT dòng 119 và 153: `relink-service.ts:50,70`, `probe.ts:20,48`, `media-import-service.ts:22`. Đọc nhanh: `probe.ts:20`, `probe.ts:48`, `media-import-service.ts:22` có nội dung khớp; `relink-service.ts:70` hiện là dòng `probeDuration`, chưa đối chiếu với câu văn. Ngoài phạm vi (ghi chú P06).
- TECHNICAL_DESIGN dòng 111 "chi tiết filter cho P10-P12 vẫn là đề xuất": phần P10 có thể đã cũ, chưa sửa.
- `database/DATABASE_DESIGN.md:97` (mô tả `TextStyle`) chưa có đơn vị `outlinePx`; ngoài danh sách được phép ghi.
- `requirements/ACCEPTANCE_CRITERIA.md` AC-018 chưa sửa (không được phép, xem câu hỏi 1). Chỉ đọc.
- Hành vi runtime của dialog, rasterizer: chỉ đọc code, không chạy ứng dụng.

## Còn lại
- Changelog `docs/project-changelog.md`, roadmap: project-manager, không đụng.
- `src/shared/project/project-types.ts` `TextStyle.outlinePx` chưa có comment đơn vị (code-reviewer 10b L3); cần dev.
- Hàng changelog 2026-12-02 trong API_CONTRACT do tôi thêm (bảng Changelog của chính file này); bỏ nếu project-manager muốn tự giữ.

## Câu hỏi chưa giải quyết

1. AC-018 (`requirements/ACCEPTANCE_CRITERIA.md`) ghi "cảnh báo `SRT_PARSE_ERROR` nêu số dòng của 2 cue lỗi". Code: khi còn cue hợp lệ, import trả `ok` với `data.warnings: { line, reason }[]`, không có lỗi; `SRT_PARSE_ERROR` chỉ khi 0 cue hợp lệ (`subtitle-service.ts:65,68`). Tôi không sửa AC.
   - Khuyến nghị: chủ sản phẩm duyệt sửa AC-018 thành "cảnh báo (`warnings`) nêu số dòng của 2 cue lỗi".
   - Hệ quả nếu chọn sai: tester viết case chờ `SRT_PARSE_ERROR` ở ca 98/100 cue sẽ fail oan, hoặc ai đọc AC hiểu nhầm là import bị lỗi.
   - Độ tin cậy: cao (đã đọc code và test bám `warnings`).

2. Đơn vị `outlinePx` nên nằm ở `database/DATABASE_DESIGN.md:97` (nơi duy nhất mô tả các trường `TextStyle`); file này ngoài danh sách được phép. Tôi đặt ở API_CONTRACT dòng 172.
   - Khuyến nghị: cho phép docs-manager thêm một câu vào DATABASE_DESIGN.md ở lượt sau, kèm comment ở `project-types.ts` (dev).
   - Hệ quả nếu chọn sai: người đọc schema không thấy đơn vị, `outlinePx` bị hiểu là px của khung xuất (viền ở 720p và dọc sai).
   - Độ tin cậy: cao.

3. FR-015 nay nêu giới hạn 10 MiB, 20000 cue, 200 cảnh báo ngay trong dòng yêu cầu. Đây là mô tả hành vi đã giao, nhưng có thể bị đọc là siết yêu cầu.
   - Khuyến nghị: giữ; nếu muốn FR không có số, chuyển sang ghi chú dưới bảng, nội dung không đổi.
   - Hệ quả nếu chọn sai: giữ nhầm thì FR có số cứng mà owner coi là chi tiết cài đặt; bỏ nhầm thì bộ test và người đọc FR không thấy trần.
   - Độ tin cậy: trung bình.

4. Hàng changelog 2026-12-02 ghi version `4 (không đổi)` vì chỉ sửa tài liệu, theo quyết định "docs note only" của owner cho `details.warnings`. Quy tắc đầu file nói đổi sau freeze thì tăng version; tôi không đổi chữ ký hay code.
   - Khuyến nghị: giữ version 4.
   - Hệ quả nếu chọn sai: nếu owner coi lý do lỗi mới là đổi hợp đồng thì phải tăng lên 5, sửa `ipc-contract.ts:10`, hằng ở test và `app:getInfo`.
   - Độ tin cậy: cao (không có kênh, request hay response mới nào ngoài v4 đã freeze ở P10a).

## Bổ sung sau duyệt Q1 và Q2 (2026-12-02)

Owner duyệt Q1 và Q2. Q3 (giữ trần trong FR-015) và Q4 (giữ version 4) giữ nguyên.

### Đã thay đổi
- `requirements/ACCEPTANCE_CRITERIA.md:33` (AC-018), trước và sau cùng dòng 33. Cột kết quả: "cảnh báo `SRT_PARSE_ERROR` nêu số dòng của 2 cue lỗi" đổi thành "kết quả import trả cảnh báo (`data.warnings`) nêu số dòng của 2 cue lỗi", kèm chú thích `SRT_PARSE_ERROR` chỉ trả khi không có cue hợp lệ nào (`subtitle-service.ts:65,68`). Giữ nguyên input (100 cue, 2 cue sai timestamp), "98 cue vào track", "ms × 1000".
- `database/DATABASE_DESIGN.md:97`, trước và sau cùng dòng 97: thêm một câu sau "`fontId` trỏ font đóng gói (OQ-007).": `outlinePx` tính bằng pixel trên khung cao 1080, độ rộng thật = `outlinePx * frameHeight / 1080` (`text-layout.ts:48-54`).

### Đã kiểm chứng
- Đọc lại `subtitle-service.ts:62-68` (lỗi `SRT_PARSE_ERROR` ở :65 khi 0 cue, `ok({cues, warnings})` ở :68) và `text-layout.ts:48-54` trong lượt này.
- sha256 toàn repo (loại node_modules, .git, dist, out, release) so với ảnh chụp sau lượt đầu: chỉ khác `requirements/ACCEPTANCE_CRITERIA.md`, `database/DATABASE_DESIGN.md` và file report này. Bằng chứng: `followup-before.sha`, `followup-after.sha`, `after2.sha` trong `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10-docs/`.
- Không chạy lại test (không đụng `docs/API_CONTRACT.md`). Không git, không rm.

### Chưa kiểm chứng
- Hàng AC-018 trong `requirements/FRD.md` (bảng truy vết) chỉ trỏ ID, không đổi; `rg SRT_PARSE_ERROR` trong requirements, database, docs, tests: AC-018 là nơi duy nhất ghi nó như cảnh báo; `OPEN_QUESTIONS.md:90` (OQ-012) có nhắc nhưng chưa đọc kỹ xem có cùng cách hiểu cũ không; chưa quét `plans/`.

### Còn lại
- Câu hỏi 1 và 2 ở trên đã đóng. Phần "Gaps" về `DATABASE_DESIGN.md` và AC-018 không còn. Comment đơn vị ở `project-types.ts` vẫn cần dev.
