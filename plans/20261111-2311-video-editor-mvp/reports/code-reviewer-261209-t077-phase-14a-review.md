## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean (pack scanner, 18 files, 0 findings)
- Typecheck: fail, not caused by this diff: `tests/unit/renderer/app/icons.test.ts(6,34)` and `(7,31)` and `tests/unit/renderer/lib/use-modal-focus.test.ts(4,52)` import `app/icons` and `lib/use-modal-focus`, which do not exist yet (14b / 14g RED tests from another agent). No error in any 14a file. PM evidence rc 0 was taken before those files appeared.
- Lint: pass (`npm run lint`, rc 0)
- Build: not run (instruction: no dist / out lock)
- Tests: 8/8 `design-tokens.test.ts` (run by me); unit 1839, e2e 164, golden 9 are the developer's numbers, not re-run
- Handoffs: none
- Plan tasks: 11/11 steps delivered per the diff; missing: `ui-ux-designer` review of the 4 dialog screenshots (phase Risk section; the developer lists it as deferred)

## Scope
- Files reviewed: `src/renderer/app/tokens.css`, `app.css`, `index.html`, `main.tsx`, 8 feature CSS files, `ExportProgress.tsx:27`, `ClipWaveform.tsx:48`, `create-main-window.ts:24`, `tests/unit/renderer/app/design-tokens.test.ts`, `tests/e2e/app/ui-theme-font.spec.ts`, `tests/e2e/subtitles/cue-list-editing.spec.ts:70-71`
- Base..Head: none (no git); change set taken from the developer report. Demo = `plans/.../design/refresh/editor-ui-refresh-demo.html` (not `design/refresh/` at repo root).

## Critical
none

## High

**H1. `prefers-reduced-motion` does not turn off the motion it targets (specificity, checklist 1; T2).**
`app.css:48-50`
```css
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { transition: none; animation: none; }
}
```
`*` has specificity 0,0,0 and a media query adds none. These rules are more specific and win regardless of order:
- `app.css:42` `button, input, select, textarea { transition: ... }` (0,0,1): the 120 ms colour transitions keep running.
- `app.css:46` `[role="dialog"][aria-modal="true"] { animation: dialog-in ... }` (0,2,0): the 180 ms pop-in keeps running.
- `media-bin.css:11` `.media-bin-progress-fill { transition: width ... }` (0,1,0): keeps running.

Requirement "reduced-motion: `transition: none; animation: none`" (phase Requirements) is therefore not met for the main cases. The unit test `test_appCss_reduced_motion_disables_transition_and_animation` only greps the block text, so it is green while behaviour is unchanged (same family as T2: a text guard, not a behaviour guard). The demo avoids this by naming the elements (`.dialog, .pbar i { transition: none }`, demo `:463-467`).
Fix: `transition: none !important; animation: none !important;` inside the media block (the usual exception for this rule), or list the same selectors. Add a test that fails on the current block, for example assert `!important` is present, or an e2e `page.emulateMedia({ reducedMotion: 'reduce' })` plus `getComputedStyle(dialog).animationName === 'none'`.

## Medium

**M1. Global invalid style is dead for text and number inputs (specificity).**
`app.css:37` `input[type='text'], input[type='number'], ... { border: 1px solid var(--line-strong); ... }` is (0,1,1); `app.css:39` `[aria-invalid='true'] { border-color: var(--danger); }` is (0,1,0) and loses. Today the only invalid input (`fields.tsx:98`) is red only because `text.css:24` `.tx-field input[aria-invalid='true']` re-declares it. The e2e at `cue-list-editing.spec.ts:70` passes through that rule, so it does not prove the global one. Any 14e inspector field with `aria-invalid` will not turn red. Fix: `input[aria-invalid='true'], select[aria-invalid='true'], textarea[aria-invalid='true'] { border-color: var(--danger); }`, or `:is(input, select, textarea)[aria-invalid='true']`.

**M2. Open item from the developer, confirmed with a number: no test pins the `--wave` read.**
`ClipWaveform.tsx:48` `ctx.fillStyle = getComputedStyle(el).getPropertyValue('--wave').trim();` If the property is empty, assigning `''` is ignored and the wave silently draws in the canvas default (black on `--a-body`, nearly invisible). Not a real risk while tokens.css is bundled; no unit or e2e test would notice a rename of `--wave` (T5). Low effort: one e2e assertion on the canvas pixel, or accept and keep as is.

## Low

- **L1. Hover overrides the pressed look.** `app.css:27` `button:not(:disabled):hover` (0,2,1) beats `app.css:34` `button[aria-pressed="true"]` (0,1,1); a hovered mute/solo/play toggle loses `--accent-soft` and keeps only the accent border and text. Same ordering exists in the demo (`.btn:not(:disabled):hover` 0,3,0 vs `.btn[aria-pressed]` 0,2,0), so it matches the design; flag for 14b. Fix if wanted: `button[aria-pressed="true"]:not(:disabled):hover` with the same background.
- **L2. `alertdialog` does not animate** (`RecoveryPrompt.tsx:14`, `CloseGuardDialog.tsx:11` vs selector `app.css:46`). Matches the phase text; the developer asked this. Khuyến nghị below.
- **L3. Colour-literal test only catches hex and `rgb(a)`** (`design-tokens.test.ts:23` `COLOUR_LITERAL`). Named colours, `hsl()`, `color-mix()` pass. I scanned the CSS with a wider pattern: 0 hits, so no current gap.
- **L4. Contrast list in the test omits pairs that exist in the UI** (all computed, all pass): `--tx3`/`--s3` 4.97 (hover background, the lowest in the set), `--item-tx` on `--v-body`/`--a-body`/`--t-body`/`--s-body` 8.64 / 8.71 / 8.88 / 9.57, `--deck-tx2`/`--deck-bg` 6.95, `--on-primary` on hover / press 11.27 / 7.92, `--accent-tx` on the pressed background 7.0 over `--s1`, 6.35 over `--s2`. Adding `--tx3`/`--s3` and the clip pairs would stop a future token edit from dropping below 4.5 unseen.
- **L5. Default button border `--line` on `--s1` is 1.22:1** (not tested, not claimed). WCAG 1.4.11 does not require it when the label identifies the control; noting it because `.btn-ghost` and icon buttons (14b) are borderless with no fill, so their boundary relies on the hover fill and the label. Fine for 14a.

## Tech debt
- `app.css:20` global `button { padding; border; background }` carries the whole default look; any 14b/14c button that wants the demo's 28 px height must add a class. Not a defect now.
- `main.tsx:13:78` `project as ProjectV1`: type-safety scanner hit, pre-existing and not in the 14a change; dropped.

## Declined to judge
- Visual fit of the four dialogs against `design/refresh/screenshots/*-dark.png`: needs screenshots; assigned to `ui-ux-designer` in the phase.
- Golden / e2e results and `gate:release`: not re-run (out lock held by other agents); developer numbers used as given.
- `.preview-stage` radius `--r-md` 7 px (old value unknown, no git): UI-11 pixel claim covers the golden harness, which does not render this DOM box. Not judged.

## Positive observations
- Focus items, checked and clean:
  - Token set and values: all 60 names of the Interfaces list present; every value identical to the demo (script diff of tokens.css vs demo `:19-30` and `:34-52`: 0 differences; only extra token is `--trim-handle`, documented in the file). Radii 5/7/12/16, durations 120/180, `--gutter 8px`, `--bg #121110` and `--video-black #000000` equal the phase and T-075.
  - Contrast, computed from tokens.css with the WCAG formula (my own script, not the test's): text pairs all at or above 4.5 (lowest `--tx3`/`--s2` 5.61, `--tx3`/`--s3` 4.97, `--danger`/`--danger-bg` 7.79, `--ok`/`--ok-bg` 7.47, `--warn`/`--warn-bg` 9.57, `--on-primary`/`--primary` 9.78, `--accent-tx`/`--s1` 9.40, `--deck-tx`/`--deck-bg` 10.60). UI pairs: `--line-strong`/`--s1` 3.16, `--line-strong`/`--bg` 3.46, `--focus`/`--s1` 8.24, `--playhead`/`--bg` 6.16, `--accent-line`/`--s1` 3.45. Nothing under the 4.5 / 3 thresholds. The known weak pair `--line-strong`/`--s2` 2.88 only matters if an input sits on an `--s2` surface: `rg` shows `--s2` backgrounds only on `.relink-item` and `.media-bin-item`, neither contains an input, select or textarea (checked).
  - `button[aria-pressed="true"]` is correct: `TimelineItemView.tsx:55-57` is `role="button"` on a div, `TrackHeader.tsx:23` and `Transport.tsx:27` are real buttons; clips are not recoloured.
  - Dialog animation scope: 5 dialog sites match (`export`, `relink`, `project` new, `about`, start screen); 2 `alertdialog` do not (L2). The animation is on the section, not on the fixed overlay, so the scrim and `position: fixed` layout are not affected.
  - `:focus-visible` (`app.css:40-41`) agrees with `.timeline-item:focus-visible` (`timeline.css:23`, same colour and width); inputs use a 1 px offset as the phase says.
  - `--video-black #000000` on `.preview-stage` and `.preview-canvas` (`preview.css:2-3`): unchanged black, so the screenInk and golden paths see the same pixels. No other consumer of `--stage-surround` yet (14d).
  - The vacuous-pass trap is fixed and confirmed: the test reads CSS with `node:fs` (not `?raw`, which vitest returns empty); `expect(others.length).toBeGreaterThanOrEqual(9)` guards the empty collection (T4); `pair()` throws if a token is missing or not hex, so a rename cannot pass silently. The developer's RED run (8 failed before the work, 73 offending lines listed) is in their report; I did not repeat the negative control (no git, shared tree), and the 8/8 I ran today is green on the current code.
  - E2E font test reads the toolbar button before and after the bundled fonts load (`document.fonts` poll), so it can fail: the developer shows the red run with the old font line restored.
  - `create-main-window.ts:24` `#121110` equals `--bg`; `ExportProgress.tsx:27` keeps `data-testid="export-done"`; `cue-list-editing.spec.ts:70-71` `rgb(255, 162, 148)` = `--danger #FFA294`.

## Recommended actions
1. Fix H1 before 14b starts (it is one line plus one test): `!important` in the reduced-motion block, and a test that goes red on the current block.
2. Fix M1 (one selector change) so 14e inherits a working invalid state; add a unit or e2e case that uses an input without the `.tx-field` rule.
3. Optional: L1 for 14b; extend the contrast list (L4).
4. Typecheck rc 2 comes from the 14b/14g RED tests; re-run `npm run typecheck` once those phases land, as the gate for 14a is "exit 0".

## Questions for the user
1. Should `alertdialog` (recovery, close guard) also get the 180 ms pop-in?
   - Khuyến nghị: yes, extend the selector to `[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]`; they are the same visual family and the design shows all dialogs identical. It is optional for 14a.
   - Hệ quả nếu chọn sai: two of seven dialogs appear without the animation; visual only.
   - Độ tin cậy: trung bình (phase text names only `[role="dialog"]`; no design file states it for alertdialog).
2. Keep `opacity: 0.45` on a disabled `.btn-pri` (developer's question 1)?
   - Khuyến nghị: keep for 14a (`toolbar-busy.spec.ts:44` requires it), decide in 14c when the primary button is placed.
   - Hệ quả nếu chọn sai: a dimmed amber button instead of the demo's flat grey; one rule in 14c.
   - Độ tin cậy: cao (cited: phase Requirements and `toolbar-busy.spec.ts:44`).
