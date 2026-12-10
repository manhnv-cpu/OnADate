# Phase 14e — Thuộc tính: số thập phân kiểu `vi`, tách nhóm fade hình/tiếng, Hiệu ứng đứng đầu với clip video

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (D4; UI-07, UI-08) · `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` §2 M6, M7 · §4 "Ô số" · câu hỏi Q4
- Code: `src/renderer/features/text/fields.tsx:116-141` (`NumberField`, `type=number`, `String(value)`), `src/renderer/features/effects/inspector-section.tsx:7` (`order: 40`), `src/renderer/features/audio/inspector-section.tsx:6` (`order: 10`), `src/renderer/features/effects/EffectsInspector.tsx:47,57` (nhóm chỉ có `aria-label`), `src/renderer/i18n/i18n.ts:6,55` (`Locale`, `getLocale`)
- Tiền đề: [14a](phase-14a-design-tokens-dark-theme-system-font-controls.md) (kiểu ô nhập, `text.css` đã đổi token)

## Overview
- Priority P1 · Status done (đối chiếu 2026-12-09; `reports/fullstack-developer-261209-t079-phase-14e.md`) · Effort M (1 ngày).
- Ô số hiện "0,1" khi ngôn ngữ là `vi` và nhận cả "0,1" lẫn "0.1" (D4); hôm nay gõ "0,5" vào `type=number` bị bỏ qua không báo (`fields.tsx:118-121`). Với clip video, mục Hiệu ứng (fade hình trong nhóm "Chuyển cảnh") đứng trước mục "Âm thanh" (fade tiếng); tiêu đề nhóm hiện ra, không chỉ là `aria-label`. Nhãn locale giữ nguyên (D4).

## Requirements
- Functional: `NumberField` = `<input type="text" inputMode="decimal">`, hiển thị `formatNumber(value, getLocale())`, commit `parseNumber(text)` rồi kẹp `[min, max]` như cũ; nhập sai (chữ, hai dấu) ⇒ trả lại giá trị project khi rời ô (hành vi cũ `fields.tsx:134-137`); `effects` `order: 5` (trước `audio` 10; text 20, subtitles 30 không áp cho clip video); `EffectsInspector` hiện `<h4>` "Chỉnh màu" và "Chuyển cảnh", nhóm dùng `aria-labelledby` trỏ tới tiêu đề đó.
- Non-functional: căn phải, `tabular-nums` (§4); đổi ngôn ngữ (14h Settings) thì ô số đổi dấu ngay (component gọi `useT()` để nhận thay đổi locale).

## Interfaces
- Consumes: `Locale`, `getLocale`, `useT` (`src/renderer/i18n/i18n.ts`).
- Produces (`src/renderer/i18n/number-format.ts`):
```ts
export function formatNumber(value: number, locale: Locale): string; // vi "1,5" · en "1.5" · làm tròn 6 chữ số, bỏ 0 thừa, không tách nghìn
export function parseNumber(text: string): number | null;            // "0,5" | "0.5" | " -1 " → số; "" | "abc" | "1.2,3" → null
```

## Related Code Files
- Create: `src/renderer/i18n/number-format.ts`, `tests/unit/renderer/number-format.test.ts`.
- Modify: `src/renderer/features/text/fields.tsx:116-141`, `src/renderer/features/text/text.css` (khối `.tx-field-number`: căn phải, `tabular-nums`, rộng 72), `src/renderer/features/effects/inspector-section.tsx:4-7`, `src/renderer/features/effects/EffectsInspector.tsx:45-63`, `src/renderer/features/audio/AudioInspector.tsx:30-31` (tiêu đề mục giữ `audio.inspector.title` = "Âm thanh"; không đổi trường), `tests/e2e/effects/effects-inspector.spec.ts:53` (`'1.5'` → `'1,5'`) + 2 test mới.

## Implementation Steps
1. Test `tests/unit/renderer/number-format.test.ts`:
   - `test_formatNumber_vi_uses_decimal_comma` (1.5 → "1,5", -0.25 → "-0,25", 0 → "0", 2 → "2")
   - `test_formatNumber_en_uses_decimal_point` (1.5 → "1.5")
   - `test_formatNumber_float_noise_is_rounded` (0.1 + 0.2, vi → "0,3")
   - `test_parseNumber_accepts_comma_and_point_as_decimal` ("0,5" và "0.5" → 0.5; " -1 " → -1)
   - `test_parseNumber_rejects_empty_text_and_mixed_separators` ("", "abc", "1.2,3", "1,2,3" → null)
   Chạy `npm run test:unit -- tests/unit/renderer/number-format.test.ts`. Expected: FAIL (chưa có module).
2. Viết `number-format.ts`. Chạy lại. Expected: PASS.
3. Test e2e trong `tests/e2e/effects/effects-inspector.spec.ts` (khung `makeScene()`/`openProject` sẵn có ở file, dòng 8-16):
   - `test_effects_inspector_vi_shows_decimal_comma_and_accepts_comma_input`: gõ "0,5" vào `effects-brightness`, blur ⇒ `colorParamsOf(...).brightness === 0.5` và ô hiện "0,5"; gõ "0.25" ⇒ 0.25, ô hiện "0,25".
   - `test_inspector_video_clip_effects_before_audio_and_fade_groups_are_visible`: chọn clip A ⇒ `effects-inspector` đứng trước `audio-inspector` trong DOM (`compareDocumentPosition`); `getByRole('heading', { name: 'Chuyển cảnh' })` hiển thị; `getByRole('group', { name: 'Chuyển cảnh' })` chứa `effects-fade-in`, `effects-fade-out`, `effects-crossfade`; `audio-fade-in` nằm trong `audio-inspector` có tiêu đề "Âm thanh".
   Sửa `:53` thành `'1,5'`. Chạy `npm run e2e:locked -- tests/e2e/effects/effects-inspector.spec.ts`. Expected: FAIL (ô `type=number` hiện "1.5"; Âm thanh đứng trước).
4. `fields.tsx` `NumberField`: `type="text"`, `inputMode="decimal"`, draft = `formatNumber(value, getLocale())`, commit qua `parseNumber` + kẹp; gọi `useT()` để render lại khi đổi locale. Giữ `data-testid`, Enter commit, blur commit + reset.
5. `effects/inspector-section.tsx` `order: 5` + sửa chú thích dòng 4; `EffectsInspector.tsx`: thêm `<h4 id>` cho 2 nhóm, `aria-labelledby` thay `aria-label`. Chạy lại bước 3. Expected: PASS.
6. Hồi quy mọi ô số (text, phụ đề, âm thanh): `npm run e2e:locked -- tests/e2e/effects tests/e2e/audio tests/e2e/text tests/e2e/subtitles`. Expected: PASS (giá trị nguyên "-6", "1", "0" không đổi cách hiện; `fill('0.2')` vẫn nhận).
7. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0.

## Todo List
- [x] `number-format` + unit · [x] `NumberField` text/decimal · [x] Hiệu ứng `order: 5` · [x] tiêu đề nhóm hiện · [x] e2e mới + sửa `:53` · [x] hồi quy ô số

## Success Criteria
- UI-07, UI-08 PASS; `rg -n 'type="number"' src/renderer/features/text/fields.tsx` không in gì.

## Risk Assessment
- Bỏ `type=number` mất phím ↑/↓ tăng giảm theo `step`: không test nào dùng (`rg -n "ArrowUp|ArrowDown" tests/e2e` chỉ cần kiểm lúc làm); nếu cần, thêm xử lý ↑/↓ theo `step` trong `NumberField` ở cùng bước 4, kèm 1 test e2e.
- `order: 5` đặt Hiệu ứng trước cả mục của clip âm thanh? Không: `effects.appliesTo` chỉ đúng với clip trên track video (`inspector-section.tsx:8`).
- Người dùng `en` gõ "1,5" được hiểu là 1.5 (không phải 15): chấp nhận theo D4 (nhận cả hai dấu, không có dấu tách nghìn).

## Rollback
- Revert MR 14e. Project chỉ lưu số (`ProjectV1`), không lưu chuỗi hiển thị ⇒ không có dữ liệu cần đổi lại.
