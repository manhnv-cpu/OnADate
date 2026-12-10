## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, no errors)
- Lint: pass (`npm run lint`, no output)
- Build: not run (14c dev holds the out/ lock; brief forbids dist/e2e/gate:release)
- Tests: 1862/1862 unit (224 files, `npm run test:unit`, run by me; e2e not run per brief)
- Handoffs: none
- Plan tasks: 16/17, missing: 14b step 6 (shortcut hints in transport `title`, deferred by dev)

## Scope
- Files reviewed: src/renderer/app/icons.tsx, features/preview/{Transport.tsx,preview.css}, features/timeline/{TrackHeader.tsx,timeline.css}, i18n/number-format.ts, features/text/fields.tsx, features/effects/{EffectsInspector.tsx,inspector-section.tsx}, lib/use-modal-focus.ts, the 7 dialogs (About, Relink, Export, NewProject, Recovery, CloseGuard, StartScreen), and the unit/e2e tests named in the three dev reports.
- Base..Head: no git; change sets taken from the three fullstack-developer reports (t078/t079/t080). The previous version of `NumberField` was not available, so "unchanged vs before" is judged against the plan text (phase-14e step 4) only.
- Scanners: security scan on 15 files, 0 findings. Type-safety scan on 7 TS files, 0 findings.
- Mutants (scratch copy `scratchpad/m1`, sha256 of repo files verified unchanged afterwards): see 14e M1 and 14e checks.

## Critical
none

## High

### 14g H1. Focus trap leaks while an export is running (fieldset-disabled controls are counted as focusable)
- `src/renderer/lib/use-modal-focus.ts:9`: `'a[href], button:not([disabled]), input:not([disabled]), ...'`
- `src/renderer/features/export/ExportDialog.tsx:29` and `:38`: `<fieldset disabled={running}>` holding the radio inputs.
- Wrong: `:not([disabled])` tests the attribute on the element only. A radio inside `<fieldset disabled>` has no own `disabled` attribute, so it stays in `items`, but the browser cannot focus it (`.focus()` is a no-op). While `running`, `items` starts with these dead radios and ends with `export-start`, `export-close`.
  - Shift+Tab on `export-start` (the first really focusable element): `current` is not 0, so `atEdge` is false (line 78-79) and the browser's own order runs; with nothing earlier in the dialog the focus leaves the modal.
  - Tab on the last button: `atEdge` is true, `preventDefault()` runs, `items[0]` is a dead radio, `.focus()` does nothing, so Tab is swallowed and never wraps.
- Why it matters: UI-10 says Tab/Shift+Tab never leave the 7 dialogs. The e2e trap test for Export only presses keys at idle (`modal-focus-trap.spec.ts`, `expectFocusTrapped` before any export starts). Keyboard users during a long export lose the trap. Hidden elements (`display:none`, `hidden`) have the same hole.
- Evidence: from the HTML spec and the code; I could not run the browser (e2e forbidden), so this is reasoned, not observed. Confidence cao.
- Fix: build the ring with a runtime filter, e.g. `.filter((el) => !el.matches(':disabled') && el.getClientRects().length > 0)`, and add an e2e that starts an export (or mounts the dialog with `running`) and presses Shift+Tab / Tab (T1: the fixture shape that exposes it is "dialog with a disabled fieldset", which no test builds).

## Medium

### 14b M1. Plan step 6 not delivered: transport shortcut hints
- `src/renderer/features/preview/Transport.tsx:28`: `<button ... data-testid="preview-play" ... aria-label={...} aria-pressed={playing}` has no `title`; step buttons' `title` is the plain label.
- The phase asks for Space / left / right in the `title`. Dev flagged it (owner of `preview/locales/*.json` unclear). Task is open, not a defect in what shipped.

### 14g M1. The hook's behaviour has no unit test; opener restore is e2e-covered for 2 of 7 dialogs
- `tests/unit/renderer/lib/use-modal-focus.test.ts` covers only `nextFocusIndex`, a selector substring check and the source scan. `startSession` / `endSession` / `topmost` / `openerOf` run only in e2e. Restore-to-opener is tested for About and Export only; "opener removed from DOM" (`opener.isConnected` false, line 101), "dialog under another does not steal focus" (line 89) and "two sessions, the lower one closes first" (line 98-99) have no test either way (T5, policy not pinned). I could not mutate the hook meaningfully without running e2e, so there is no negative control for any of these branches.

### 14g M2. Nested export-overwrite alertdialog is not a trap of its own
- `ExportDialog.tsx:52`: `<div role="alertdialog" ...>` lives inside the export `<section>`, so `focusables(top.el)` includes the radios and checkbox behind it. Tab from "No" reaches background controls. Dev listed it as "not covered". Only `export-start` is `disabled` during the prompt. Low user impact, but the alertdialog is not announced as modal.

### 14e M1. Parse policy for bare/lone separators is not pinned (mutant survives)
- `src/renderer/i18n/number-format.ts:7`: `/^[+-]?(\d+[.,]?\d*|[.,]\d+)$/`
- Mutant A (scratch): regex `/^[+-]?\d+[.,]?\d*$/` (drops the `[.,]\d+` branch, so ".5" and ",5" become null): `number-format.test.ts` stays 7/7 green. The comment on line 6 promises bare ".5" / ",5". Also unpinned: "," and "-" (null), "1," (accepted as 1), "+1", "-.5", an inner space "1 5". A user in `vi` typing ",5" is a realistic input (T5, T1).
- Mutant B (comma not mapped to a point in line 20): red, 1 failed. So the comma path itself is guarded.

## Low

### 14g L1. Root element swapped while non-null leaves `session.el` stale
- `use-modal-focus.ts:110`: `if (el !== null && session.current === null) session.current = startSession(el, ...)`. If a dialog's root element is replaced by a different element (different tag/key) without passing through null, `session.el` still points at the detached node: `focusables()` is empty, Tab is swallowed by `preventDefault()`. None of the 7 dialogs does this today (each keeps one root), so latent. Compare `session.current.el !== el` and restart.

### 14g L2. StrictMode dev gap is real, and slightly wider than declared
- `src/renderer/main.tsx:20` wraps the app in `<StrictMode>`. Simulated unmount runs the unmount cleanup (`use-modal-focus.ts:117-119`), `endSession` sees focus inside `el` (`lost` true) and puts focus on the opener, then the re-run opens a new session with `opener = document.activeElement` and focuses the FIRST focusable, not the autoFocus child (line 89). In `npm run dev` Export and About open with focus on the wrong element and flicker. Production/e2e unaffected, so Low. A one-line dev note or a `session.autoFocused` memo would close it.

### 14g L3. Module-level `focusin` listener is never removed
- `use-modal-focus.ts:31-39`: registered once at import, capture phase. Lifetime is the page, no per-render growth. Costs: it keeps the last two focused elements alive (detached nodes can be retained), and under Vite HMR each re-eval adds another listener. Negligible; a note rather than a fix. The `keydown` listener is correct: added when `sessions.length === 1` (line 87), removed at 0 (line 96), unmount cleanup covered by the second layout effect.

### 14g L4. `onKeyDown` ignores `e.defaultPrevented`
- `use-modal-focus.ts:71`. A control inside a dialog that handles Tab itself and calls `preventDefault()` would be overridden. No such control exists today.

### 14g L5. Opener removed from the DOM: focus falls to `<body>`, no fallback
- `use-modal-focus.ts:101`: `opener.isConnected` guard works (no throw), but nothing else receives focus. Acceptable; say so in a test (see M1).

### 14e L1. `step` is now a dead prop on 12 call sites; `fields.tsx` at 191 lines
- `fields.tsx:123`: `step?: number` unused; callers (EffectsInspector.tsx:51-65, TextStyleFields.tsx:20,26, TextInspector.tsx:26-27, AudioInspector.tsx:32-36) still pass it. Dev and plan record the Q3 deferral, so no action now. The file is 9 lines under the 200 cap (V2): the next edit will need a split (move `useDraft`).
- Plan accepted loss of up/down stepping (`type=number` removed). Not re-checked in e2e by me.

### 14e L2. Locale switch mid-edit replaces the draft
- `fields.tsx:125`: `useDraft(formatNumber(value, getLocale()), ...)` compares the formatted string to `seen`; after a locale change the typed-but-uncommitted text is overwritten by the project value in the new format, while the pending timer still commits the old text (`parseNumber` accepts both separators), so the field settles at the typed value a moment later. Consistent in the end, a brief flash only. Switching language needs the Settings dialog (14h, modal), so hard to reach.

### 14e L3. `en` reading of "1,000" is 1
- By D4 (both separators accepted, no thousands). Accepted in the plan's Risk Assessment; the fields are small settings. Note only.

### 14b L1. Icon unit test only samples `pause` and `spk` for filled/stroked
- `icons.test.ts` `test_icons_transport_shapes_are_filled_and_line_icons_are_stroked`: removing `back` / `fwd` / `play` from `FILLED` (`icons.tsx:48`) keeps it green (T1). I did not run this mutant; it follows from reading the test. Loop over the four names.

### 14b L2. e2e hard-codes the token colour
- `ui-icons.spec.ts`: `toHaveCSS('color', 'rgb(242, 181, 68)')` duplicates `--deck-tx`; a token tweak breaks the test. Read the token instead.

### 14b L3. Flag label flips and `aria-pressed` is also set
- `TrackHeader.tsx:31`: `aria-label={t(active ? f.on : f.off ...)}` plus `aria-pressed={active}`. A screen reader says "Unmute track, pressed". If this pattern predates 14b, ignore.

## Tech debt
- `src/renderer/features/text/fields.tsx:123`: remove `step` from the 12 callers when Q3 is closed, or implement up/down. Split `useDraft` out (191 lines).
- `use-modal-focus.ts`: replace the selector-only ring with a "really focusable" predicate shared with any future focus code (14h SettingsDialog will call this hook).

## Declined to judge
- Whether `StartScreen` should be hidden while the recovery prompt shows (dev open question): product behaviour, the hook's z-index ordering copes either way.
- Whether the nested overwrite alertdialog needs its own trap: phase lists 7 dialogs; recorded as Medium M2 for the owner to rule.
- e2e results for 14b/14e/14g: taken from the dev reports (4+30, 5+40, 9+25+6+5); I did not run e2e (lock).
- Shortcut-hint wording and ownership of `preview/locales/*.json`.

## Positive observations
- 14b: `dangerouslySetInnerHTML` (`icons.tsx:65`) is fed only by `ICON_PATHS[name]`, a static `Record<IconName, string>`; all 6 `<Icon>` call sites pass literals or ternaries of literals (`Transport.tsx`, `TrackHeader.tsx` via typed `FLAGS`, `Toolbar.tsx:46` and `TimelineControls.tsx:15` pass typed `IconName`). No user input reaches it; an unknown name would give `__html: undefined` (empty), not injection. Svg is `aria-hidden="true"` and every host button has an `aria-label`. Filled (play, pause, back, fwd) vs stroked split is correct for the drawings. `.timeline-header .timeline-flag` specificity fix is justified in a comment.
- 14e: `parseNumber` correct on every edge I traced: "," null, "-" null, "1,2,3" null, "1.2,3" null, "  1,5 " 1.5, "+1", "-.5" -0.5, "1," 1, empty null (so empty never commits and blur snaps back to the project value, as the plan says). `Number.isFinite` guard is redundant but harmless. NumberField keeps Enter = flush, blur = flush + reset, `data-testid`s, clamp to `[min, max]`; no Escape handler was in the plan's list for this field (`LineField` has one), so nothing was dropped relative to the plan.
- 14g: stacking by computed z-index, "dialog opening under another does not steal focus", and the capture-phase opener tracker (solves autoFocus stealing focus before the effect) are sound; T-070 `MODAL_SELECTOR` is unchanged (`lib/modal-open-guard.ts:6`) and the hook adds no attributes, so the shortcut guard is unaffected. Scan test has a `>= 6` length guard (T4 answered).
- RED evidence in all three dev reports is plausible and specific (error text, expected/received values).
- Test names follow `test_[system]_[situation]_[expected]`; all new test files are under 200 lines (52, 42, 65, 64, 136).

## Recommended actions
1. 14g H1: make the ring "really focusable" (`:disabled` + visibility) and add an e2e that presses Tab/Shift+Tab with the export running.
2. 14g L1: restart the session when `ref.current` changes to a different non-null element.
3. 14e M1: add unit cases for ".5", ",5", "-", ",", "1,", "+1", "-.5" (mutant A dies).
4. 14b M1: PM assigns `preview/locales/*.json` (separate `*Title` keys) to 14c/14h or a follow-up so step 6 closes.
5. 14g M1: add unit/e2e for opener removed and for the lower dialog closing while the upper one stays open.
6. 14g M2 / L2: decide on the overwrite alertdialog trap; leave a dev-mode note on the StrictMode focus gap.

## Questions for the user
1. Should the export overwrite alertdialog (`ExportDialog.tsx:52`) trap focus by itself?
   - Khuyến nghị: yes, small follow-up in 14g area (ring = the alertdialog's own focusables while it shows).
   - Hệ quả nếu chọn sai: if left, Tab from "No" lands on background radios while the prompt is up; if done wrongly, the prompt could trap focus with no way out.
   - Độ tin cậy: trung bình (inferred from the DOM nesting, not observed in the app).
2. Is the 14g H1 fix required before UI-10 is signed off, given the plan's criterion is only the idle-dialog Tab test?
   - Khuyến nghị: fix before sign-off; it is one filter plus one e2e.
   - Hệ quả nếu chọn sai: UI-10 reads PASS while keyboard focus escapes the Export dialog during a running export.
   - Độ tin cậy: cao for the mechanism (HTML spec: fieldset-disabled controls are unfocusable and `:not([disabled])` does not exclude them); trung bình that it reproduces in Electron's Chromium without a run.
