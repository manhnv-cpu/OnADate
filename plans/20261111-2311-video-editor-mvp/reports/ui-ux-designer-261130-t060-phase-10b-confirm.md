## Summary
- Mode: review (confirm) · Target: T-060 10b fix rounds 4-5 (N1, N2, N5, L8) · Stack: Electron + React
- Result: **N1 fixed (toolbar and export dialog), N2 fixed, N5 fixed, L8 fixed.** 0 High, 0 Medium. 3 new Low, none blocks.
- Files read: app.css, Toolbar.tsx, ExportDialog.tsx, fields.tsx, text.css, CueListEditor.tsx, the 3 specs, `v5f-e2e-full-after-quit-3.txt` (148 passed, rc=0).
- Not run: Electron, git, rm (as instructed). Nothing edited except this report.
- Validation: contrast computed below. Screen reader not tested. Visual screenshots not taken; layout numbers come from the e2e `LAYOUT` lines in `v5f` (read, not re-run).

## Status
| Item | Verdict | Evidence | Do the assertions prove it? |
|---|---|---|---|
| N1 toolbar | fixed | `Toolbar.tsx:24-34`: `disabled` only for `!isEnabled`; busy gives `aria-disabled`, `aria-busy`, opacity .45, and `onClick` does nothing while busy | Yes. `toolbar-busy.spec.ts:127-141` focuses the button, presses Enter, presses Enter again (one dialog only, `expect(opened).toBe(1)`), releases, then `toBeFocused()`. The dev recorded RED before the fix. |
| N1 export dialog | fixed | `ExportDialog.tsx:65-77`: `aria-disabled={running}`, dimmed, `if (!running)` guard. `disabled` stays only while the overwrite prompt is open (`:69`), where `autoFocus` moves focus to "Có" (`:53`), so nothing is lost | Yes. `spec:143-166`: Enter, Enter during start, Enter while running, then `starts() === 1`, `toBeFocused()` and `aria-disabled="true"`. The `finally` ends the held job. |
| N2 | fixed | `fields.tsx:98` `aria-invalid={invalid && checked}`; `text.css:24` red is `border-color`, so the browser focus ring stays | Yes. `cue-list-editing.spec.ts:57-72`: half-typed `00:00:01,` is not invalid, blur makes it invalid, refocus keeps border `rgb(255,138,128)` and the outline is not red. Limit: it does not assert the ring is visible, only that it is not the red line. The input has no custom outline rule, so the default ring applies. |
| N5 | fixed | `CueListEditor.tsx:54` `selectAll: true`, `:35` `target.select()` for a textarea | Yes. `spec:107-112` types "Xin chào" and expects exactly that value. A not-selected field would give "Xin chàoPhụ đề mới" (the dev's RED output). |
| L8 | fixed | `app.css:6` `flex-wrap: wrap`; `:7` `.toolbar button { white-space: nowrap }` | Yes. `toolbar-layout.spec.ts:96-128` runs vi and en at 1100x700. It checks `pageWidth <= windowWidth`, every label on 1 line (range client rects, `:42`), page height, status-bar bottom, workspace > 80 %. |

Dev numbers match `v5f`: 1100 vi and en: 2 rows, 79 px, workspace 588/700, page 1100/1100. 1280 vi: 2 rows, 79 px, page 1280/1280, workspace 688/800. 1920: 1 row, 42 px, workspace 625. The 37 px cost is 79 - 42. No sideways scroll in vi or en at the minimum (`create-main-window.ts:20-21` sets 1100x700).
Caveats on L8:
- The en case swaps the button text (`spec:101-113`) because there is no locale switch (P14). It is a fair width check, not a real en session.
- The row count (2) is recorded, not asserted. A third row would fail only through the 80 % workspace rule.
- 2 rows is now the normal case from 1100 to about 1700 px. The owner accepted this (decision A).

## New problems from the `aria-disabled` change
1. **Low. A busy button has no accessible reason of its own.** A screen reader hears "Nhập SRT, dimmed/unavailable" (`Toolbar.tsx:27`). `aria-busy` on a button is rarely announced. The reason is the status region in `SubtitleInspector`, and only when a subtitle track is selected. This is N3, already in the backlog, not a new regression. Fix: `aria-describedby` pointing at one always-mounted status text, or an `aria-live` region at toolbar level. Export has `role="status"` in `ExportProgress.tsx:17`, so the dialog case is covered once the job runs. During the start step itself there is no text yet (short).
2. **Low. The click guard is correct for mouse, Enter and Space** (a native button turns all three into `click`). There is no hover or cursor style in `app.css`, so a dimmed button gives no pointer cue. This is consistent with `button:disabled`. No change needed.
3. **Low. The busy look is duplicated.** `BUSY_STYLE` is inline in `Toolbar.tsx:14` and `ExportDialog.tsx:12`, apart from `app.css:10`. `app.css` is now editable (round 5 changed it). Fix: one rule, `button:disabled, button[aria-disabled='true'] { opacity: .45 }`, and drop both inline styles. The e2e `toHaveCSS('opacity','0.45')` still passes.
4. **Low. `checked` in `LineField` is never reset** (`fields.tsx:81`). After the first blur, a second editing session shows the red border and the `role="alert"` message while the user is mid-typing. N2 holds for the first pass only. It is arguably acceptable ("reward early, punish late"), but a screen reader will announce mid-typing. Fix: `setChecked(false)` in `onFocus` or on the first change after a valid commit.

**Contrast of the dimmed label** (computed, element opacity .45 over page `#17181c`):
- Text `#e6e6ea` on button `#2a2c34` is 11.19 normally. Dimmed, text rgb(116,117,121) on button rgb(32,33,39) is **3.48**; against the page bg it is 3.84.
- Both are below 4.5 (and below 3 only if the page bg were used for large text, not the case). WCAG exempts inactive components, and it is the same value as the existing `button:disabled`, so I do not count it as a defect. The busy state can last as long as a native file dialog, so the user may read a 3.48 label for a while. A rise to .55 gives about 4.5 for label on button. Optional.
- Focus ring `#6ea8fe` on page: 7.34. Red border `#ff8a80` on page: 7.77. Muted `#8b8e9a`: 5.43.

## Counts
High 0 · Medium 0 · Low 4 (new 1-4 above; N3 overlap in item 1, already tracked) · Fixed this round: N1, N2, N5, L8.

## Unresolved questions
1. Should the busy reason be exposed on the button itself (`aria-describedby`)?
   - Khuyến nghị: yes, in the N3 backlog item; one always-mounted status string reused by toolbar and inspector.
   - Hệ quả nếu chọn sai: a screen-reader user hears a dimmed button and no cause when no subtitle track is selected.
   - Độ tin cậy: trung bình (not tested with a screen reader).
2. Should the dimmed opacity rise from .45 to about .55 for busy buttons?
   - Khuyến nghị: no for now; keep parity with `button:disabled`, revisit with the one-rule refactor (item 3).
   - Hệ quả nếu chọn sai: the label stays at 3.48:1 during a long dialog; low-vision users may misread "Nhập SRT".
   - Độ tin cậy: cao (computed).
3. Does focus return to the toolbar "Xuất video" button when the export dialog closes? Not covered by any spec I read, and the dialog has `aria-modal` but no visible focus trap in `ExportDialog.tsx`.
   - Khuyến nghị: add one e2e (open with Enter, close with Escape, expect the toolbar button focused) before phase 14.
   - Hệ quả nếu chọn sai: keyboard users restart from the page top after every export dialog.
   - Độ tin cậy: thấp (not verified in the app).
