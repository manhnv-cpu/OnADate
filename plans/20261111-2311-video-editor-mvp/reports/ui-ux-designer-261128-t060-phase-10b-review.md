## Summary
- Mode: review · Target: T-060 phase 10b text + subtitle UI (`src/renderer/features/text/**`, `src/renderer/features/subtitles/**`) · Stack: Electron + React (renderer)
- Direction: n/a (review) · Guidelines: no design-guidelines doc exists in `docs/` (`DEVELOPMENT_GUIDELINES.md` has no UI section); compared against existing features (timeline, media-bin, export, app shell)
- Files: none changed (review mode); only this report written
- Tokens: per existing app.css (bg `#17181c`, text `#e6e6ea`, focus `#6ea8fe`, border `#2c2e35`)
- Validation: 360/768/1280 not applicable (desktop Electron app); screenshots not taken (see "Validation"); contrast computed: all text pairs pass (lowest `.muted #8b8e9a` on `#17181c` = 5.43); scan not run (no URL, Electron); fonts vi-subset: bundled TTF, cmap test reported by developer, not re-run by me; reduced-motion: no motion in this UI
- Data used: FRD FR-014..018, ACCEPTANCE_CRITERIA AC-017..021, phase-10b step 7, developer report 261127
- Not done: visual check (no screenshot path allowed without adding a spec file), screen-reader run
- Review findings: 3 High, 7 Medium, 9 Low

## Scope read
text: `TextInspector.tsx`, `TextStyleFields.tsx`, `fields.tsx`, `text.css`, `text-actions.ts`, `toolbar-actions.ts`, `inspector-section.tsx`, `raster-refusal.ts`, `locales/*.json`.
subtitles: `SubtitleInspector.tsx`, `CueListEditor.tsx`, `CueRow.tsx`, `SubtitleNoticeView.tsx`, `subtitle-messages.ts`, `subtitle-flow.ts`, `subtitle-actions.ts`, `subtitle-ui-store.ts`, `toolbar-actions.ts`, `timecode.ts`, `locales/*.json`.
Context: `InspectorPanel.tsx`, `app/Toolbar.tsx`, `app/app.css`, `i18n/i18n.ts`, `timeline/timeline-keymap.ts`, `timeline/use-timeline-keys.ts`, `shared/srt/srt.ts`, `main/subtitle/subtitle-service.ts`, other features' `vi.json`.

## What passes (checked)
- vi/en parity: text 29/29 keys, subtitles 36/36, placeholders identical per key (script run). `tests/unit/renderer/i18n.test.ts:47` asserts identical key sets.
- Every control has a label: wrapping `<label>` (`fields.tsx:50,61,86,108,123`), colour input `htmlFor` (`fields.tsx:143`), opacity range `aria-label` (`fields.tsx:145`).
- Global shortcuts (Delete, S, Cmd+Z) are ignored while focus is in an input/textarea/select (`timeline-keymap.ts:15-23`), so typing in a cue does not delete the cue.
- Errors use `role="alert"`, results `role="status"` (`SubtitleNoticeView.tsx:11`), same as export/media-bin.
- Empty state for the cue list (`CueListEditor.tsx:25`); unknown font shown instead of a blank select (`TextStyleFields.tsx:16`); 100-row paging with the selected cue always rendered (`CueListEditor.tsx:17`).
- Heading order h2 (panel) > h3 (section) > h4 (sub-groups).
- Contrast (computed): field label `#a9acb8`/`#17181c` 7.84 · muted `#8b8e9a`/`#17181c` 5.43 · error `#ff8a80`/`#17181c` 7.77 · warning `#ffd98a`/`#2a251a` 11.28 · info `#a9d6a9`/`#17181c` 10.88 · selected cue border `#6c8cff` vs normal border `#2c2e35` 4.41 (non-text, ≥ 3).
- Plug-in pattern (glob `inspector-section.tsx`, `toolbar-actions.ts`, `locales`) and refusal notices in the timeline notice area match existing features.

## Findings

### High
**H1. Stale and cross-track subtitle notice.** `subtitle-actions.ts:22-26` sets an error notice on a refused edit but never clears it on a later successful edit; `subtitle-ui-store.ts:11` holds one global notice, not per track or project. Effects: after the user fixes a refused time, "Giờ kết thúc phải sau giờ bắt đầu." stays on screen; selecting another subtitle track (or opening another project) shows the previous track's import result ("Đã nhập 98 …").
Fix: add `trackId` to `SubtitleNotice`; render only when `notice.trackId === track.id` (`SubtitleNoticeView` receives `trackId`); in `editSubtitles`, on `result.ok` clear a notice whose `kind === 'error'` and whose source is an edit (add `source: 'edit' | 'io'`); clear on project change (subscribe in `subtitle-actions.ts`).

**H2. Cue rows are indistinguishable for assistive tech.** `CueRow.tsx:25-31`: every row repeats "Bắt đầu", "Kết thúc", "Nội dung" and a button "Xoá dòng"; 100 rows = 100 identical "Xoá dòng" buttons. A screen-reader user cannot tell which cue a field or a delete belongs to (WCAG 1.3.1, 2.4.6). The `<li>` has no name and the selected row has no programmatic state.
Fix: give the row a name and state: `<li aria-labelledby={headId} aria-current={selected || undefined}>` with a visually-hidden `<span id={headId}>{t('subtitles.cue.label', { n: index + 1, start: formatTimecode(cue.startUs) })}</span>` ("Câu {n}, bắt đầu {start}"); delete button `aria-label={t('subtitles.cue.deleteN', { n })}` ("Xoá câu {n}"). Pass `index` from `CueListEditor.tsx:27-29`.

**H3. Invalid timecode has no visible state, no format hint, no message; time conflicts are reported far from the row.** `fields.tsx:58-77` sets `aria-invalid` but `text.css` has no `[aria-invalid]` rule, nothing tells the expected format, and on blur the text silently snaps back (`reset()`, line 72). A start moved past the end is refused and shown only at the top of the inspector (`SubtitleInspector.tsx:24`), which is off-screen when the row is cue 80 of a scrolled list.
Fix: (a) placeholder + `aria-describedby` hint "hh:mm:ss,mmm" (`subtitles.cue.timeHint`: "Dạng giờ:phút:giây,mili giây, ví dụ 00:01:05,250"); (b) `.tx-field input[aria-invalid='true'] { border-color: #ff8a80; }` plus a short inline text under the field while invalid (not colour alone); (c) for a refused time edit, render the message inside the row (`role="alert"`, `id` referenced by the field's `aria-describedby`) instead of only the panel notice. See also Q4.

### Medium
**M1. Toolbar labels are English in the Vietnamese UI.** `subtitles/locales/vi.json:2-3` "Import SRT" / "Export SRT", while the app says "Nhập media", "Xuất video" (`media-bin/locales/vi.json:2`, `export/locales/vi.json:2`) and this feature's own messages say "Đã nhập…", "Đã xuất…". Fix: "Nhập SRT" / "Xuất SRT"; update `tests/e2e/subtitles/subtitle-helpers.ts:96,100` (button names).

**M2. "dòng" means three things.** In "Đã nhập 98 dòng phụ đề, bỏ qua 2 dòng lỗi: Dòng 17: …" the word is a cue, a bad block, and a file line number. A cue spans 3-4 file lines, so "bỏ qua 2 dòng" reads as two text lines. Fix: cue = "câu phụ đề", keep "dòng" only for file line numbers (AC-018). Strings in the copy table below (`subtitles/locales/vi.json:6-8,14-16,21,29-32,37`).

**M3. Skipped count is wrong for damaged files.** `subtitle-messages.ts:32-36` passes `skipped = warnings.length`, capped at `MAX_SRT_WARNINGS = 200` (`shared/srt/srt.ts:18,72`), so a file with 5 000 bad blocks says "bỏ qua 200"; a file with exactly 200 bad blocks is told the list was cut. Fix now (renderer only): when truncated use a separate key "…, bỏ qua ít nhất {max} câu lỗi. Dưới đây là {max} câu đầu tiên:" and drop `subtitles.import.truncated`. Exact total needs a contract field (Q2).

**M4. Number format and awkward limit messages.** `i18n.ts:32` interpolates `String(n)`, so `{max}` renders "20000" (`subtitles.export.tooMany`) and `{count}` "1500", while `subtitles.error.srt-too-many-cues` hard-codes "20 000" (space). Vietnamese uses "20.000". "…nên không đọc." / "…nên không nhập." (`vi.json:20-21`) lack a subject and a next step. Fix: format numbers in `interpolate` with `new Intl.NumberFormat(locale).format(n)` for `number` params (Q5), pass the limit as a param, rewrite per the copy table.

**M5. Encoding message is technical and misses the Vietnamese cause.** `vi.json:19` mentions "UTF-16 có BOM"; the likely real case is an old VNI / TCVN3 / Windows-1258 file. Fix: "Không đọc được bảng mã của file. File có thể dùng bảng mã cũ (VNI, TCVN3, Windows-1258). Mở file bằng trình soạn thảo, lưu lại với bảng mã UTF-8 rồi nhập lại." (en analog in table).

**M6. No loading state for import/export.** `subtitle-flow.ts:53-93`: reading up to 10 MB, parsing and applying up to 20 000 cues shows nothing, and the toolbar buttons stay enabled (`subtitles/toolbar-actions.ts:6-7`), so a second click opens a second dialog. Media-bin has the pattern ("Đang nhập…", `media-bin/locales/vi.json:3`, `MediaBin.tsx:63`). Fix: `busy: 'import' | 'export' | null` in `subtitleUi`; `isEnabled` false while busy (needs Toolbar to re-render on that store, or move busy to a store it already reads); `role="status"` "Đang nhập phụ đề…" / "Đang xuất file SRT…".

**M7. Focus is lost after delete and not moved after add.** `CueRow.tsx:30`: the focused delete button unmounts and focus falls to `<body>`; the keyboard user restarts from the top. `CueListEditor.tsx:22` + `subtitle-flow.ts:101-102`: the new cue is selected but focus stays on "+ Thêm dòng". Fix: after delete, focus the next row's start field (else the previous row, else the list heading with `tabIndex={-1}`); after add, focus the new cue's text field.

**M8. Readable `raster-*` messages are not shown yet.** `text/raster-refusal.ts` is not called by `export/export-model.ts` (outside OWNED, documented by the developer). Until wired, a refused text picture shows "Không thể xuất project này với các lựa chọn đã chọn." Copy also needs: `text.raster.refused.changed` "giữa lúc" → "trong lúc"; `tooLarge` "ghi vào video" → "in lên video".

**M9. SRT_PARSE_ERROR gives no next step and no line numbers.** `vi.json:18` "File không có dòng phụ đề hợp lệ nào." Main returns no warnings with this code (`subtitle-service.ts:63`), so FR "liệt kê số dòng cue bị bỏ" is not met for the all-bad file. Fix copy now: "Không tìm thấy câu phụ đề hợp lệ nào. Kiểm tra file đúng định dạng SRT: số thứ tự, dòng 00:00:01,000 --> 00:00:03,000, rồi nội dung." Line numbers need `details.warnings` (contract; Q2).

**M10. Cross-field time edit cannot shift a cue forward.** Typing a new start later than the current end is refused (ZERO_LENGTH); the user must edit end first. AC-019 is "dời thời gian 1 cue". See Q4.

### Low
- **L1.** `text/locales/vi.json:13,16` "Độ đậm của màu chữ/nền" collides with "Chữ đậm" (bold, line 21). Use "Độ mờ đục màu chữ (%)" / "Độ mờ đục màu nền (%)". The slider (`fields.tsx:145`) shows no value: add `aria-valuetext={`${alpha}%`}` and a visible "80%".
- **L2.** `SubtitleNoticeView.tsx:9-11` mounts the live region together with its text (and often together with the whole section after `select`), so `role="status"` may not be announced. Keep an always-mounted `<div role="status" aria-live="polite">` in `SubtitleInspector` and render the text inside it.
- **L3.** `CueListEditor.tsx:33` builds "Hiện thêm (1900)" outside i18n and suggests 1 900 will appear; one page is 100. Key `subtitles.cues.more`: "Hiện thêm {page} câu (còn {rest})".
- **L4.** `subtitles/locales/vi.json:9-10` "giờ sai định dạng" reads as "wrong hour". Use "mốc thời gian sai định dạng", "thời điểm kết thúc không sau thời điểm bắt đầu".
- **L5.** `subtitles.error.IO_PERMISSION_DENIED` "đọc hoặc ghi" covers both directions plus `extension-mismatch` and the symlink refusal. The flow knows the direction: keys `…import.denied` "Không đọc được file này (không có quyền, hoặc không phải file .srt thường)." / `…export.denied` "Không ghi được vào vị trí này. Chọn thư mục khác."
- **L6.** `CueListEditor.tsx:26` inline `style` on `<ul>` and class `.tx-cues` reused on both `div` and `ul`. Move to `.tx-cue-list { list-style: none; padding: 0; margin: 0; }`.
- **L7.** "file" (export, subtitles) vs "tệp" (`media-bin/locales/vi.json:4`). Pick one app-wide; record it when a design-guidelines doc exists.
- **L8.** Toolbar now holds about 17 buttons in a non-wrapping flex row (`app.css:5`), and "Xuất SRT" (order 62) sits far from "Xuất video" (order 6). Not measured (no screenshot). See Q6.
- **L9.** `TextInspector.tsx:19`, `SubtitleInspector.tsx:20`: `aria-label` duplicates the visible h3; use `aria-labelledby` on the heading id so a rename stays in sync.

## Proposed copy (vi / en)
| key | vi | en |
|---|---|---|
| subtitles.import | Nhập SRT | Import SRT |
| subtitles.export | Xuất SRT | Export SRT |
| subtitles.import.done | Đã nhập {count} câu phụ đề. | Imported {count} subtitles. |
| subtitles.import.doneWithSkipped | Đã nhập {count} câu phụ đề, bỏ qua {skipped} câu lỗi: | Imported {count} subtitles, skipped {skipped} with errors: |
| subtitles.import.doneWithSkippedTruncated (new) | Đã nhập {count} câu phụ đề, bỏ qua ít nhất {max} câu lỗi. {max} câu lỗi đầu tiên: | Imported {count} subtitles, skipped at least {max} with errors. The first {max}: |
| subtitles.warning.line | Dòng {line}: {reason} (keep: file line) | Line {line}: {reason} |
| subtitles.error.srt-too-large | Không nhập được: file lớn hơn {max} MB. Hãy tách file nhỏ hơn rồi nhập lại. | Not imported: the file is larger than {max} MB. Split it and import again. |
| subtitles.error.srt-too-many-cues | Không nhập được: file có hơn {max} câu phụ đề. Hãy tách thành nhiều file. | Not imported: the file has more than {max} subtitles. Split it into several files. |
| subtitles.error.SRT_ENCODING_UNSUPPORTED | see M5 | Could not read the file's encoding. It may use an old encoding (for example Windows-1258). Save it as UTF-8 and import it again. |
| subtitles.error.SRT_PARSE_ERROR | see M9 | No valid subtitle found. Check the file is SRT: a number, a line 00:00:01,000 --> 00:00:03,000, then the text. |
| subtitles.export.tooMany | Mỗi lần xuất được tối đa {max} câu phụ đề; track này có {count} câu. | One export holds at most {max} subtitles; this track has {count}. |
| subtitles.cues.title | Danh sách phụ đề ({count} câu) | Subtitles ({count}) |
| subtitles.cue.add / delete | + Thêm câu / Xoá câu | + Add subtitle / Delete subtitle |
| subtitles.error.rejected.ZERO_LENGTH | Giờ kết thúc phải sau giờ bắt đầu. Muốn dời câu ra sau, sửa giờ kết thúc trước. (or drop the hint if Q4 is adopted) | The end must be after the start. To move a subtitle later, change its end first. |
`{max}`/`{count}` rendered with `Intl.NumberFormat` ⇒ "20.000" (vi), "20,000" (en).

## Validation
- Screenshots: not taken. The only allowed launcher is `npm run e2e:locked -- <spec>`; no existing spec saves screenshots (Electron `_electron`, no `page` fixture auto-screenshot in `playwright.config.ts`), and writing a spec under `tests/e2e` (the project's `testDir`) is an edit this review is not allowed to make. Layout, focus ring of inputs (Chromium default, no custom rule), toolbar wrap and clipped Vietnamese text are therefore not validated visually.
- impeccable scan: not run (needs a URL; the UI runs only inside Electron).
- Contrast: computed with the snippet, values above.
- Key parity: Python script over both locale pairs, 0 missing keys, 0 placeholder mismatches.

## Unresolved questions
1. Term for a cue in Vietnamese: "câu phụ đề" (proposed) or keep "dòng phụ đề"?
   Khuyến nghị: "câu phụ đề" for cues, "dòng" only for file line numbers.
   Hệ quả nếu chọn sai: keep "dòng" ⇒ the AC-018 warning ("bỏ qua 2 dòng lỗi: Dòng 17") stays ambiguous; changing later touches ~10 strings and e2e names.
   Độ tin cậy: trung bình (some VN subtitle tools say "dòng").
2. Report the true skipped total and the lines of an all-bad file (needs `skippedTotal` in `parseSrt` result + IPC res, and `details` for SRT_PARSE_ERROR)?
   Khuyến nghị: ship the "ít nhất {max}" wording now (renderer only); schedule the contract field with the next IPC version bump.
   Hệ quả nếu chọn sai: without either, a damaged file reports "bỏ qua 200" when thousands were dropped; bumping the contract now costs a 10a-style contract round.
   Độ tin cậy: cao.
3. Who wires `rasterRefusalKey` into `export-model.ts` (M8)?
   Khuyến nghị: the next ticket owning `src/renderer/features/export/**`, with the copy fixes of M8.
   Hệ quả nếu chọn sai: refused text pictures keep the generic export error (rare path).
   Độ tin cậy: cao.
4. Editing a cue's start past its end: refuse (now), or move the end to keep the duration in one command?
   Khuyến nghị: keep the duration (start edit shifts the cue; end edit trims), one undo step; the refusal then only happens for an end edit.
   Hệ quả nếu chọn sai: keep refusing ⇒ every "shift later" needs two edits in a specific order, the most common SRT fix (UC-005) feels broken.
   Độ tin cậy: trung bình (changes `updateCueCommand` semantics and its unit test).
5. Format numbers in `interpolate` for all features, or per call?
   Khuyến nghị: in `interpolate` for `typeof value === 'number'`, locale-aware; check existing params that must stay raw (years, ids) before switching.
   Hệ quả nếu chọn sai: per call ⇒ the next feature forgets; global without the check ⇒ a raw number such as a line number "Dòng 1.234" (acceptable) or a year "2.026" (wrong) appears.
   Độ tin cậy: trung bình.
6. Toolbar crowding (L8): group text/subtitle actions (menu or a second row) now or in a later layout pass?
   Khuyến nghị: measure first: screenshot the toolbar at the window's minimum width via a spec owned by the next UI ticket.
   Hệ quả nếu chọn sai: buttons overflow off-screen at narrow widths, or a redesign spends effort on a non-issue.
   Độ tin cậy: thấp (not measured).
