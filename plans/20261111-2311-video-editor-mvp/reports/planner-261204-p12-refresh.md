# P12 refresh · planner · 2026-12-04

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/`. Direct mode (không SU). Không sửa code, test, docs, `plan.md`, `progress.md`, `PROJECT_STATUS.md`, file P10/P11; không git, không xoá gì. Số đo chạy bằng `vendor/ffmpeg/bin/ffmpeg` trong scratchpad, không ghi vào repo.

## File đã ghi
- `phase-12-color-adjust-and-transitions.md`: viết lại thành chỉ mục (64 dòng, 10 202 B): D1-D8, bảng AC, quy trình mutant, IPC/file chung, Conflict Prevention, Rollback.
- `phase-12a-color-adjust-formula-validator-shader-inspector.md`: mới (108 dòng, 15 284 B), AC-026.
- `phase-12b-crossfade-fade-black-geometry-export-preview.md`: mới (106 dòng, 15 339 B), AC-027, AC-028.
- Chia như P11: một file sẽ vượt 15 KB.

## Số đo (2026-12-04, FFmpeg 9.0.2 LGPL của dự án)
- `-h filter=eq` ⇒ `Unknown filter 'eq'`. Có `lutyuv`, `hue`, `xfade`, `fade`, `settb`. `colorlevels`/`colorchannelmixer` không có trong build, `curves` bị cấm (`configure-flags.txt:94`).
- `lutyuv=y=(val-128)*C±K` trên ramp Y 0..255: khớp `trunc` + kẹp 0..255, **lệch 0** (4 bộ, gồm K âm). Có `clip(…,minval,maxval)` thì kẹp 16..235, cũng lệch 0. `hue=s=S`: U/V lệch ≤ 1. `lutyuv` + `hue` chạy trên `yuva420p`, giữ alpha.
- swscale (khung tạm dừng/chụp, `still-frame-pass.ts:43`) với fixture `bt709`: RGBA khớp BT.709 sai lệch trung bình 0,29, max 1 (BT.601: 2,95, max 18).
- `fade` `st/d` hoặc `nb_frames=N`: khung cuối Y = 23-24 (> 20, trượt AC-028). `nb_frames=N−1` với out `start_frame=F−N`: khung đầu và khung cuối 16, khung N−1 đủ sáng.
- `xfade` 2 fixture AC-027 (4K HEVC VFR + 1080p60, mỗi bên 3 s) qua đúng `clipSourceChain`: rc 0, 150 khung, 5,000 s, gắn bt709, ~1 s. Trọng số B ở khung k = k/30. Không cần `settb`.
- Miếng 8×8 tại (960,810): gốc YUV (146, 117, 115), RGB PNG (128, 160, 128). Màu (0,2; 1,5; 1,5): YUV (206, 112, 108-109), RGB (185-187, 234-235, 187). Màu (0,2; 1,5; 0) trên A crossfade sang B: khung 60/75/89/90 có Y = 205,7 / 175,9 / 147,9 / 146,0.
- `-i -` bị từ chối (`Protocol not found`); `-i pipe:0` và output `-` thì chạy được.

## Plan cũ lệch code: đã sửa
1. Validator S-01 chỉ nhận số/size/enum (`validate-filter-script.ts:12,61-65`). Biểu thức `lutyuv` bị `value-not-allowed`, nên mọi export có màu sẽ fail. Plan mới thêm kind `'lutyuv-linear'` (D1, Q1).
2. `piecesOf` cắt đầu clip `to` ở `cursor` (`video-clip-chain.ts:30`), nên `joinTrackSegments` không có khung để `xfade`. Plan mới sửa `video-clip-chain.ts`.
3. `clipFadeFilters` không biết mảnh nào chứa đầu/cuối clip. Clip dài bị chia đoạn sẽ fade ở mọi mảnh. Plan mới thêm tham số `PieceSpan`.
4. Fade dạng thời gian để khung cuối Y = 23. Plan mới dùng fade theo khung (D4).
5. "Lệnh bọc `deleteItemsCommand`" không có tác dụng vì phím Delete gọi thẳng hàm P05. Plan mới thêm 1 dòng vào `deleteItemsCommand` (`timeline-commands.ts:118`), nếu không thì xoá clip có transition bị store từ chối `REF_MISSING`.
6. Plan cũ có 3 nút toolbar, đụng cổng `toolbar-layout.spec.ts` 1100 px. Plan mới bỏ, theo P11 D5 (D6).
7. Plan cũ ghi shader nhận RGB từ `<video>`. Thực tế khung tạm dừng/chụp là RGBA swscale từ media gốc (ADR-004 amendment 2026-11-26). Shader dùng BT.709 (đã đo).
8. Golden cũ chỉ so SSIM. Plan mới kiểm thêm giá trị pixel tuyệt đối (YUV export, RGB preview/export) ở toạ độ/khung cố định.
9. Bỏ `settb` dự phòng (đo không cần). Lệnh golden/e2e chuyển sang `with-out-lock.mjs` / `e2e:locked`.
10. Đổi tên interface: `colorAdjustYuv` → `adjustYuv8`, `colorAdjustFilterString` → `colorFilterParts`. 5 lệnh transition gộp thành `setClipTransitionCommand` (0 = bỏ).

## Quyết định (owner/PM xác nhận qua câu hỏi dưới)
D1 `lutyuv` không nháy + `hue`, kind validator mới · D2 công thức một chỗ, GLSL BT.709 limited · D3 màu áp cả viền letterbox · D4 fade theo khung N−1 · D5 crossfade chỉ hiệu lực khi phần chồng = d · D6 không nút toolbar, section `effects` order 40 · D7 lệnh dồn clip cùng track · D8 audio vùng chồng giữ nguyên.

## OWNED (đường dẫn chính xác)
**12a create:** `src/shared/color-adjust-formula.ts`; `src/renderer/features/effects/{effects-commands.ts,effects-actions.ts,EffectsInspector.tsx,inspector-section.tsx}`; `src/renderer/features/effects/locales/{vi,en}.json`; `tests/unit/shared/color-adjust-formula.test.ts`; `tests/unit/shared/export-compiler/color-adjust-stage.test.ts`; `tests/unit/renderer/effects/{color-adjust-pass,effects-commands,effects-actions}.test.ts`; `tests/integration/transitions/{frame-analysis.ts,color-formula-ffmpeg.test.ts,color-adjust-export.test.ts}`; `tests/e2e/effects/effects-inspector.spec.ts`; `tests/golden/{effects-pixels.ts,effects-transitions.spec.ts}`.
**12a modify:** `src/shared/export-compiler/stages/color-adjust-stage.ts` (cả file); `src/renderer/preview-engine/passes/color-adjust-pass.ts` (cả file); `src/shared/export-compiler/filter-option-schema.ts:7` + khối mới sau `:17`; `src/shared/export-compiler/validate-filter-script.ts:12-13,61-65`; `src/renderer/preview-engine/gl-shaders.ts:36`; `tests/unit/shared/export-compiler/validate-filter-script.test.ts` (+3 test).
**12b create:** `src/shared/transition-geometry.ts`; `src/renderer/features/effects/transition-commands.ts`; `tests/unit/shared/transition-geometry.test.ts`; `tests/unit/shared/export-compiler/{transition-stage,compile-export-transitions}.test.ts`; `tests/unit/renderer/effects/{transition-pass,transition-commands}.test.ts`; `tests/unit/renderer/timeline/delete-clip-drops-transitions.test.ts`; `tests/integration/transitions/{crossfade-export,fade-black-export}.test.ts`.
**12b modify:** `src/shared/export-compiler/stages/transition-stage.ts` (cả file); `src/renderer/preview-engine/passes/transition-pass.ts` (cả file); `src/shared/export-compiler/video-clip-chain.ts:19-40,52-70`; `filter-option-schema.ts` (khối P12: `xfade`, `fade`); `src/renderer/features/timeline/commands/timeline-commands.ts:118` (+1 dòng); file 12a: `EffectsInspector.tsx`, `locales/{vi,en}.json`, `effects-inspector.spec.ts`, `effects-transitions.spec.ts`.

## File chung
- **Với P11: chỉ `filter-option-schema.ts`.** P11 chèn trong khối audio `:22-29`. P12 sửa dòng 7 (thêm kind vào union) và chèn khối mới sau `:17`. Hai hunk khác nhau, ai hợp nhất sau thì rebase. Lưu ý: brief nói "P12 chỉ THÊM dòng", nhưng **dòng 7 bắt buộc phải sửa** (Q1).
- File đã xong của phase khác mà P12 sửa (ngoài Owns ở `plan.md:26`): `validate-filter-script.ts`, `video-clip-chain.ts` (P08), `gl-shaders.ts` (P07), `timeline-commands.ts` (P05). P11 không sửa file nào trong số này.
- Không sửa: `segment-plan.ts`, `compile-export.ts`, `clip-source-chain.ts`, `still-frame-pass.ts`, `overlay-stage.ts`, file audio, `src/shared/project/**`, `src/shared/ipc-*.ts` (IPC giữ v4), `src/main/**`, `scripts/**`, `package.json`.

## Việc của PM ở plan.md (tôi không sửa)
- Hàng P12 (`plan.md:26`): link chỉ mục + 12a + 12b. Owns thay bằng danh sách OWNED trên. Depends: 07, 08, 09, và 12a → 12b. Effort M-L. Rollback: "revert 12b rồi 12a; không migration".
- Hàng AC (`plan.md:45`): `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts` + `npm run test:integration -- tests/integration/transitions` + `npm run e2e:locked -- tests/e2e/effects`.
- Việc docs sau P12 (docs-manager): `requirements/OPEN_QUESTIONS.md:27` vẫn ghi OQ-016 OPEN, dù spike đã giải; `docs/TECHNICAL_DESIGN.md:56` vẫn ghi màu/transition là stub; ghi kind validator mới vào tài liệu S-01.

## Rủi ro chính
- Kind validator mới chạm S-01. Regex neo hai đầu, không nhận nháy/phẩy/hai chấm. Cần `security-auditor` trước khi merge.
- Pool preview có 2 phần tử/track: crossfade < 1 s cộng preroll clip sau có thể cần 3, gây giật. Ngoài AC; P14 đo lại AC-015.
- Shader `round(Y)` từ RGB 8-bit có thể lệch ≤ 2 mức Y'. Dung sai golden ±5 phủ được. Khi phát bằng proxy, màu có thể lệch nhẹ nếu proxy không gắn BT.709 (golden chỉ đo khung chụp).
- Audio hai clip cộng nhau trong vùng crossfade (D8).

## Câu hỏi treo
- **Q1 (owner + security)** Build LGPL không có `eq` (đã đo). Không filter nào trong build chỉnh được contrast mà chỉ dùng tham số số. Plan dùng `lutyuv=y=(val-128)*C±K` + `hue=s=S`, đo khớp công thức: Y lệch 0, U/V ≤ 1. Cách này cần thêm kind `'lutyuv-linear'` vào validator S-01 (sửa dòng 7 `filter-option-schema.ts`, +2 dòng `validate-filter-script.ts`). Chấp nhận?
  Khuyến nghị: chấp nhận. Regex đóng, không nháy, giá trị chỉ sinh từ số đã kiểm khoảng; `security-auditor` duyệt.
  Hệ quả nếu chọn sai: nếu từ chối, còn hai đường. (a) Build lại FFmpeg với `colorlevels` (RGB): sửa P02, chạy lại license gate, thêm chuyển YUV↔RGB trong graph và rủi ro ma trận màu, ~2-3 ngày. (b) Bỏ contrast, FR-023 chỉ đạt một phần.
  Độ tin cậy: cao.
- **Q2 (owner)** D3: chỉnh màu áp lên cả viền đen letterbox của clip (export đã làm thế vì màu đứng sau `pad`; khung chụp cũng vậy). Plan sửa 1 dòng shader để lúc phát cũng giống. Chấp nhận?
  Khuyến nghị: chấp nhận. Preview và export nhất quán, việc ít nhất.
  Hệ quả nếu chọn sai: nếu viền phải giữ đen, phải đưa màu lên trước `pad` trong `clipSourceChain` (dùng chung với khung tạm dừng 09a), xử lý nguồn 10-bit trước `format`, và chạy lại golden baseline, ~1-2 ngày.
  Độ tin cậy: trung bình.
- **Q3 (owner)** D8: trong 1 s crossfade, tiếng hai clip cùng phát đủ mức, không tự fade audio. MVP chấp nhận?
  Khuyến nghị: chấp nhận cho MVP; crossfade audio làm sau bằng `afade` của P11.
  Hệ quả nếu chọn sai: nếu bắt buộc, phải tự thêm `afade` cho vùng chồng, chạm `audio-gain-stage.ts`/`audio-chain.ts` của P11 (thứ tự merge), ~1 ngày. Trước đó có thể vỡ tiếng khi cả hai clip lớn.
  Độ tin cậy: trung bình.
- **Q4 (owner)** Giới hạn sửa: trim mép clip đang crossfade bị store từ chối (`CLIP_OVERLAP`). Dời hai clip rời nhau thì crossfade thôi hiệu lực nhưng vẫn nằm trong dữ liệu (D5). Chấp nhận?
  Khuyến nghị: chấp nhận. Không sửa lệnh move/trim của P05, export và preview luôn nhất quán.
  Hệ quả nếu chọn sai: nếu muốn trim/move tự giữ crossfade, phải sửa `moveItemCommand`/`trimItemCommand` (P05) để cập nhật transition, ~2 ngày, kèm rủi ro hồi quy test timeline.
  Độ tin cậy: trung bình.
- **Q5 (PM)** P12 sửa 4 file đã xong ngoài Owns trong `plan.md` (`validate-filter-script.ts`, `video-clip-chain.ts`, `gl-shaders.ts:36`, `deleteItemsCommand`), và chung `filter-option-schema.ts` với P11. Duyệt danh sách này và thứ tự merge?
  Khuyến nghị: duyệt. Phase nào merge sau với P11 thì rebase; mỗi bên chỉ đụng hunk của mình.
  Hệ quả nếu chọn sai: nếu không cho sửa `video-clip-chain.ts`, AC-027 không đạt (mất đầu clip B). Nếu không cho sửa `deleteItemsCommand`, xoá clip có transition bị từ chối. Nếu giải xung đột schema bằng cách bỏ dòng, export bị `filter-not-allowed`, test của chính phase sẽ bắt.
  Độ tin cậy: cao.

## Owner duyệt (2026-12-06)
- Q1-Q4 duyệt theo khuyến nghị: kind `lutyuv-linear` trong validator S-01 (security-auditor duyệt trước merge); màu áp cả viền letterbox; audio vùng crossfade giữ nguyên mức (crossfade audio để sau); trim mép clip đang crossfade bị từ chối `CLIP_OVERLAP`.
- Q5 (PM) duyệt: sửa 4 file đã xong ngoài Owns (`validate-filter-script.ts`, `video-clip-chain.ts`, `gl-shaders.ts`, `timeline-commands.ts:118`); `filter-option-schema.ts` chung P11, phase merge sau thì rebase.
