## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t082-phase-14d.md
- Phase: phase-14d-workspace-grid-statusbar-clip-states (T-082) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: header 160 + helper: done · e2e layout red: done · grid + floating panels + panel head + status bar: done · selected/focus/trim: done · timeline + integration regression: done (16 passed) · full e2e: not run (tester, per brief)
- Files changed (all within OWNED: yes; no git here, so listed from my edits):
  - src/renderer/app/app.css (workspace/panel/statusbar block, lines 15-26)
  - src/renderer/features/timeline/timeline.css (header 160px, clip states, trim; now 39 lines)
  - src/renderer/features/timeline/timeline-view-model.ts (:8 = 160)
  - tests/e2e/timeline/timeline-helpers.ts (:9 HEADER_PX = 160)
  - tests/unit/renderer/timeline/timeline-view-model.test.ts (+1 test)
  - tests/e2e/app/workspace-layout.spec.ts (new, 119 lines, 7 tests: 6 from phase + 1 extra)
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 224 files / 1866 tests passed · Lint: `npm run lint` exit 0 · e2e: `npm run e2e:locked -- tests/e2e/app/workspace-layout.spec.ts` exit 0, 7 passed; `... tests/e2e/timeline tests/e2e/integration` exit 0, 16 passed · Colour literals outside tokens.css: 0 (rg count) · Not run: full e2e / gate:release (tester, per brief)
- RED evidence:
  - unit `test_timelineViewModel_header_width_is_160px`: "AssertionError: expected 148 to be 160" (exit 1) → passes after (4/4).
  - e2e: 6 of 7 failed on the old grid (preview 719 < 720; gap/radius mismatch; h2 still displayed; border `rgb(106, 163, 214)` vs expected `rgb(242, 181, 68)`; trim opacity "1" vs "0" ×2). Test 3 (no overflow at 1100) passed before, so it is a guard, not a RED test. After the change: 7/7 pass.
- Contract: `HEADER_WIDTH_PX = 160` (timeline-view-model.ts:8) for 14f/e2e. No other shared type changed.
- Rulings:
  - PM note ("header test fails 148 vs 160"): that was the intentional RED window. HEADER_WIDTH_PX is 160 now; test passes (re-run rc 0). The phase file requires 160 (Requirements, step 2), so nothing to change.
  - Ruling: `resize` in workspace-layout.spec waits on width only · because this display caps the window at 805 px high (first run: innerHeight 805, not 900), and UI-06 is a width rule · cost if wrong: a test named 1440x900 runs at ~805 high on small screens; the 38vh timeline row is then ~306 px, not 342.
  - Ruling: clip state selectors use `.timeline-row .timeline-item.selected` and `.timeline-row .timeline-item[data-invalid]` · because the audio-clip rule `.timeline-row .timeline-item:has(.timeline-wave)` (0,3,0) would otherwise override `border-color` on audio clips (the old outline approach did not hit this) · cost if wrong: none visible; slightly higher specificity.
  - Ruling (PM carry-over): `[data-invalid]` now uses `border-color: var(--danger)` instead of `outline` · because outline is the focus ring; sharing it let one state erase the other · cost if wrong: invalid drag preview shows a red border rather than a red outline.
  - Ruling (PM carry-over, UI-06 focus consistency): `.timeline-item:focus-visible` is `2px solid var(--focus)`, `outline-offset: 2px`, which is identical to the global `:focus-visible` in app.css:46, plus `z-index: 1` so the ring is not covered by a neighbour. Selected = border + 1px `--select` halo, which sits inside the ring's 2 px offset, so both show. Test asserts border `rgb(242, 181, 68)`, outline `rgb(138, 180, 255)`, 2px solid, and box-shadow amber at once · cost if wrong: if the global ring changes, this one must follow (comment left in the CSS).
  - Ruling: statusbar panels get `overflow: visible` (not auto) so button focus rings are not clipped inside the 28 px bar; `.panel` padding is `0 12px 8px` because the 36 px h2 now owns the top spacing · cost if wrong: a long project name or error in the status bar overflows the bar instead of scrolling (see question 1).
  - Owner Q1 honoured: only the empty h2 hidden; no status-bar extras.
- Needs outside OWNED: none
- Unblocks: 14f (reads `HEADER_WIDTH_PX`, shares timeline.css), 14h bar steps 1-3 (AppShell untouched), tester full e2e run.
- Deferred / known gaps:
  - AppShell.tsx not edited (no change needed; the grid is pure CSS).
  - Trim handle is hover/select only; keyboard-only users get no visible handle (trimming is pointer-only today). The plan's fallback (default opacity 0.35) is left to 14h usability.
  - UI-06 "1440x900" was measured at 1440 wide, ~805 high (screen cap), see rulings.
  - Not verified visually (no screenshot); verification is by computed style and box measurements.

## Unresolved questions
1. A long project name or error message in the 28 px status bar can overflow to the right with no scroll.
   - Khuyến nghị: leave as is for 14d; let ui-ux-designer decide in the 14h review whether to add ellipsis to `.project-status`/`.project-error` (those rules live in `features/project/project.css`, not owned here).
   - Hệ quả nếu chọn sai: a very long name could push the Export/About items off the bar; the UI stays usable otherwise.
   - Độ tin cậy: trung bình.
2. Transparent trim handles may be hard to discover for new users (AC-038).
   - Khuyến nghị: keep opacity 0 until hover/selected as the phase specifies; raise to 0.35 only if the 14h usability session shows people missing them.
   - Hệ quả nếu chọn sai: users fail to find trimming; fix is one CSS value.
   - Độ tin cậy: trung bình.

## Fix round 1 (review 14c+14d: M1, M2, L1, L2, L6, `--trim-handle` token)

Status: partial (one item needs a file outside OWNED: the `title` on the project name, see "Needs outside OWNED").

### Changes
- M1 `app.css`: `.app-shell` gets `grid-template-columns: minmax(0, 1fr)`; `.statusbar .panel` is `flex: 0 0 auto`; `.statusbar .panel.project` is `flex: 0 1 auto; min-width: 0`; `.statusbar .panel > span` is `min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap`. `overflow: visible` stays on the section. Root cause found by running: the first attempt (span rules only) still gave a 3235 px page overflow, because the single implicit grid column is `auto` and took the status text's max-content; `minmax(0, 1fr)` fixes that.
- M2 `timeline.css`: audio colour rule is now `:where(:has(.timeline-wave))` (0,2,0) so `.selected` / `[data-invalid]` (0,3,0) win by specificity, not source order. Added `.selected[data-invalid]` to the invalid rule (a dragged clip is selected). Tests: audio clip via real WAV import + drop on A1 (waveform canvas present), selected border, idle `--a-edge`, `data-invalid` on audio and video (border danger, outline none, also when selected).
- L1 `app.css`: `button[aria-pressed="true"]:not(:disabled):hover` (0,3,1) inside the hover media query keeps `--accent-soft` + `--accent-tx` (Snap, Ripple, 14b track flags). `:active` on a pressed toggle still shows `--s-press` (momentary), left as is.
- L2 `toolbar-groups.test.ts`: ids `z` (order 1), `m` (order 2) in one group.
- L6 `workspace-layout.spec.ts`: renamed `test_workspace_at_1440_wide_preview_panel_width_ge_half_window`, comment says height is clamped by the display (about 805 px).
- `design-tokens.test.ts`: `--trim-handle` added to REQUIRED_TOKENS (defined in tokens.css line 32).
- New `tests/e2e/app/statusbar-overflow.spec.ts` (107 lines); hover test added to `ui-controls-states.spec.ts`; M2 tests added to `workspace-layout.spec.ts` (175 lines).

### RED / mutant evidence
- M1 RED (before CSS): `statusbar-overflow` 2 failed. Unbroken 200-char name: `pageOverflowX` expected <= 0, received 871. Spaced name: lines expected 1, received 4. After the CSS fix: 2 passed.
- L1 RED: first version passed by accident (120 ms colour transition, the first computed read still held the old colour). Fixed with `emulateMedia({ reducedMotion: 'reduce' })`; then RED: `background-color` expected `rgba(242, 181, 68, 0.14)`, received `rgb(47, 44, 41)`. After the CSS fix: pass. The unpressed Ripple button is the control (hover gives `--s3`), so a no-hover environment cannot pass it vacuously.
- M2 is a guard, not RED (the old CSS was correct by source order). Mutant proof: moved the audio rule after the state rules in `timeline.css` (backup in scratchpad): on the old CSS 2 of 9 failed (selected: expected `rgb(242, 181, 68)`, got `rgb(82, 184, 146)`; invalid: expected `rgb(255, 162, 148)`, got the same green). With the `:where` fix the same mutant: 9 passed (order no longer matters). `timeline.css` restored, `shasum -c` OK.
- L2 mutant: scratch copy `.../scratchpad/fix-14cd/mut/` with `.sort((x, y) => x.id.localeCompare(y.id))` in `groupToolbarActions`; new test fails (expected `["z","m"]`, received `["m","z"]`, 3 passed 1 failed). The repo's `toolbar-registry.ts` sha256 `87c53ed9...` unchanged (`shasum -c` OK).

### Verification (after the last edit, except where noted)
- `npm run typecheck` rc 0 · `npm run lint` rc 0 (both re-run after the last edit)
- `npm run test:unit` rc 0: 224 files, 1866 tests passed
- `npm run e2e:locked -- tests/e2e/app tests/e2e/text tests/e2e/timeline` rc 0: 56 passed. After this run I only replaced two `as` casts in `statusbar-overflow.spec.ts`; that file re-run alone: 2 passed.
- Type-safety scan on the 6 changed/new TS files: 1 HIGH, which is the old `attrs: {}` literal in `ui-controls-states.spec.ts:36` (14a code, an empty object value, not a type); the 2 new `as` casts were removed.
- Not run: full e2e (tester), golden (no export code touched).

### Rulings
- Ruling: the error text in the status-bar test is a `<span class="project-error" role="alert">` appended by the test to the project section · because no e2e path produces an error of chosen length (`projectUi` has no test hook, `features/project` is not owned) · cost if wrong: the test proves the CSS, not the React wiring of `error`.
- Ruling: `:where()` around `:has()` instead of raising the state specificity · because it makes order irrelevant with a one-token change and keeps the `.timeline-row` prefix · cost if wrong: browsers without `:where` (Electron's Chromium has it) would lose the audio colour.
- Ruling: `.app-shell` single column `minmax(0, 1fr)` added (not in the PM brief) · because without it M1 cannot pass (3235 px overflow measured) · cost if wrong: none seen; the 1100 px no-overflow test still passes.
- Ruling: the 200-char name is set through the `renameProject` store hook, which does not enforce the dialog's 200-char cap · because it is the worst case anyway.

### Needs outside OWNED
- `title` with the full text on the project name: the element is in `src/renderer/features/project/index.tsx` (not owned; `AppShell.tsx` only renders `<ProjectPanel />`). Not bridged from AppShell. Proposed diff:
  ```
  -        <span className="project-status" data-testid="project-status">
  -          {name}
  -          {dirty ? ` — ${t('project.status.unsaved')}` : ''}
  -        </span>
  +        <span className="project-status" data-testid="project-status" title={`${name}${dirty ? ` — ${t('project.status.unsaved')}` : ''}`}>
  +          {name}
  +          {dirty ? ` — ${t('project.status.unsaved')}` : ''}
  +        </span>
  ```
  Same `title={error}` suggested for `.project-error`. Test to add with it: `statusbar-overflow.spec.ts` asserts `getByTestId('project-status')` has attribute `title` equal to its full text. Until then a truncated name has no hover reveal.

### Deferred
- L3/L4/L5/L7, trim-handle default opacity, errors out of the bar, zoom icons: out of scope per PM.

### Unresolved questions
1. Who applies the `title` diff in `features/project/index.tsx`?
   - Khuyến nghị: give it to the owner of the project feature (or 14h) together with the title test above; it is two lines.
   - Hệ quả nếu chọn sai: a cut name or error cannot be read in full from the bar.
   - Độ tin cậy: cao.

### Fix round 1b (M1 completion: `title` on the status text)

Status: completed. OWNED was extended by the PM to `src/renderer/features/project/index.tsx` and `tests/e2e/app/statusbar-overflow.spec.ts`; nothing else touched.

- `features/project/index.tsx` (63 lines): `.project-status` gets `title={statusText}` (name plus the "unsaved" suffix, computed once; the rendered text is the same string, so existing selectors see no change); `.project-error[role=alert]` gets `title={error}`; the autosave-failed span (also `.project-error`) gets a title with its message, for consistency.
- `statusbar-overflow.spec.ts` (142 lines), two tests added test-first:
  - `test_statusbar_cut_project_name_has_title_with_the_full_text`: 200-char unbroken name, `title` must equal the element's full text.
  - `test_statusbar_real_project_error_has_title_with_the_full_message`: drives the REAL error path. No test hook sets `projectUi.error`, but opening a non-project file (`this is not json`, in the app's `work` dir, open panel stubbed) through the toolbar "Mở" button makes the app render its own `.project-error[role=alert]` ("Tệp dự án bị hỏng hoặc không đọc được."). The message is a fixed catalogue text, so it is short: this test proves the title wiring on the real element, while the cut-off with a long error stays covered by the earlier span-based test.
- RED before the diff: both new tests failed on `title` (expected the full text / the message, received `""`); the alert itself was visible, so the failure is for the right reason. GREEN after the diff.
- Verification after the last edit: `npm run typecheck` rc 0 · `npm run lint` rc 0 · `npm run test:unit` rc 0, 224 files / 1866 tests · `npm run e2e:locked -- tests/e2e/app` rc 0, 24 passed. Extra check, since `project-status` is read by other specs: `npm run e2e:locked -- tests/e2e/project` rc 0, 18 passed.
- Ruling: status text rendered as one string (`statusText`) instead of two JSX children · because the title and the text must be the same string · cost if wrong: none (text content identical).
- The earlier "Needs outside OWNED" item is closed.
