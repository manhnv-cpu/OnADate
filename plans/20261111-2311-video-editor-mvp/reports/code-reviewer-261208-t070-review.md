Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/code-reviewer-261208-t070-review.md

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run (brief: no Electron/e2e/gate:release)
- Tests: 3/3 (`npx vitest run --project unit tests/unit/renderer/lib/modal-open-guard.test.ts`); e2e not run (brief); full unit suite not run (only the new file asked)
- Handoffs: none
- Plan tasks: T-070 4/4 per dev report (guard, 3 hooks, unit test, e2e); no plan file entry for T-070 found by `rg`, so not cross-checked. missing: none

## Scope
- Files reviewed: `src/renderer/lib/modal-open-guard.ts` (14 lines), `features/timeline/use-timeline-keys.ts`, `features/preview/use-transport-keys.ts`, `features/project/use-project-shortcuts.ts`, `tests/unit/renderer/lib/modal-open-guard.test.ts`, `tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts` (149 lines). All under 200 lines.
- Base..Head: not a git repo; file list from the brief. No git command run.
- Scanners: security-scanner 0 findings, type-safety-check 0 findings (6 files).
- Mutants: scratch copy only, `.../scratchpad/review-t070/base`. Real tree sha256 over `find src tests -type f` before and after: identical (`65a3912e...ab4f`, `cmp` printed REAL_TREE_UNCHANGED).

## Answers to the checklist the brief asked for

1. **Guard placement: correct.** All 3 hooks call `isModalOpen()` as the first statement (`use-timeline-keys.ts:11`, `use-transport-keys.ts:13`, `use-project-shortcuts.ts:9`), so before `preventDefault`. A bare `return` means native typing, Cmd+Z in a dialog text field, Tab etc. are untouched. No hook handles Escape, so Escape still reaches each dialog's own handler (About/NewProject: window listener; Export/Relink: React `onKeyDown` on the section). Transport reads `projectStore` only after the guard.
2. **Selector vs 7 dialogs: correct.** `rg aria-modal` gives 7 dialogs, all `aria-modal="true"`: Relink:18, Recovery:14, CloseGuard:11, StartScreen:19, NewProject:33, About:41, Export:25. All render conditionally (`{open && ...}`, `if (!open) return null`), so none sits permanently in the DOM. About/Export/Relink are portaled to `document.body`; `document.querySelector` sees them. The 8th `role` hit, the export overwrite `alertdialog` (`ExportDialog.tsx:50`, no aria-modal), is nested inside the Export dialog, so the guard is already on. `.project-start` matches only StartScreen:19 (`project-start-actions` is a different class token).
3. **StartScreen exclusion: correct and intended.** StartScreen renders only when `project === null && ready` (`StartScreen.tsx:16`). Its only actions are New/Open, so Cmd+N/O must work there. Destructive shortcuts with no project: Delete/S go to `deleteSelected`/`splitSelectedAtPlayhead`, which return `refuse(...)` on `!project` (`timeline-actions.ts:68`, split likewise); undo/redo return early on `!project` (`project-store.ts:133,140`); transport has `!project` (`use-transport-keys.ts:21`); Cmd+S/Shift+S return `false` on `!project` (`project-actions.ts:114,128`). Nothing destructive can fire. If NewProject, CloseGuard or Recovery opens over the StartScreen, the selector matches them, so Cmd+N/O are blocked correctly.
4. **Other global keydown listeners: none missed that matter.** `rg keydown|onKeyDown|keyup|keypress` in `src`: window-level = the 3 hooks, About:35 (Escape), NewProject:21 (Escape), `use-timeline-drag.ts:118` (capture, Escape, only while a pointer drag is live). Local React handlers: `TimelineItemView.tsx:37` (Enter/Space selects; fires only if focus is on the clip), `fields.tsx:101,133`, Relink/Export Escape. No hotkey lib, no `globalShortcut`/`accelerator`/`before-input-event`/Menu in `src/main`. Dev's reasoning for leaving `use-timeline-drag.ts` alone holds. Residual: see L-6 under Declined to judge.
5. **e2e not vacuous (read-only analysis; not run).** Each leak path is observable: Delete/Backspace/s change the clip ids; Meta+z changes name/canUndo; Meta+s either hits the stubbed native panel (count) or flips `dirty`; Meta+n/o open a second modal (`toHaveCount(1)`; both go through `guardUnsaved`, project is dirty, so CloseGuard appears); arrows change the playhead (2 s is inside clip A). The post-Escape half proves the keys do work when no modal is open, so a "nothing changed" result cannot come from dead keys. The start-screen test fails if the exclusion is dropped. Dev reports a red run (3 failed before the guard, 4 passed after); I did not re-run it.
6. **Dev's proposed `role="dialog"` source-scan test: sound in principle, not as the naive version.** See M-2.

## Critical
none

## High
none

## Medium
- **M-1. Wiring of the 3 hooks and the `.project-start` coupling have no unit-level proof; the unit test pins a string (review-lessons T2).** `modal-open-guard.test.ts:41-43`:
  ```
  expect(root.asked).toEqual([MODAL_SELECTOR]);
  expect(MODAL_SELECTOR).toContain('[aria-modal="true"]');
  expect(MODAL_SELECTOR).toContain(':not(.project-start)');
  ```
  Mutants on the scratch copy of `modal-open-guard.ts`: dropping `:not(.project-start)` killed (1 failed); `!== null` to `=== null` killed (2 failed); `[aria-modal]` without value killed; `!== undefined` killed (1 failed); wrong exclusion class killed. **Survivor:** an over-broad selector `'[aria-modal="true"]:not(.project-start), [role="dialog"]'` stays 3/3 green because `toContain` only checks substrings. Removing the `isModalOpen()` line from any of the 3 hooks is also green at unit level: `rg "use-timeline-keys|use-transport-keys|use-project-shortcuts" tests` returns nothing in `tests/unit`; only the e2e (not run here) guards the wiring. Real DOM matching is never exercised at unit level (env `node`, no jsdom/happy-dom in `node_modules`). Fix, cheap and in the same file the dev proposes (M-2): (a) assert `MODAL_SELECTOR` equals the exact string; (b) read `StartScreen.tsx` and assert it contains the class that `MODAL_SELECTOR` excludes (tripwire for a rename, the dev's own open question 2); (c) read the 3 hook files and assert `isModalOpen()` appears before `preventDefault` (precedent for source-reading unit tests: `tests/unit/main/logging/log-meta-carries-codes-only.test.ts`). If (c) feels like too much, skip it and accept e2e as the only wiring proof; say so in the plan.
- **M-2. The proposed `role="dialog"` source-scan test must be written with these constraints, or it is red on day one or vacuous.**
  - **Red on day one:** I ran a tag-level scan over `src/renderer/**/*.tsx`: 8 matches, 7 with `aria-modal="true"`, 1 without: the nested overwrite `<div role="alertdialog" ... data-testid="export-overwrite">` at `ExportDialog.tsx:50`. Resolve either by adding `aria-modal="true"` there (harmless, parent already matches) or by an explicit allowlist keyed by `data-testid="export-overwrite"` with an assertion that the allowlist entry still exists in the file.
  - **Parsing:** a `[^>]*` regex breaks on `onKeyDown={(e) => ...}` (Relink:18 and Export:25 have `=>` inside the tag). Take the tag from the previous `<` to the first `>` not preceded by `=`, as my prototype did, or use a fixed window.
  - **Vacuity (T4):** assert the match count is at least 7 so a wrong glob does not pass on zero.
  - **Strictness:** require the literal `aria-modal="true"`, not just the substring `aria-modal` (`aria-modal={false}` would pass otherwise).
  - **Blind spots to state in the test comment:** `<dialog>` elements, `role={expr}`, dialogs outside `src/renderer`, and a dialog that stays mounted while hidden (it would block shortcuts forever; only the e2e `toHaveCount(0)` after Escape covers About/Export/Relink).
  - **Placement:** `tests/unit/...` is picked up by the `unit` project (proved by my run). CI wiring of `npm run test:unit` not opened, not checked.

## Low
- **L-1. e2e test body branches on a string inside a loop.** `modal-blocks-shortcuts.spec.ts:114-115`: `if (modal.name !== 'relink') await openProject(...)` and `modal.name === 'relink' ? await reopenWithMissingMedia() : scene.clipA.id`; `scene` is created but unused for relink. Give each entry a `prepare()` returning the clip id. Same test also interleaves Act/Assert/Act/Assert (lines 122-137) and asserts two behaviours; the name says both ("keys_change_nothing_and_work_again_after_escape"), so it is honest, but splitting would give clearer failures.
- **L-2. NewProject, CloseGuard, Recovery have no dedicated e2e** (dev lists it as a known gap). They share the selector, so M-2's scan is the cheaper protection. CloseGuard is the most likely real-world leak (Cmd+S while "Lưu / Bỏ / Huỷ" is up), but it is guarded now.
- **L-3. Space is not probed** (`KEYS` line 20). Reason is valid (Space activates the focused dialog button). The `toggle` branch is behind the same early return as the arrows, so the risk is nil.
- **L-4. Start-screen e2e covers Cmd+N only**, not Cmd+O (`modal-blocks-shortcuts.spec.ts:141-149`). Same selector path; negligible.
- **L-5. `ModalRoot` interface is exported only for the test double** (`modal-open-guard.ts:8`). Fine, small.

## Tech debt
- Class-name coupling `.project-start` in `modal-open-guard.ts:6`. Cleaner long-term: a `data-modal-guard="ignore"` attribute on StartScreen, or one shared `Modal` wrapper (already noted in the 13a review's tech debt). Not for this fix round; the M-1(b) tripwire is enough.

## Declined to judge
- **L-6 of the 13a review (no focus trap, focus not restored) is still open.** The dev report neither fixes nor mentions it. With Tab, focus can leave the dialog onto a toolbar button; Enter/Space then activate that button behind the modal, and the Export/Relink Escape handlers (React `onKeyDown` on the section) stop working while focus is outside. The guard only blocks the 3 global hooks; it does not claim to solve this. PM to rule whether L-6 is T-070 scope or a separate ticket.
- A dialog opened mid-drag by a native event letting the capture-phase Escape in `use-timeline-drag.ts:118` cancel the drag first: dev judged out of scope; I agree (no Menu in `src/main`, no path to open a dialog mid-pointer-hold).
- e2e results (dev: 70 passed, `gate:release` exit 0): not run, brief.

## Positive observations
- One DOM-read guard, no registration, zero dialog edits; guard before `preventDefault`, so native text editing in dialogs keeps working.
- e2e probes 11 keys across all 4 hook behaviours, checks no native panel was requested and no second modal appeared, and proves Escape plus a working re-entry; counting stub for `dialog.showOpenDialog/showSaveDialog` is a sound way to catch Cmd+O/S leaks.
- The comment in `modal-open-guard.ts` states why StartScreen is skipped.

## Recommended actions
1. Approve the source-scan test with the M-2 constraints (nested overwrite dialog, tag parsing, count guard, literal `"true"`).
2. Add M-1(a)(b) to the same test file (exact selector string, StartScreen class tripwire); decide on (c) wiring scan.
3. Tidy L-1 (per-modal `prepare()`), optional.
4. PM: rule on L-6 (focus trap) ownership.

## Questions for the user
1. Should the source-scan test also assert that each of the 3 key hooks calls `isModalOpen()` before `preventDefault`?
   - Khuyến nghị: yes, ~10 lines in the same file; it is the only unit-level protection for the wiring (mutant "remove the guard line" is green today).
   - Hệ quả nếu chọn sai: if skipped, a later refactor of a hook can drop the guard and only a full e2e run notices; if added, a brittle text match may need touching when a hook is reshaped.
   - Độ tin cậy: trung bình (design call; the survivor evidence itself is cao).
2. For the nested overwrite `alertdialog` (`ExportDialog.tsx:50`), add `aria-modal="true"` or allowlist it in the scan?
   - Khuyến nghị: add `aria-modal="true"`; then the rule "every dialog is aria-modal" has no exception to maintain.
   - Hệ quả nếu chọn sai: an allowlist entry can go stale silently; adding the attribute changes screen-reader semantics of a nested prompt slightly (it already sits inside a modal, so effectively none).
   - Độ tin cậy: trung bình.
3. Is L-6 (focus trap, focus restore) part of T-070?
   - Khuyến nghị: separate ticket; the guard fixes M-1 (global shortcuts) and L-6 needs a shared `Modal` wrapper touching 7 dialogs.
   - Hệ quả nếu chọn sai: folding it in grows this fix round across all dialogs; leaving it out leaves Tab-then-Enter able to hit buttons behind a dialog.
   - Độ tin cậy: cao (13a review lines 46 and 51 already propose the wrapper).

## Re-review fix round 1 (2026-12-08)
Scope: tests only (4 files, no production change). Read in full: `modal-open-guard.test.ts` (78 lines), `modal-dialogs-declare-aria-modal.test.ts` (84), `renderer-sources.ts` (14), `modal-blocks-shortcuts.spec.ts` (167). All under 200 lines.

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: not run (tests only, no credentials/input handling touched; pack scanners not invoked in this short pass)
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run (brief: no Electron/e2e/gate:release)
- Tests: 12/12 (`npx vitest run --project unit tests/unit/renderer/lib/modal-open-guard.test.ts tests/unit/renderer/lib/modal-dialogs-declare-aria-modal.test.ts`, 2 files); e2e not run (brief); full unit suite not run
- Handoffs: none
- Plan tasks: T-070 fix round 1 items M-1, M-2, L-1, L-4 closed; missing: none (Cmd+O e2e unexecuted, see L-4)

### Closure of earlier findings
- **M-1 closed.** (a) exact selector: `expect(root.asked).toEqual(['[aria-modal="true"]:not(.project-start)'])` plus `MODAL_SELECTOR` toBe (lines 49-50). Survivor mutant `, [role="dialog"]` re-run on scratch copy: 1 failed / 11 passed (RED). (b) tripwire: the excluded class is read from the selector and must precede `aria-modal="true"` on `StartScreen.tsx` (lines 55-60). (c) wiring: per hook the test requires the import, `if (isModalOpen()...) return;`, and call index before the first `preventDefault`, after stripping comments (lines 65-77). Mutants on scratch: guard inverted `!isModalOpen()` RED; guard commented out RED; (dev already proved line-removed and moved-after-preventDefault).
- **M-2 closed**, each constraint checked in the code: nested overwrite handled by ALLOWLIST keyed on file + `data-testid="export-overwrite"` with a stale-entry test (lines 70-83); tag = previous `<` to first `>` not preceded by `=` (lines 16-25), with a detector test on `=>` in the tag (34-41); count guard `modals >= 7`, `found >= 8` (T4 satisfied, lines 59-60); literal `aria-modal="true"` via `tag.includes`, with a detector test for `={false}`/missing (43-51); blind spots listed in the file header (lines 3-5). Real tree has exactly 8 role dialog/alertdialog tags in `.tsx` (`rg`), plus `SubtitleNoticeView.tsx:14` `role={expr}` which is the stated blind spot and is a non-modal notice.
- **Glob helper is not vacuous.** A throwaway test on the scratch copy printed `GLOB_TS_TSX 168 TSX 48`; `find src/renderer -name '*.ts' -o -name '*.tsx'` gives 168 and `-name '*.tsx'` gives 48; no symlinks or dot-directories among them. `rendererSource()` throws on a missing key, so a wrong path cannot silently read `undefined`. `import.meta.glob` is typechecked under `tsconfig.web.json` (typecheck exit 0).
- **L-1 closed.** Each modal carries `prepare()`; no name branching, `scene` unused var gone (lines 71-75, 111-115, 121).
- **L-4 closed on reading, not executed.** `test_shortcuts_start_screen_cmd_o_still_asks_for_the_native_open_panel` (157-166) uses the counting stub and `expect.poll(...).toBe(1)`; Electron not run per brief. If Cmd+O fires the open panel twice the `toBe(1)` would be red; I did not trace the main-process path.

### New findings
- **L-5 (Low). Hook-wiring check is textual, two survivors.** On the scratch copy, both stay 12/12 green: (B) the guard hoisted to effect scope in `use-timeline-keys.ts` (`useEffect(() => { if (isModalOpen()) return; ...`, evaluated once at mount, never per key press) and (C) `if (isModalOpen() && false || ...) return;` in `use-project-shortcuts.ts`. The regex `/if \(isModalOpen\(\)[^)]*\) return;/` plus first-index ordering cannot tell scope or reachability. Both are contrived; the e2e shortcuts spec is the behavioural proof of wiring and already catches them. Optional: require the match to sit after `const onKeyDown`/`=> {` of the handler. Dev already states the wiring check reads source text (ruling); not blocking.
- No other issues. Review-lessons walked: T1 (fixtures: tags include `=>`, `={false}`, missing attr), T2 (negative controls shown by mutants), T4 (count guards), T5 (allowlist pinned) all satisfied; T3 not applicable beyond `test:unit` picking up `tests/unit/**` (proved by my run).

### Real tree untouched
`find src tests -type f | sort | xargs shasum -a 256 | shasum -a 256` before and after = `2b5bd2eaafd1277f9fd7c9bb418ddfd0e38e3851eb4fbc08114677efc3c2a3ba` (identical, `cmp` printed REAL_TREE_UNCHANGED). Mutants ran only in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/rereview-t070/base`.

### Unresolved questions
- None new. Focus trap / focus restore stays with T-071 per PM ruling (Hệ quả nếu chọn sai: Tab then Enter can still reach buttons behind a dialog; Độ tin cậy: cao).
