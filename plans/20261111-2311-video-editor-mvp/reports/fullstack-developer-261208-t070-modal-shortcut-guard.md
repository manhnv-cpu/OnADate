## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261208-t070-modal-shortcut-guard.md
- Phase: T-070 modal shortcut guard (finding M-1, option A) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-070 guard module: done · 3 hooks wired: done · unit test: done · e2e: done
- Files changed (all within OWNED: yes; no git here, list from my own edits):
  - NEW src/renderer/lib/modal-open-guard.ts (16 lines)
  - src/renderer/features/timeline/use-timeline-keys.ts (+2/-1)
  - src/renderer/features/preview/use-transport-keys.ts (+2/-1)
  - src/renderer/features/project/use-project-shortcuts.ts (+2/-2)
  - NEW tests/unit/renderer/lib/modal-open-guard.test.ts
  - NEW tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts (about 150 lines)
  - Not touched: timeline-keymap.ts (pure mapping, guard lives in the hooks), use-timeline-drag.ts
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 216 files / 1782 passed, 0 failed · Lint: `npm run lint` exit 0 · Type-safety scan of the 6 changed/new TS files: 0 findings
- e2e: `npm run e2e:locked -- tests/e2e/shortcuts tests/e2e/timeline tests/e2e/project tests/e2e/preview tests/e2e/relink tests/e2e/about tests/e2e/export tests/e2e/effects tests/e2e/audio` exit 0, 70 passed (incl. the 4 new). `npm run gate:release` (run last) exit 0, last line `no test hooks in .../out`.
- RED evidence: unit: `modal-open-guard.test.ts` failed to import the missing module (typecheck: TS2307 Cannot find module). e2e (before the hooks were guarded): 3 failed (about, export, relink), start-screen test passed. Excerpt: expected clips `[...05, ...06]` and `selection {clip ...05}`, received `clips [...06]`, `selection null` (Delete removed the selected clip behind the dialog). After the guard: 4 passed.
- Contract: `isModalOpen(root = document): boolean` and `MODAL_SELECTOR = '[aria-modal="true"]:not(.project-start)'` in src/renderer/lib/modal-open-guard.ts. No dialog file changed; all 7 dialogs already carry `aria-modal="true"` (rg-verified: About, Export (+ its overwrite alertdialog), Relink, NewProject, CloseGuard, Recovery, StartScreen).
- Rulings:
  - Guard reads the DOM (suggested design) · because dialogs already set aria-modal, zero registration, zero dialog edits · cost if wrong: a future dialog without aria-modal is not guarded (new dialogs must set it; e2e would not catch that automatically).
  - New dir `src/renderer/lib/` · because no shared util dir exists in src/renderer (only app/, state/, i18n/) · cost if wrong: move one file + 3 imports.
  - `.project-start` is excluded from the selector · because StartScreen is `role=dialog aria-modal` but offers only New/Open, and Cmd+N/O worked there before; blocking it would be a regression. Covered by e2e `test_shortcuts_start_screen_cmd_n_still_opens_the_new_project_dialog` · cost if wrong: guard has a class-name coupling to StartScreen; if that class is renamed the start screen would block Cmd+N/O (the e2e test fails, so it is caught).
  - Guard sits in the 3 hooks, before `preventDefault`, not in the pure keymap · because the keymap is DOM-free and unit tested; skipping `preventDefault` leaves native text-field behaviour inside dialogs untouched · cost if wrong: none found.
  - `use-timeline-drag.ts` NOT changed · its capture-phase Escape listener exists only during a pointer drag (pointer held down), when no modal can be opened by the user; Escape inside a dialog is untouched. Edge: a dialog opened mid-drag by a native menu event would have Escape cancel the drag first; judged out of scope.
  - No hook unit tests added · none exist for these hooks and the unit env is `node` (no jsdom, no new deps); behaviour is proven in real Electron by e2e. The guard unit test uses a fake root, so it checks the selector and the boolean, not real DOM matching; real matching is covered by e2e.
  - Added a Cmd+Shift+S/ArrowLeft/Right/Cmd+N/O/S probe list beyond what was asked (all 4 hooks); e2e asserts no native open/save panel was requested (counting stub) and no second aria-modal appeared.
- Needs outside OWNED: none
- Unblocks: closes M-1 of code-reviewer-261208-t068-phase-13a-review; the 13a re-review can drop M-1
- Deferred / known gaps:
  - Space key with focus on a dialog button is not probed in e2e (Space would legitimately "click" that button).
  - NewProjectDialog / CloseGuardDialog / RecoveryPrompt are guarded by the same selector but have no dedicated e2e case (About, Export, Relink only, as requested).
  - Autopilot/other dev is editing src/renderer/features/about/**; not touched, not re-verified beyond the green runs above.

## Unresolved questions
- Should a dialog that is not aria-modal ever be added, how do we enforce it? Khuyến nghị: add a lint/source-scan test later that fails if a `role="dialog"` lacks `aria-modal` (small, in tests/unit). Hệ quả nếu chọn sai: a new dialog silently lets shortcuts through. Độ tin cậy: cao.
- Rename of the `.project-start` class. Khuyến nghị: keep the e2e start-screen test as the tripwire; or ask the project owner to add `data-modal-guard="ignore"` to StartScreen later. Hệ quả nếu chọn sai: Cmd+N/O dead on the start screen. Độ tin cậy: trung bình.

## Fix round 1 (2026-12-08)
Scope: review `code-reviewer-261208-t070-review.md` M-1, M-2, L-1, L-4 and questions 1-2 (PM rulings). No production file changed (guard and 3 hooks as before).

### Files (all within OWNED)
- `tests/unit/renderer/lib/modal-open-guard.test.ts` (78 lines, rewritten): exact `MODAL_SELECTOR` string; class the selector excludes (read from the selector) must be on `StartScreen.tsx` with `aria-modal="true"`; per hook (3, `it.each`): imports the guard, `if (isModalOpen()...) return;`, call index < first `preventDefault` (comments stripped first).
- NEW `tests/unit/renderer/lib/modal-dialogs-declare-aria-modal.test.ts` (84 lines): `role="dialog"|"alertdialog"` scan over `src/renderer/**/*.tsx`. Tag = previous `<` to first `>` not preceded by `=`; literal `aria-modal="true"`; modals >= 7 and tags >= 8 (non-vacuous); ALLOWLIST `ExportDialog.tsx` + `data-testid="export-overwrite"`, with a test that the entry still exists, is `alertdialog`, and sits after the Export dialog's aria-modal. 2 detector tests (`=>` in tag, `aria-modal={false}`/missing). Blind spots stated in the file header (`<dialog>`, `role={expr}`, dialogs outside renderer, always-mounted hidden dialog, role text in strings/comments).
- NEW `tests/unit/renderer/lib/renderer-sources.ts` (14 lines): Vite raw glob of `src/renderer/**/*.{ts,tsx}`. Needed because `tests/unit/renderer` is typechecked with browser typings only (first attempt with `node:fs` failed `tsc`, TS2305/TS2591); no new dep, no shim.
- `tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts` (167 lines): L-1 each modal has `prepare()` (`prepareScene` / `reopenWithMissingMedia`) returning clip A id, no name branching, unused `scene` gone. L-4 new `test_shortcuts_start_screen_cmd_o_still_asks_for_the_native_open_panel` (counting stub, `expect.poll(...).toBe(1)`, start screen still visible).
- Not touched: `ExportDialog.tsx`, any dialog, `src/main/**`, `src/shared/**`. `find src tests -newer` shows only the 4 owned test files changed this round.

### Mutant proof (scratch copy `.../scratchpad/t070-fix1/base`, script `.../t070-fix1/mutants.sh`, output `.../t070-fix1/mutants2.out`)
Unit run `npx vitest run --project unit tests/unit/renderer/lib`: baseline 12 passed. Each mutant on the copy:
| Mutant | Result |
|---|---|
| selector + `, [role="dialog"]` (the reviewer's survivor) | RED, 1 failed (exact-string test) |
| `:not(.project-start)` dropped | RED, 2 failed |
| StartScreen class renamed | RED, 1 failed |
| `isModalOpen()` line removed from use-timeline-keys / use-transport-keys / use-project-shortcuts | RED each, 1 failed |
| guard moved after `preventDefault` (timeline) | RED, 1 failed |
| new `<div role="dialog">` without aria-modal | RED, 1 failed |
| allowlist marker renamed (stale entry) | RED, 2 failed |
| Relink `aria-modal={false}` | RED, 2 failed |
| baseline again | 12 passed |
Real tree: sha256 over `find src tests -type f` before and after = `7cd58fe80d8ec018142d63dab322698e6d2c97b7dc476dbc623644a97c37c69e`, `cmp` printed REAL_TREE_UNCHANGED.
These tests are guards over existing behaviour, so on the real tree they were green on first run (12 passed); their RED is the mutant table. Cmd+O e2e: not mutant-tested (needs a scratch Electron build); its failure path is the guard swallowing Cmd+O, which makes the poll time out.

### Verification (after the last edit)
- `npm run typecheck` exit 0
- `npm run lint` exit 0
- `npm run test:unit` exit 0, 217 files / 1791 passed, 0 failed
- `npm run e2e:locked -- tests/e2e/shortcuts` exit 0, 5 passed
- `npm run gate:release` (last) exit 0, `no test hooks in .../out`

### Rulings
- Wiring check reads source text, not behaviour · because the unit env is `node` and hooks need `window`; precedent `log-meta-carries-codes-only.test.ts` · cost if wrong: a reshaped hook (e.g. guard in a helper) needs the regex touched.
- Raw glob instead of `node:fs` · because `tsconfig.web.json` has no Node types · cost if wrong: none.
- Allowlist (not editing `ExportDialog.tsx`) · PM ruling.

### Unresolved questions
- Focus trap and focus restore (13a L-6). Khuyến nghị: T-071 as already ruled. Hệ quả nếu chọn sai: Tab then Enter can still hit buttons behind a dialog. Độ tin cậy: cao.
- Class coupling `.project-start`. Khuyến nghị: later `data-modal-guard="ignore"` on StartScreen (outside OWNED). Hệ quả nếu chọn sai: tripwire test fails loudly on rename, so low risk. Độ tin cậy: trung bình.
