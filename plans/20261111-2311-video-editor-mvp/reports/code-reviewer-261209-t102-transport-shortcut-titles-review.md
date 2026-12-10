## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (pack scanner, 5 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, tsc node + web, no output, exit 0)
- Lint: pass (`npm run lint`, eslint ., no output)
- Build: not run (not asked; typecheck covers the diff)
- Tests: 26/26 (vitest on transport-shortcut-titles.test.ts + i18n.test.ts + transport-model.test.ts). Full unit and e2e not run by me (brief forbids e2e; dev reports unit 1981 and e2e preview 18)
- Handoffs: none
- Plan tasks: step 6 of phase-14b 1/1 done, missing: none (checkbox at phase-14b line 52 still `[ ]`; `project-manager` to tick it)

## Scope
- Files reviewed: src/renderer/features/preview/Transport.tsx; src/renderer/features/preview/locales/{vi,en}.json; tests/unit/renderer/preview/transport-shortcut-titles.test.ts (new); tests/e2e/preview/transport-shortcut-titles.spec.ts (new); neighbours read: use-transport-keys.ts, transport-model.ts, tests/e2e/project/project-helpers.ts (`relaunch`), tests/e2e/support/launch-app.ts, tests/e2e/timeline/timeline-helpers.ts (`dispose`), docs/design-guidelines.md, phase-14b plan, dev report.
- Base..Head: working tree vs HEAD (`git diff`, plus `git ls-files --others --exclude-standard`). The working tree also holds many unrelated changes (phase 09a, 10-13, etc.); only T-102 files were judged. In `use-transport-keys.ts` the diff adds an `isModalOpen()` guard that is not part of T-102; not judged here.

## Checks asked for
1. Shortcut symbols match `use-transport-keys.ts` / `transport-model.ts`: yes. `resolveTransportKey` maps `' '` to toggle (`transport-model.ts:40`), `ArrowLeft` to stepBack (`:41`), `ArrowRight` to stepForward (`:42`). Titles say Space, ←, →. Format `Label (key)` matches `Toolbar.tsx` (`${label} (${action.shortcut})`) and its English key names (`shortcut: 'Delete'`), so "Space" untranslated in vi is consistent.
2. aria-labels unchanged: yes. The diff keeps `aria-label={t('preview.stepBack')}`, `aria-label={t(playing ? 'preview.pause' : 'preview.play')}`, `aria-label={t('preview.stepForward')}`; the old keys keep their values (locale diff only adds 4 keys). Accessible name comes from aria-label, so `getByRole('button', { name })` locators are unaffected.
3. Tests can fail: partly by design, see Low-1. Reverted title in the component (e.g. `title={t('preview.stepBack')}`): unit does NOT catch it; e2e does (`toHaveAttribute('title', 'Lùi một khung (←)')`). Swapped play/pause title: unit does NOT catch it; e2e does (title asserted before the click as Play and after the click as Pause, `spec.ts:30-38`). Locale value edited or key deleted: unit catches (`toEqual` on all 4 keys, both locales, non-vacuous). Aria key value changed: unit catches. Dev's RED evidence (unit and e2e failing on unchanged code) is consistent with the assertions; I did not re-run it (e2e forbidden, no worktree outside scratchpad).
4. e2e en relaunch cleanup: ok. Same pattern as `timeline-controls-layout.spec.ts:27-29`. The saved `locale: 'en'` lives only in the throwaway userData dir; `relaunch` (`project-helpers.ts:10-15`) deletes its own temp dirs and reuses the first run's dirs; `afterEach` `dispose(launched)` then removes them. If relaunch throws, `launched` still points at the closed first app and `dispose` swallows the already-gone error.
5. Title-based locators: none broken. `rg "getByTitle|\[title"` over tests and src: 0 hits on transport buttons; only the new spec reads `title`. Existing `transport.spec.ts` / `still-frame.spec.ts` use `data-testid`.
6. design-guidelines: see Low-2.

## Critical
none

## High
none

## Medium
none

## Low
1. T2 shape, tests/unit/renderer/preview/transport-shortcut-titles.test.ts:19-27. The unit test reads `catalog[locale]['preview.playTitle']` etc. and never renders `Transport.tsx`, so the wiring (`title={t(playing ? 'preview.pauseTitle' : 'preview.playTitle')}`, `Transport.tsx:28`) is guarded only by the e2e. The dev's reason (vitest env is node, `useSyncExternalStore` without server snapshot) is credible. Accept; the e2e covers both mutations above and CI runs `npm run test:e2e` (`.github/workflows/ci-verify.yml:64`). Optional: a cheap source-text assertion is not worth it (brittle).
2. Doc drift, docs/design-guidelines.md:162: "Keyboard shortcuts shown in tooltips are those in each action's `shortcut` field". Transport tooltips now come from `preview.*Title` locale keys, not an action field. Line 95 (`.btn-ico` ... `Toolbar.tsx` sets title) is still true. Fix: add "; the transport buttons use `preview.playTitle/pauseTitle/stepBackTitle/stepForwardTitle`". Docs owner: `docs-manager`.
3. Plan text stale, phase-14b line 46: "`title` kèm phím tắt đã có (Space, ←, →; T-067 §4)". Before this change play had no `title` and the step buttons had the plain label, so "đã có" was wrong. `project-manager` to reword and tick line 52 (step 6) when updating.

## Tech debt
- Shortcut text is hard-coded in 2 locale files while the real binding is in `transport-model.ts:40-42`; if keys are rebound, titles drift silently. The unit test pins both sides today (key map plus literal texts), so the drift would show as a test edit, not a silent bug. No action now (YAGNI).

## Declined to judge
- The `isModalOpen()` guard added to `use-transport-keys.ts` (other task): titles still say "(Space)" while a modal is open, which is correct for the shortcut's normal state.
- Whether `title` tooltips appear on disabled buttons (browser behaviour; `disabled={empty}`): not specified in plan.

## Positive observations
- Separate `*Title` keys keep accessible names plain; aria values asserted in both unit and e2e.
- e2e checks pre- and post-click state of the play button, which is what makes the swap mutation detectable.
- New files are small (Transport.tsx 51 lines); scanners clean.
- review-lessons: T1 n/a, T2 see Low-1, T3 ok (e2e job and unit job exist in CI), T4 ok (fixed non-empty maps), T5 n/a, T6 ok (plain `for` loop, no `it.each`), V3: the two new test files are untracked, so they must be `git add`ed before commit (dependency of the diff).

## Recommended actions
1. Commit the 2 new test files together with the 3 modified files (untracked today).
2. Add the one-line note to design-guidelines.md:162 (Low-2).
3. `project-manager`: tick phase-14b step 6 and reword plan line 46 (Low-3).

## Questions for the user
1. Should the unit test also guard the component wiring, e.g. by splitting the title selection into a pure function `transportTitleKey(playing)` in `transport-model.ts` and testing it (catches a swapped play/pause without Electron)?
   - Khuyến nghị: no for now; the e2e already catches it and CI runs it.
   - Hệ quả nếu chọn sai: a swapped title would only be caught by the slower e2e job instead of the unit run; cost is a later refactor.
   - Độ tin cậy: trung bình (I did not run the e2e; judged by reading the assertions).
