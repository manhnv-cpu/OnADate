## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (diff-only re-review of fix round 1; no credentials, URLs or env reads in the 10 files; scanner not re-run, files are CSS/TSX/tests with no input or network paths)
- Typecheck: pass (`npm run typecheck`, rc 0, run by me)
- Lint: pass (`npm run lint`, rc 0, run by me)
- Build: not run (not asked; `out/` lock held by tester)
- Tests: 24/24 (`npx vitest run` on design-tokens 9, timeline-view-model 10, fade-marker-actions 5). e2e / perf / golden: not run (forbidden); dev numbers (e2e 55, perf 4, unit 1878) unverified by me
- Handoffs: none
- Plan tasks: 8/8 for fix round 1 items 1-8 (H1, Q1, M1-M3, L3 closed, see below); regression `tests/e2e/effects` + `tests/e2e/audio` was run by the dev (55 passed) but I did not re-run it

## Scope
- Files reviewed: src/renderer/features/timeline/{FadeMarkers.tsx, fade-marker-actions.ts, timeline-view-model.ts, TimelineItemView.tsx, timeline.css}, src/renderer/app/tokens.css, tests/unit/renderer/app/design-tokens.test.ts, tests/unit/renderer/timeline/{timeline-view-model.test.ts, fade-marker-actions.test.ts}, tests/e2e/timeline/fade-markers.spec.ts, tests/perf/project-scale-fades.spec.ts. Context read: use-timeline-keys.ts, timeline-keymap.ts, use-transport-keys.ts, use-project-shortcuts.ts, EffectsInspector.tsx.
- Base..Head: not a git repo; compared against my earlier report and the dev's "Fix round 1".
- Repo untouched by me. Mutants only on copies in `scratchpad/rereview-14f/c/` (src+tests copy, `node_modules` symlinked); `orig-actions.ts` and `orig-vm.ts` there are the pristine copies, `cmp` clean after every mutant. No rm used.

## Closure of the earlier findings
| Earlier | State | Evidence |
|---|---|---|
| H1 keyboard Enter/Space on X | closed | guard `TimelineItemView.tsx:39` plus marker `onKeyDown` (`FadeMarkers.tsx:53`); e2e Enter and Space cases at `fade-markers.spec.ts:85-100` check A selected, B not, field focused. Not executed by me. See N1 for a side effect |
| Q1 audio-track crossfade | closed | `timeline-view-model.ts:47` `crossfade && kind === 'video'`; mutant (drop the `kind` test) turns `test_viewModel_crossfade_record_on_audio_track_sets_no_crossfadeIn` RED (1 failed, 9 passed) |
| M1 label seconds | closed for vi | `fade-markers.spec.ts:73` exact `'Chồng mờ 0,5 giây với clip trước...'` string with a 0.5 s crossfade; raw `/1e6` would give "0.5". en wiring still unpinned (declared by dev; Low, see L-A) |
| M2 `focusCrossfadeOf` | closed with two residual test gaps | N2 below; late-mount, never-mount (20 looks, 0 queued), pointerdown, focusin, second-call-cancels all pass |
| M3 12 px / wedge pointer | closed | CSS `min-width: 12px` (`timeline.css:51`) and `pointer-events: none` (`:43`) are the only sources now; two new e2e cases; dev's CSS mutant run recorded 2 failed / 6 passed (`t083/mutant-css-e2e.txt`) |
| L3 zero audio fadeIn | closed | mutant `clip.fadeInUs >= 0` turns `..._zero_fade_in_has_no_audioFadeInUs` RED (1 failed, 9 passed) |
| Tech debt: 5 unused tokens | closed | `rg` finds none of `--lane-alt --primary-hi --glow --stage-surround --deck-tx2` in src/ or tests/; tokens.css 31 lines; new test pins it |

## Critical
none

## High
none

## Medium
**N1. The marker's blanket `onKeyDown stopPropagation` swallows every global shortcut while the X has focus (new, caused by the fix).**
- `FadeMarkers.tsx:53`: `onKeyDown={(e) => e.stopPropagation()}`. In React 19 a synthetic `stopPropagation` also stops the native event at the root, so the `window` listeners never see it: `use-timeline-keys.ts:22` (Cmd+Z, Cmd+Shift+Z, S split, Delete/Backspace), `use-project-shortcuts.ts:16` (Cmd+N/O/S/Shift+S), `use-transport-keys.ts:28`. A user who Tabs to the X and presses Cmd+S or Cmd+Z gets nothing; before the fix those keys reached `window` (`isEditableTarget` treats a button as non-editable, `timeline-keymap.ts:14`; transport already skips buttons by `onButton`). Other buttons in the app do not swallow keys.
- The handler is also redundant for H1: the guard at `TimelineItemView.tsx:39` (`if (e.target !== e.currentTarget) return;`) already stops the clip from taking the marker's Enter/Space. With the guard alone the button keeps its native Enter/Space activation and every other key bubbles.
- Basis: code reading plus React 17+ delegation semantics; not executed (no jsdom in the repo, e2e forbidden). Confidence: medium-high.
- Fix: delete line 53 (guard is enough) and update the comment; or narrow it to `if (e.key === 'Enter' || e.key === ' ') e.stopPropagation()`. Add an e2e case: Tab to the marker, press Cmd+Z (or S), assert the undo / split happened, or assert it is not swallowed.

**N2. Two properties of `focusCrossfadeOf` are unguarded: listener removal, and the `true` capture flag.**
- Mutant A on a copy: delete both `removeEventListener(...)` lines of `fade-marker-actions.ts:21-22` (listener leak after every use). Result: 5/5 still pass.
- Mutant B: `addEventListener(..., stop, true)` changed to `stop` (non-capture). Result: 5/5 still pass. The fake document in `fade-marker-actions.test.ts:30-37` ignores the third argument and never counts live listeners, so it cannot see either. Non-capture would miss pointerdowns that a child stops (the trim handles stop propagation, `TimelineItemView.tsx:35`).
- The code is correct today. This is a test gap (T2), not a defect.
- Fix: make the fake record `(type, fn, capture)` and assert (a) 0 live listeners after found / 20-frame give-up / cancel, (b) both registered with `capture === true`.
- Mutants F (drop `cancelPoll?.()`) and G (drop `cancelAnimationFrame`) are killed (1 and 3 failures).

## Low
- **L-A. en label has no runtime guard.** Dev ruling stands (catalog + `formatNumber` tests). Residual risk: an en-only wiring typo. Accept.
- **L-B. Perf scene does not assert the 20 X markers are drawn.** `project-scale-fades.spec.ts:73` checks only the 2 wedges on the first clip, while the header says "20 X markers". If `activeCrossfadesByTo` judged those overlaps stale, the scene would silently measure less. Cheap check: scroll one crossfade clip into view or count `crossfade-marker` via a store hook. Does not change the verdict.
- **L-C. Token guard is a prefix match.** `design-tokens.test.ts:98` `text.includes(\`var(${name}\`)` treats `var(--tx2)` as a use of `--tx`. I computed exact vs prefix counts for all 22 tokens by script: every token has at least 1 exact use (`--wave` is the allow-listed one with none), so nothing is hidden today. Tighten with `new RegExp(\`var\\(${name}[,)\\s]\`)` if you want it to stay honest. The `--wave` allow-list is not checked for staleness (if `ClipWaveform.tsx:48` stops reading it, the token stays dead); fine at this size.
- **L-D. Unit survivor on the fadeOut side.** Mutant `clip.fadeOutUs >= 0` passes the unit file (10/10); the e2e `fade-markers.spec.ts:56` (`.timeline-fade.out` count 0) guards it, so the class is covered, one layer up.
- **L-E (carried).** Nested `<button>` inside `role="button"` clip (L4 earlier, dictated by plan) and L2 (wedge under 2 frames) stay out of scope per PM.

## Answers to the focus points
1. **`e.target !== e.currentTarget` guard.** Safe. Enter/Space on the clip itself: `target === currentTarget`, handler runs as before. The only focusable descendant is the X (`<span>` trim handles, thumbnails, canvas and the label have no `tabIndex`), so no other child can be a keydown target. Delete/S/arrows/Cmd+Z are `window` listeners and never depended on the item handler; the guard does not touch them. The only keyboard regression is N1, and it comes from the marker's stopPropagation, not from the guard.
   - Khuyến nghị: keep the guard, drop or narrow the marker `onKeyDown` (N1).
   - Hệ quả nếu chọn sai: keeping the blanket stop leaves Cmd+S / Cmd+Z / Delete dead while the X holds focus.
   - Độ tin cậy: trung bình-cao (code paths cited; not executed).
2. **Cancel listeners.** Removed on every exit: found (`stop()` before `focus()`), 20-frame cap (`stop()`), new call (`cancelPoll?.()`), pointerdown, focusin. `field.focus()` runs after removal, so its own focusin cannot cancel. The selection call (`:16`) runs before the listeners are added (`:34-35`), so the synchronous select cannot trip them; the later React re-render only mounts the field and does not call `focus()` (inspector has no autofocus, checked `EffectsInspector.tsx`). The marker keeps focus across the re-render, so no focusin. Residual: a focusin from some unrelated async focus change within 20 frames (about 330 ms) would skip the focus, which is the intended behaviour. Leak: none by reading; unit tests do not prove it (N2).
   - Khuyến nghị: accept as is; add the listener-count assertions (N2).
   - Hệ quả nếu chọn sai: a future edit could drop `removeEventListener` or the capture flag with a green suite.
   - Độ tin cậy: cao for the reading (lines 14-37 cited, mutants A/B run), medium for the real-DOM sequence (e2e not run by me).
3. **Token guard.** Meaningful: red-then-green evidence from the dev, and the test now fails if any defined token is unreferenced by `var(`. `--wave` is the one allow-listed token and is really read by JS (`ClipWaveform.tsx:48`) and still in REQUIRED_TOKENS, so deleting it is caught elsewhere. Prefix weakness is L-C.
4. **Perf spec.** `THRESHOLD_MS = 100`, `ITERATIONS = 50`, `percentile`, `after()` timing and the 4-sample p95 loop are identical to `project-scale.spec.ts` (lines 13, 26, 77-98 match). Asserts: wedges drawn on the first clip, 200 clips and unchanged transition count after the drags, `drop.length >= 48`, all four p95 values `<= 100`. Meaningful for "fades do not slow the drag"; margin is large (dev: 15-22 ms versus 100), so it catches only a gross regression, which is what AC-040 asks. Gap L-B.
5. **CSS integrity.** `cmp src/renderer/features/timeline/timeline.css t083/timeline.css.orig` identical; `shasum` equals `t083/css.sha` (`8eabdd4d...`). `min-width: 12px` present once (`timeline.css:51`), `pointer-events: none` present 4 times including `.timeline-fade` (`:43`). 53 lines.

## Tech debt
- `FadeMarkers.tsx:53` marker `onKeyDown` becomes dead code once the guard is the single mechanism (N1).
- `design-tokens.test.ts:97` hard-coded `readByScript` list; if a second JS-read token appears, move the list next to REQUIRED_TOKENS with a comment pointing to the reader.

## Declined to judge
- Real-browser focus ordering between the click and the inspector mount (no focusin from the app itself): needs the e2e run I was told not to do; dev reports green.
- Preview/export meaning of an audio-track crossfade: closed by Q1 (marker restricted to video); whether such records can exist is a store question outside 14f.
- Dev numbers for e2e 55 passed, perf 4 passed, unit 1878: not re-run by me; I re-ran only the 3 named unit files, typecheck and lint.

## Positive observations
- Minimal guard fix with e2e for both Enter and Space, written to fail before the fix (dev's RED log: A `aria-pressed` expected true, got false).
- Cancellation design is tidy: one module-level poll, `stop` idempotent, ordering `stop()` then `focus()` avoids self-cancel.
- The 12 px rule now lives in one place and both of its consequences are tested.
- Mutant proofs were done on copies or on a restored file with `shasum -c`; the real CSS is intact.

## Recommended actions
1. Remove or narrow `FadeMarkers.tsx:53` (N1) and add one e2e for Cmd+Z or S with the marker focused. Two-line change.
2. Make the fake document in `fade-marker-actions.test.ts` count live listeners and check `capture === true` (N2).
3. Optional: assert marker presence in the perf scene (L-B); tighten the token regex (L-C).
4. `project-manager` may mark 14f fix round 1 closed after N1 is fixed or accepted; tester's full run still owns the executed evidence.

## Questions for the user
1. Fix N1 now or accept it for 14f?
   - Khuyến nghị: fix now by deleting `FadeMarkers.tsx:53`; the guard in `TimelineItemView.tsx:39` already makes H1 pass and the change is one line plus one test.
   - Hệ quả nếu chọn sai: a keyboard user on the X cannot save (Cmd+S) or undo (Cmd+Z) until they Tab away; low frequency but silent.
   - Độ tin cậy: trung bình-cao (React 19 root-delegation semantics and the three `window` listeners cited; not executed).
