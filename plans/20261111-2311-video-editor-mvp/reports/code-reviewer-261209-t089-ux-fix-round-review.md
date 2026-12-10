## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner, 18 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npm run lint`, rc 0, 0 errors)
- Build: pass (electron-vite build with BETO_TEST_HOOKS=1, run inside e2e:locked; release build / gate:release not run)
- Tests: unit 1973/1973 (232 files, `npx vitest run --project unit`); e2e subset 50 passed, 4 skipped (the gated zz spec), 0 failed
- Handoffs: none
- Plan tasks: T-089 scope 12/13 (High 1-4, Medium 5-10, Low 11, Low 12, zz gating done); missing: Low 13 (toast over track area, Cmd+, shortcut) deferred by the developer, not trivial

## Scope
- Files reviewed: renderer/features/timeline/{CrossfadeMarker,TrackRow,FadeMarkers,TimelineItemView,TimelineControls,toolbar-actions,timeline.css}; notifications/{notify-store,ErrorToast}; project/{project-actions,index,project-ui-store}; settings/{SettingsDialog,settings-model,settings-actions}; export/ExportDialog; tests: notify-store.test, crossfade-marker-placement, fade-markers, toast-pause-and-focus, settings-drafts-and-errors, statusbar-overflow, timeline-controls-layout, ui-review-fixes, modal-focus-trap-export, zz-ui-review-screens.
- Base..Head: no git (src/OnADate is not a git repo here, no range). Reviewed the files named in the dev report as they are on disk. Old versions are not available, so "was this assert weakened" is judged from the current text plus the developer's RED log (scratchpad t089/red-e2e.txt, 11 unit + 19 e2e red before the code).
- Run in this session: typecheck, lint, unit (full), e2e subset: crossfade-marker-placement, fade-markers, timeline-controls-layout, toast-pause-and-focus, ui-review-fixes, statusbar-overflow, tests/e2e/settings, modal-focus-trap-export, zz. Logs in scratchpad review-t089/{typecheck,lint,unit,e2e}.txt.
- Not re-run: the other ~200 e2e specs (dev reports 256 passed / 4 skipped for the whole tests/e2e), gate:release, golden, perf.

## Critical
none

## High
none

## Medium
**M1. `.timeline-lane { z-index: 0 }` makes every lane its own stacking context, so a clip dragged to another track now paints under that lane's clips.** (reasoned from the CSS stacking rules, not measured in the app)
- `timeline.css:17`: `.timeline-lane { position: relative; z-index: 0; ... }`.
- Cross-track drag is a `transform: translate(..., dy)` on the clip (`use-timeline-drag.ts:70-72`), and the clip's `z-index: 1` (`.selected`, line 28) now only counts inside its own lane. Lanes are siblings with equal z 0, so a later lane (lower track) paints over the dragged clip of an earlier lane. Before, the selected clip's z 1 sat in the canvas context and rose above other lanes' items.
- Where it shows: dragging down onto a lane that has a clip at the same x. That is exactly the case that gets `data-invalid` (red border, 80 % opacity), so the invalid cue is partly hidden under the clip it collides with. A valid drop on empty lane space is unaffected. Dragging up is unaffected.
- Not caught by tests: no e2e looks at paint order during a cross-track drag.
- Fix options: (a) keep the lane context-free and raise the sticky header instead (`.timeline-header` z 4, X stays z 3 over trim z 2); the dev's reason for the context (X z 3 vs header z 3, header earlier in DOM) then no longer applies. (b) keep (a-less) as is and give the dragged clip's lane a higher z while dragging. Either way add one e2e: drag clip B of V1 over a clip of V2 and assert `document.elementFromPoint` at the overlap is the dragged clip.

**M2. No test for the X after a clip move, trim, or undo (the brief's "wrong position" focus), and 4 of 6 `pushError` project paths are not pinned.** (T5)
- `crossfade-marker-placement.spec.ts` checks the first render only. The X's `left`/`width` come from the view model (`CrossfadeMarker.tsx:32`), so commit and undo should be right by construction, but nothing asserts it. The dev lists "X while B is dragged" as unverified; the commit/undo case is unverified too.
- `project-actions.test.ts` pins save failure (line 81) and open parse failure (line 91). Not pinned: `dialog:openProject` failure (`project-actions.ts:89`), `dialog:saveProject` failure (line 111), `project:recover` failure (line 132), and the `saveProject` -> `IO_PERMISSION_DENIED` -> Save As path (line 124). All four call `pushError` in the code I read, so no error is lost today; a later edit could drop one silently.
- Fix: one e2e (drag B 1 s right, expect X `left` = B's new `data-start-us`, Meta+z, expect it back) and 3 short unit cases, one per unpinned path.

## Low
- **L1. Vacuous last assert in the hover test.** `toast-pause-and-focus.spec.ts:34-35`: `await page.mouse.move(2, 2); await expect(toast).toHaveCount(1);` is true immediately whether or not the timer resumes (the comment says "not stuck for good"). Resume after leave is covered only by the unit test (`notify-store.test.ts:82`, which I mutated: red). Either wait ~8.5 s and expect 0, or drop the claim from the comment. (T2)
- **L2. Stale focus-return target.** `ErrorToast.tsx:56-57`: `before.current` is set only when `relatedTarget` is an HTMLElement outside the stack, and never cleared. A later toast focused with `relatedTarget === null` (mouse click from nothing) reuses the previous element, if still connected. Reset `before.current = null` when `from` is absent. (S1)
- **L3. Focus fallback ignores an open modal.** `ErrorToast.tsx:13`: with no previous element the fallback is the first toolbar button, which sits behind an open Settings/Export dialog (a toast can be raised from Settings). Tab then pulls focus back into the ring (`use-modal-focus.ts:80`), so it is recoverable; prefer the first focusable inside `[aria-modal="true"]` when one is open.
- **L4. Stale comment.** `statusbar-overflow.spec.ts:37`: "the same markup project/index.tsx renders for `error`"; `project/index.tsx:47-51` now renders `.project-error` only for `autosaveFailed`.
- **L5. zz spec does not enforce an absolute dir.** `zz-ui-review-screens.spec.ts:14-15`: `ENABLED` accepts any non-empty `BETO_UI_SCREENS_DIR`, so a relative value writes under the cwd. The default is safe (see Positive).
- **L6. Focus hold ends when the window loses focus.** `ErrorToast.tsx:59-63`: a window blur fires `blur` with `relatedTarget === null`, so the focus hold is released and the toast can expire while the user is in another app; coming back does not bring it back. Same gap as the dev's open question 2; it only matters if the owner wants WCAG 2.2.1 for window switches.

## Tech debt
- `SettingsDialog.tsx:97-100`: `save(..., 'limit')` clears the draft after the await, so text typed while the save is in flight is wiped; two commits (Enter then blur) both send a save. Pre-existing pattern, rare, harmless. Not new in T-089.
- `toolbar-actions.ts` (timeline): the four add-track actions share the `plus` icon, so below 1280 px four identical "+" icons (dev's open question 1).

## Declined to judge
- Low 13 (toast overlap with the track area, Cmd+, shortcut): the developer deferred it; needs a shortcut decision from PM.
- X not following clip B while B is dragged or trimmed (preview moves only B, X jumps at commit): accepted by the developer; a visual choice for PM/owner, not a defect against the PM rulings.
- Four identical add-track icons below 1280 px: a design decision.
- Window-blur toast pause: PM Q3 listed hover and focus only.
- English layout at 1100 px with the 13 px root: only VI is measured by the new layout spec; I did not measure EN either.

## Checklist walk (items with no finding)
1 Correctness: notify-store hold/release maths traced (see Verified); settings stored sub-1 GB value traced (below). 2 Races: pointer and focus holds are independent set members; `pushError` of the same code while held keeps the hold and resets the clock. 3 Error handling: every former project failure path calls `pushError(code)`; `refreshRecent`, `commitDiscard`, `discardRecovery`, `removeRecent` and `bootstrap` ignore a failed result as before (no status-bar text existed for them in the code I can see). 4 Side effects: timers and maps are cleared in `forget` on dismiss, overflow and replace. 5 Types: scanner 1 Low, a test-only DOM cast (`toast-pause-and-focus.spec.ts:59`), accepted. 7 Integration: `ProjectUiState.error`, `describeError`, `project.error.*`: `rg` finds no read, no locale key, no test reference left; `data-to-clip-id` is new and only tests read it. 8 Observability: n/a. 9 Quality: file sizes fine (SettingsDialog 183, ErrorToast 75, notify-store 95). 11 Security: scanner clean; no IPC or main change; `settings-ipc` schema still `minimum: 0`. 12 Performance: nothing hot added; `memo` on `CrossfadeMarker` rarely helps because `buildTrackViews` rebuilds items per project change (no harm).
review-lessons: T2 (L1), T5 (M2), S1 (L2), V3 not applicable (no git, files exist on disk).

## Verified (focus list)
- **CrossfadeMarker keyboard / Tab / shortcuts:** native `<button>`, only `onPointerDown` stopped (`CrossfadeMarker.tsx:34`), no keydown stop. Transport maps Space to nothing when focus is on a button (`transport-model.ts:39`), so Space activates the button. Tab order A, X, B asserted in e2e; Enter and Space select the clip before the crossfade and focus its field; Meta+Z and `s` still reach the window while the X has focus. All pass in my run.
- **Z-index vs header/playhead:** with the lane context the X cannot rise over the sticky header (z 3, `timeline.css:13`); it now sits under the playhead (z 2, pointer-events none), as the dev's ruling says. Side effect: M1.
- **Position:** X height 24 + 32 = 56 inside the 64 px video row (`TRACK_HEIGHT_PX`), X is video-only (`timeline-view-model.ts:47`), stale crossfade shows no X (test passes). After commit/undo it follows the view model; not asserted (M2).
- **notify-store:** traced hold, release, same-code push while held, overflow drop, dismiss while held. Mutants on scratch copies (scratchpad review-t089/m1..m3): (m1) resume with full time instead of the remainder: 1 test red; (m2) release clears all holds: 1 test red; (m3) `forget` stops clearing the timer: 2 tests red. Real file sha256 before and after: 43f8514f990aa3182a19d9f254de24f2c1d2e5549bbd4aa77f88f4131a1b468f, unchanged. The store owns the timers, so there is nothing to leak on component unmount.
- **Focus never lands on body:** e2e (real Electron) closes a focused toast with Enter and checks focus returns to the opener, or into `[role=toolbar]` when nothing had focus; both pass. The `isConnected` check in `onBlur` handles Chromium's blur-on-removal.
- **Toast under a resting pointer:** holds (the dev had to adapt settings-fields for it); not expiring while the pointer rests is the stated rule.
- **Settings:** per-field reset (`SettingsDialog.tsx:87-89`): an invalid draft of the other field survives (two e2e, pass). `aria-describedby` lists `-error` only while flagged, and the error id exists then; e2e asserts `toHaveAccessibleDescription`. `MIN_CACHE_LIMIT_GB` appears only in `settings-model.ts` and the dialog; `rg` finds nothing in `src/main` or `src/shared`, and `ipc-schemas.ts:57` / `settings-store.ts:23` still accept 0. Stored value 0 or 0.5 GB: shown as is, an untouched field is not flagged or rewritten; typing the same sub-1 value flags it (the dev's ruling, matches PM Q4).
- **Tests edited for structure:** statusbar-overflow (name cut measured on `.project-name`, text/title equality kept, error test now asserts the toast + that `.project-error` is gone), fade-markers (Tab from A, Enter/Space, Meta+Z, `s`, 12 px minimum all kept), settings-fields and modal-focus-trap-export (last stop is `export-start`, wrap both ways kept): no weakened assertion found. The settings-fields change (mouse away before waiting for expiry) is a behaviour consequence of hold-on-hover, not a loosened check.
- **zz spec:** `test.skip(!ENABLED)` at file level; writes only under `BETO_UI_SCREENS_DIR`; no hard-coded path (`rg` for `/tmp`, scratchpad: none). Full run: 4 skipped; my run: 4 skipped.
- Negative controls: only notify-store mutated by me. E2e RED evidence is the developer's log; a few reds there are "element or testid missing" rather than the exact visual defect (e.g. the focus-ring test timed out on the old Tab order), but the ring assertion itself (ancestor overflow boxes contain the 4 px ring) is sound.

## Positive observations
- The marker is a real lane button with the same aria-label, which fixes both the clipped ring and the nested interactive in a `role=button` without any key interception.
- The hold/release design keeps the remaining time in one `clocks` map and has unit cases for each reason combination.
- The error sentence has icon + text + `role=alert` + describedby; not colour only.
- The zz helper is off by default and its own skip is visible in the run output.

## Recommended actions
1. Decide M1: either move the stacking fix to the header (z 4) or accept and add the drag-over-lane e2e.
2. Add the X-after-drag/undo e2e and the three unit cases for the unpinned project error paths (M2).
3. Fix L1 (make the last hover assert real) and L2 (reset `before.current`); L3-L6 at the developer's discretion.
4. docs-manager: design-guidelines.md items listed in the dev report (13 px root, trim bar = `--select`, status bar holds no one-shot errors, toast rules).

## Questions for the user
1. Is a lane-level stacking context acceptable if it hides the invalid-drop cue of a clip dragged over another track's clip (M1)?
   - Khuyến nghị: không; đưa z-index sang header (z 4) và bỏ `z-index: 0` ở lane, thêm một e2e kéo clip qua track khác.
   - Hệ quả nếu chọn sai: người dùng kéo clip sang track khác thấy clip chui xuống dưới clip có sẵn, tín hiệu "không thả được" (viền đỏ) bị che; không mất dữ liệu.
   - Độ tin cậy: trung bình-cao (quy tắc stacking context chắc chắn; chưa đo trên app thật).
2. Pause the toast timer also on window blur (L6)?
   - Khuyến nghị: chưa làm; thêm khi có phản ánh, vì cần listener `window blur/focus` và test thêm.
   - Hệ quả nếu chọn sai: người chuyển sang app khác có thể bỏ lỡ toast sau 8 s.
   - Độ tin cậy: trung bình.

---

## Re-review fix round 1

Correction to the first pass: src/OnADate is a git repo (I wrote it was not). I still ran no git; "old vs new" is judged from the dev's "Fix round 1" section plus the files on disk.

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: not re-run on the new files (round-1 diff is CSS, one TSX line pair, tests; no network, auth or input handling added; round-0 scan was clean)
- Typecheck: pass (rc 0)
- Lint: pass (rc 0)
- Build: pass (electron-vite build inside e2e:locked); gate:release not run
- Tests: unit 1976/1976 (232 files); e2e `tests/e2e/timeline tests/e2e/app tests/e2e/settings` 88 passed, 0 failed, 0 skipped
- Handoffs: none
- Plan tasks: T-089 round 1 scope 7/7 done (M1, M2, L1, L2, L4, L5, PM Q1 icons); missing: none. Deferred by PM and not re-judged: L3, L6, Low 13

Logs: scratchpad review-t089/r2-{typecheck,lint,unit,e2e}.txt.

### Closure of my findings
| Id | State | Evidence |
|---|---|---|
| M1 lane stacking context | Closed | `timeline.css:17` `.timeline-lane { position: relative; flex: 0 0 auto }` (no z-index); `.timeline-header` z 4 (line 13). New `timeline-paint-order.spec.ts` (2 tests) passes; the dev's RED log shows the drag test red with the lane context and the header test red with header z 3. |
| M2 X after edits | Closed | `crossfade-marker-edits.spec.ts` (ripple delete: X moves exactly 100 px with B, same width, back on undo; move of B breaks the overlap so the X vanishes and returns on undo; trim of A's IN edge leaves X put, also after undo). Pass. |
| M2 unpinned project paths | Closed | 3 new unit cases plus the Save-As case now asserts the toast. My mutants on a scratch copy of `project-actions.ts` (scratchpad review-t089/r1): neutralising each of the 5 `pushError` calls (lines 78, 89, 101, 111, 132) turned 1, 1, 2, 1, 1 tests red; baseline 18/18. Real file sha256 before and after: 7fac79c5e1a222d5... unchanged. |
| L1 hover resume | Closed | Test now waits 6 s after leaving, expects the toast still there, then gone within 3 s more. It fails if the hold never releases. It cannot tell "remaining time" from "a fresh 8 s" (both end before 9 s), but the notify-store unit test does (my round-0 mutant m1 was red). |
| L2 stale `before.current` | Closed | `ErrorToast.tsx:58` sets `before.current` to the relatedTarget only when it is an HTMLElement outside the stack, else null; `:39` clears it after a restore. New e2e (clip focus, first toast closed, focus back on clip; second toast from nowhere, focus goes to the toolbar) passes. I did not repeat the negative control; the dev's RED log plus my reading of the two lines is the evidence. |
| L4 comment, L5 absolute dir | Closed | `statusbar-overflow.spec.ts:37` names `autosaveFailed`; `zz-ui-review-screens.spec.ts:15` `ENABLED = ... && isAbsolute(SHOTS)`, skip reason says relative is refused. |

### Side effects of the z-order change (reasoned; only the two drag/scroll cases are run)
Order now: trim 2 = playhead 2 < crossfade X 3 < sticky header 4; selected or focused clip 1; labels and fade wedges 1 (they are z 1 in the canvas context because an unselected clip is not a stacking context).
- Header 4 over X 3 over playhead 2: scrolled X goes under the header (e2e, `elementFromPoint`); the playhead hides under the header as before; the X draws above the playhead line, which has `pointer-events: none`. No change in what is clickable.
- Focused X vs neighbours: X z 3 is above the focused clip (z 1) and above trim (z 2). B's trim-start no longer steals the X's left 8 px, because the X is above it.
- Drag between tracks of the same kind (the drag only targets lanes of the clip's own kind, `laneAtY`): the dragged clip is selected, z 1 in the canvas context, so it is above other lanes' clip bodies. This is the same CSS as before T-089, so audio and text/subtitle lanes behave like video; text/subtitle allow overlap, so no invalid cue there. Not run for audio or text.
- Two small residual paint effects, both cosmetic, both new or old in a harmless way:
  - Target clip labels and fade wedges (z 1, later in DOM) can paint over the dragged clip (equal z, later wins). This was already the case before T-089.
  - A crossfade X (z 3) on the target lane paints over a dragged clip passing under it. New since the X moved to the lane; low impact (70 % tinted button, 12+ px, pointer capture is on the drag).

### `visibleLabel` stripping
`Toolbar.tsx:18` `label.replace(/^\+\s*/, '')`, used only for the `.btn-label` text (`:47`). `aria-label` (`:30`) and `title` (`:29`) still use the full `label`, so accessible names keep the "+".
- Labels starting with "+" in any locale: only the 4 `timeline.addTrack.*` (vi, en). `subtitles.cue.add` ("+ Thêm câu") is a plain button in `CueListEditor.tsx`, not a ToolbarAction, so it is untouched. Every other action label has no leading "+": the regex is a no-op there.
- Icons are `film`, `music`, `text`, `cc` (all exist in `icons.tsx`). Layout spec checks one icon per kind below 1280 px, hidden label, title, and the visible text "Track video" at 1440 px. `edit.spec.ts:149` and `text/toolbar-layout.spec.ts:159` find the buttons by their "+ ..." name, which is unchanged (edit.spec passes in my run; `tests/e2e/text` not run by me, the dev's whole-suite run was 262 passed).

### In-place revert of ErrorToast.tsx
The dev put the old two lines back into the real `ErrorToast.tsx` to get the L2 RED, then restored. Current file read in full: the fix is exactly the intended one (`:39` clear, `:58` null-or-element), nothing else differs from the file I reviewed in round 0 (focus hold/release, blur handling and `isConnected` check intact). sha256 on disk now 9f28607c5b08e890ed2a9716c2284e3f7fa26e30ac38163008a1840a2bdb8e36, equal to the dev's stated value. `notify-store.ts` is unchanged (43f8514f...). Nothing looks off. It was still a process breach: the file was wrong on disk for a while, and a parallel T-088/T-090 e2e build could have bundled the reverted lines. The rule for the next round is a scratch copy or a mutant behind a flag, not an in-place revert of a shared checkout.

### New findings
None above Low.
- **Low N1** `timeline-paint-order.spec.ts:35`: the drag assertion samples the centre of the dragged clip only. Fine for the M1 regression (which it catches), but it will not notice the label/wedge/X over-paint described above. No action needed.
- **Low N2** `crossfade-marker-edits.spec.ts:42-59`: "follows" is proven only through ripple delete (a plain move of B drops the X by the stale rule). The dev says so; the test name is accurate. No action.

### Đã thay đổi
Only this appended section in the report file. No source or test edits. Scratch copies and logs under scratchpad review-t089/ (r1/ holds the project-actions mutants).

### Đã kiểm chứng
Typecheck, lint, full unit (1976), e2e timeline + app + settings (88 pass), 5 mutants on `project-actions.ts` (all killed), read of `ErrorToast.tsx`, `Toolbar.tsx`, `timeline.css`, `timeline-paint-order`, `crossfade-marker-edits`, the toast spec and the layout spec; sha256 of `ErrorToast.tsx`, `notify-store.ts`, `project-actions.ts`.

### Chưa kiểm chứng
- Paint order while dragging between audio or text tracks, and the label/wedge/X over-paint of a dragged clip (reasoned).
- L2 negative control (relied on the dev's RED log and code reading).
- Other e2e dirs (`tests/e2e/text`, export, project, security...), gate:release, golden, perf.
- English layout at 1100 px with the 13 px root and the new icons.

### Còn lại
- Docs: design-guidelines.md (z-order trim 2 < X 3 < header 4, add-track icons, 13 px root, toast rules) to docs-manager.
- PM-deferred: L3, L6 (window-blur pause), Low 13, X not following B during a drag.
- Developer's two open questions (X vanishes at once after a stale crossfade; icons lose the "+" meaning) are product calls for PM.

### Open questions
1. Keep the X disappearing at once when a move of B makes the crossfade stale (no cue)?
   - Khuyến nghị: giữ nguyên cho 0.1.0; ghi vào hướng dẫn người dùng, thêm gợi ý khi có phản hồi.
   - Hệ quả nếu chọn sai: người dùng kéo B rồi thấy X biến mất mà không hiểu vì sao; thêm gợi ý cần chuỗi i18n và quyết định UX.
   - Độ tin cậy: trung bình-cao (quy tắc stale nằm ở store, test đã chốt hành vi).
2. Should the next round add a rule that a negative control on a shared checkout is never done by editing the real file?
   - Khuyến nghị: có; dùng bản sao scratch (đối với unit) hoặc cờ môi trường (đối với e2e), nêu trong brief.
   - Hệ quả nếu chọn sai: bản build song song (T-088/T-090) có thể đóng gói nhầm đoạn code đã revert, cho kết quả xanh/đỏ giả.
   - Độ tin cậy: cao (đã xảy ra một lần; hash khôi phục khớp nên lần này không có hại).
