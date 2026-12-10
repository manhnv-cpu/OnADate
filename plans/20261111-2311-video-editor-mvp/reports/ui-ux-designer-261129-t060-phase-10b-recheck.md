## Summary
- Mode: review (re-check after fix rounds 1-3) · Target: T-060 phase 10b, the text and subtitle UI plus the toolbar busy state · Stack: Electron 45 + React renderer
- Direction: n/a · Guidelines: none in `docs/`. Checked against owner decisions D4-D7, Q2, R8-R10 and my review of 261128
- Files: only this report written. No repo edits, no git, no Electron run
- Tokens: per existing `app.css` and `text.css`. The only new colour use is `#ff8a80` as the outline of an invalid field
- Validation: screenshots not taken (tester holds the lock; adding a spec is not allowed). The evidence is source plus e2e assertions. Contrast was computed this session: `.tx-busy`/`.tx-field-value` `#a9acb8` on `#17181c` 7.84; inline error `#ff8a80` on `#17181c` 7.77; body `#e6e6ea` 14.25. impeccable scan not run (Electron has no URL). Vietnamese font subset: not re-checked (no font change). Reduced motion: no motion in this UI
- Data used: previous review 261128, dev report fix rounds 1-3, the 3 new e2e specs, `subtitle-copy.test.ts`
- Not done: visual check at 1100 / 1280 px, any keyboard or screen-reader run, and the en locale toolbar width
- Review findings: original 3H/10M/9L → **0 High, 0 Medium, 3 Low still open** (L2 partly fixed, L7 not fixed, L8 partly fixed). **New: 1 Medium (not verified in the app), 4 Low**

## 1. High and Medium findings from 261128
| ID | Status | Evidence |
|---|---|---|
| H1 stale/cross-track notice | fixed | `SubtitleNoticeView.tsx:12` (scope check), `subtitle-actions.ts:23-26` (cleared on project/track change), `subtitle-notice-scope.ts:26-28` (a successful edit clears an edit refusal). e2e `cue-list-editing.spec.ts:95-113` |
| H2 rows indistinguishable | fixed | `CueRow.tsx:60-66` (`aria-labelledby` points at "Câu {n}, bắt đầu {start}: {text}"; `aria-current`), `:73` (named delete). e2e `:30-39` asserts unique row and button names and exactly one current row |
| H3 invalid timecode | fixed | `fields.tsx:77-112`: the typed text stays, there is an inline `role=alert` message with the format and an example, and Escape reverts. `CueRow.tsx:41-53`: a refused time is shown under its own field. `text.css:22-23` gives the visible invalid state. e2e `:41-54` and `:56-72`. A side effect is N2 below |
| M1 English toolbar labels | fixed | `subtitles/locales/vi.json:2-3` "Nhập SRT" / "Xuất SRT" |
| M2 "dòng" ×3 | fixed (D4) | Cues are now "câu phụ đề". "dòng" is left only in `vi.json:15` (file line) and `:20` (a line of the SRT format). "Dòng thời gian" (`:31`) is the app-wide word for timeline (`app/locales/vi.json:7`) and is exempted on purpose (`subtitle-copy.test.ts:13`) |
| M3 skipped count | fixed per D6 | `vi.json:10,22` say "ít nhất {max}" for a full list (`subtitle-messages.ts:57,71`). The exact total is in the backlog (owner Q3 A) |
| M4 number format, awkward limits | fixed (D7) | `i18n.ts:32-40`: count params use `Intl.NumberFormat`; `{n}` and `{line}` stay raw. The limit copy names a subject and a next step (`vi.json:18,24-25`). Fixed literals: "20.000" in vi, "20,000" in en |
| M5 encoding message | fixed | `vi.json:23` names VNI, TCVN3 and Windows-1258, and says to save as UTF-8 |
| M6 no busy state | fixed | Flow guard `subtitle-flow.ts:55,63-70`. Always-mounted status `SubtitleInspector.tsx:30-32`. Toolbar `Toolbar.tsx:15-23`. e2e `toolbar-busy.spec.ts:42-64` (both SRT buttons disabled while the dialog is held; "Xuất video" and "Thêm chữ" untouched). Side effects are N1 and N3 |
| M7 focus after delete/add | fixed (R10) | `CueListEditor.tsx:38-53` (neighbour selected first, then focused; else the heading `tabIndex=-1`; add focuses the new text). e2e `:74-93` uses mouse clicks, but the focus target code is the same for a keyboard press |
| M8 raster messages | fixed | `export-model.ts:71-75`. Copy `text/locales/vi.json:28-30` ("in lên video"; "mismatch" reworded) |
| M9 parse error | fixed | `vi.json:20` gives the SRT shape; `:21-22` and `subtitle-messages.ts:54-58` list the skipped lines (D8) |
| M10 shift a cue | fixed (D5) | `subtitle-commands.ts:63-64`: a start at or past the end shifts the cue and keeps its duration; a start inside the cue trims it (R7). e2e `:66-71` (1-2 s → 5-6 s) |

## 2. Lows from 261128
| ID | Status | Evidence / what is left |
|---|---|---|
| L1 opacity wording | fixed | `text/locales/vi.json:13,16`; `fields.tsx:181-182` (`aria-valuetext`, visible "80%") |
| L2 live region | **partly fixed** | The busy region is always mounted (`SubtitleInspector.tsx:30`). The result notice still mounts together with its text (`SubtitleNoticeView.tsx:12-14`), so an info or warning result ("Đã nhập 98 câu phụ đề.") may not be announced. Errors use `role=alert` and are usually announced. Fix: render the info/warning text inside the always-mounted `role=status`, or wrap `SubtitleNoticeView` in a persistent `aria-live="polite"` div |
| L3 "Hiện thêm" | fixed | `CueListEditor.tsx:69-72`, `vi.json:36` |
| L4 "giờ" wording | fixed | `vi.json:11-12,30` |
| L5 permission direction | fixed | `vi.json:26-27`, `subtitle-messages.ts:53` |
| L6 inline style | fixed | `CueListEditor.tsx:64`, `text.css:21` |
| L7 file vs tệp | **not fixed** (skipped) | Measured by rg: "tệp" appears in project, preview, media-bin and relink (15 strings); "file" in export (8 lines), subtitles (9) and relink (2), so relink mixes both. A second split: "project" in `text/locales/vi.json:28` and the export copy, versus "dự án" in project and timeline. Needs one owner decision plus a glossary |
| L8 toolbar crowding | **partly fixed** | `toolbar-layout.spec.ts:16-27` proves there is no overflow at 1280 px in vi only. The window minimum is 1100 px (`create-main-window.ts:20`) and en was not measured. The toolbar is a non-wrapping flex row (`app.css:5`), so buttons shrink to their min-content width: a label can break onto 2 lines and `scrollWidth` would still pass. Not seen by eye |
| L9 duplicate aria-label | fixed | `TextInspector.tsx:21-22`, `SubtitleInspector.tsx:25-26` |

## 3. New issues introduced by the fixes
**N1 (Medium, not verified in the app). Disabling the focused toolbar button can drop keyboard focus.** `Toolbar.tsx:19` sets `disabled` on the button the user just pressed. Under the HTML focus fixup rule, a focused element that becomes disabled loses focus to the body. When the native sheet closes (`dialog-ipc.ts:25` uses the window as parent), focus then cannot return to "Nhập SRT". A keyboard user would restart from the top after every SRT import or export, and after "Xuất" in the export dialog. Not checked on Electron 45/Chromium; no e2e asserts focus. Fix: keep the button focusable. Use `aria-disabled="true"` plus the existing dimmed style (`button[aria-disabled='true'] { opacity: .45 }`), make `onClick` a no-op while busy (the flow already drops the click), and drop `aria-busy`, which buttons barely support. Keep `disabled` for `!isEnabled`. Test: focus "Nhập SRT", `press('Enter')`, `release('open')`, then `expect(button).toBeFocused()`. Run that test first: if focus survives, downgrade N1 to Low.

**N2 (Low). The invalid state shows while the user is still typing, against R9.** `fields.tsx:97` sets `aria-invalid={invalid}` on every keystroke. Only the message waits for blur (`:82`). So the red outline appears at "00:0", and a screen reader can announce "invalid" mid-typing. Also, `text.css:23` `outline: 1px solid #ff8a80` overrides the browser focus ring, so the focused invalid field shows a thin red line instead of the focus ring. That line is still visible (7.77:1). Fix: `aria-invalid={invalid && checked}`, and mark the invalid state with `border-color` instead of `outline`, so the focus ring stays.

**N3 (Low). The busy text is inaccurate while the file picker is open.** `subtitle-flow.ts:62-63` sets busy before `dialog:openSubtitle`. The sheet sits over the window, and the inspector already reads "Đang nhập phụ đề…" before any file is picked. A cancel makes it flash away. Fix: a `pick` phase that keeps the toolbar dimmed with the inspector text "Đang chờ chọn file SRT…", or the inspector text only after `picked.data.path` is set. Same for export: "Đang xuất file SRT…" shows while the save sheet is open.

**N4 (Low, read from the CSS, not seen). An empty status div adds a permanent gap.** `.tx-section` is a grid with `gap: 8px` (`text.css:2`). The always-mounted empty `.tx-busy` (`SubtitleInspector.tsx:30`) adds about 8 px between the h3 and the next block when idle. Fix: put the h3 and the status in one wrapper, or give `.tx-busy:empty { margin-top: -8px; }`. Do not use `display: none`, which would break the live region.

**N5 (Low). A new cue's text is focused but not selected.** `CueListEditor.tsx:50-53` focuses "Phụ đề mới", so the user must clear it before typing. Fix: call `select()` on that pending focus (only for `cue-text` after an add).

**Busy state, overall:** understandable for a sighted user. The SRT buttons dim (`app.css:8`, opacity .45), and because the track is selected (R8), the inspector shows the reason in a polite live region. Export follows Q2: it is busy only during the start step, and a running export keeps the button clickable to bring back Cancel. The mutation test in round 3 confirms this. The remaining gaps are N1 (keyboard) and N3 (wording during the picker).

**Focus order and aria otherwise:** heading (not tabbable, programmatic target only) → "+ Thêm câu" → rows (start, end, text, delete) → "Hiện thêm". This is logical. Row names, the selected-row state and the field error links (`aria-describedby` → `role=alert`) are correct in the source.

## Unverified by eye
- Layout and line wrapping of the toolbar at 1100 px and in en, the look of the inline error and invalid outline, the dimmed buttons, and the extra gap (N4).
- Screen-reader behaviour of L2, N1 and N2. Focus after a disabled button (N1) needs one e2e run.

## Unresolved questions
1. N1: should a busy toolbar button use `aria-disabled` (focus kept) instead of `disabled`?
   Khuyến nghị: first add the focus e2e (press Enter, hold, release, `toBeFocused`). If focus is lost, switch busy to `aria-disabled` with a no-op click; keep `disabled` for "no project".
   Hệ quả nếu chọn sai: if we keep `disabled` and focus is lost, keyboard users lose their place after every SRT import/export. If we switch for no reason, the cost is about 10 lines plus 1 test.
   Độ tin cậy: trung bình (Chromium behaviour not measured here).
2. L7: one Vietnamese term each for "file/tệp" and "project/dự án" app-wide?
   Khuyến nghị: "tệp" and "dự án", the majority in the existing catalogs. Record them in a short glossary (a future `docs/design-guidelines.md`) and change about 20 strings in export, subtitles, relink and text in one copy pass.
   Hệ quả nếu chọn sai: the mixed terms stay, even inside one feature (relink). Choosing "file" instead means changing more strings (15 "tệp") and the e2e names that use them.
   Độ tin cậy: trung bình (many Vietnamese video tools say "file"; that is the owner's call).
3. L8: measure the toolbar at the 1100 px minimum and in en?
   Khuyến nghị: yes. Extend `toolbar-layout.spec.ts` with a 1100 px case and an en case, and assert that no button's height exceeds one line (the `getBoundingClientRect().height` of each button equals the first button's), not just `scrollWidth`.
   Hệ quả nếu chọn sai: labels may break onto 2 lines or crowd at the minimum window size, unseen until a user reports it.
   Độ tin cậy: thấp (not measured).
