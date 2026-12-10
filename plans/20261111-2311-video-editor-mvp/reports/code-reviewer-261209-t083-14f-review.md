## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean (pack scanner, 9 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, exit 0, re-run by me)
- Lint: pass (`npm run lint`, exit 0, re-run by me)
- Build: not run (not asked; `out/` lock held by tester)
- Tests: 16/16 (`npx vitest run` on timeline-view-model.test.ts 8/8 + design-tokens.test.ts 8/8). e2e / perf / golden: not run (forbidden while tester holds `out/`); dev report numbers (e2e 44, perf 2, golden 6) are unverified by me
- Handoffs: none
- Plan tasks: 7/8, missing: regression `tests/e2e/effects` + `tests/e2e/audio` (phase step 6; dev did timeline/app/integration only, tester full run pending)

## Scope
- Files reviewed: src/renderer/features/timeline/{FadeMarkers.tsx, fade-marker-actions.ts, timeline-view-model.ts, TimelineItemView.tsx, timeline.css, locales/vi.json, locales/en.json}; tests/e2e/timeline/fade-markers.spec.ts; tests/unit/renderer/timeline/timeline-view-model.test.ts. Context read: src/shared/transition-geometry.ts, EffectsInspector.tsx, use-timeline-drag.ts, use-timeline-keys.ts, docs token rules.
- Base..Head: no git, file list from the dev report. Plan: phase-14f-timeline-fade-crossfade-markers.md.
- Repo files untouched: sha256 of all 11 files (9 in scope + transition-geometry.ts + tokens.css) identical before/after (`scratchpad/review-14f/sha-before.txt` vs `sha-after.txt`, `cmp` clean). Mutations ran only in `scratchpad/review-14f/clone/`.

## Critical
none

## High
**H1. Keyboard Enter/Space on the X marker never reaches `focusCrossfadeOf`; it selects the wrong clip.**
- `TimelineItemView.tsx:38-43`: `if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); projectStore.select({ kind: item.ref.kind, id: item.ref.id }); }` has no `e.target === e.currentTarget` guard, and is attached to the parent (`:62` `onKeyDown={onKeyDown}`).
- `FadeMarkers.tsx:46-54`: the X is a focusable `<button>` inside that div and stops only `onPointerDown`. A keydown from the button bubbles to the clip handler, which calls `preventDefault()` (cancels the button's Enter activation) and selects B, not A. A keyboard user tabbing to "Chồng mờ … bấm để chỉnh" cannot use it. The phase asked for the aria-label, which promises a button; the label is only true for the mouse.
- Basis: code reading plus Chromium default-action semantics. Not executed (e2e forbidden). Confidence: medium-high.
- Fix: on the marker add `onKeyDown={(e) => e.stopPropagation()}`, or guard the item handler with `if (e.target !== e.currentTarget) return;`. Add an e2e case: `marker.focus(); keyboard.press('Enter')` then A selected and `effects-crossfade` focused.

## Medium
**M1. aria-label seconds are not pinned by any test (formatNumber unguarded).**
- `fade-markers.spec.ts:67`: `await expect(marker).toHaveAttribute('aria-label', /1/);` matches "1", "1,5", "10", and `String(1)`. Replacing `formatNumber(...)` at `FadeMarkers.tsx:51` with a raw `crossfade.durationUs / 1_000_000` (gives "0.5" in vi) stays green. Not mutated in a runnable e2e; by reading the regex it cannot fail on that change. (T1: every fixture uses a whole 1 s.)
- Fix: use a 0.5 s crossfade, assert the exact vi string "Chồng mờ 0,5 giây với clip trước, bấm để chỉnh", and add an en case via locale switch or a unit test of the component.

**M2. `focusCrossfadeOf` policy is untested and fails silently.**
- `fade-marker-actions.ts:11-16`: `if (field) field.focus(); else if (++frames < MAX_FRAMES) requestAnimationFrame(tryFocus);`. After 20 frames (~330 ms) it ends with no log or signal (S1/T5: dev's own Ruling states this). No cleanup: a user who clicks elsewhere in that window can have focus pulled by a late mount. If the field is found but `disabled` (inside `<fieldset disabled={!crossfade.enabled}>`, EffectsInspector.tsx:59), `focus()` is a no-op and there is no retry. For A, an in-force crossfade means enabled, so the normal path is fine.
- No test covers the poll (late mount, never mounts), the 20-frame cap, or double click. Only the happy path is in e2e.
- Fix (small): stop when `document.activeElement` changed to something the user chose, skip the disabled case, `console.warn` once on giving up; add a unit test with fake `requestAnimationFrame` and a stub document for: found on frame 1, found on frame 5, never found (stops at 20, no throw).

**M3. Several focus-area behaviours have no guard at all.** Mutating them would not turn any runnable test red.
- 12 px minimum (`FadeMarkers.tsx:50` `Math.max(12, px(...))`, plus CSS `min-width: 12px` at `timeline.css:51`; both exist, so each hides the other's removal). No test at a small overlap (for example 2 px/s zoom with a 1 s overlap = 2 px).
- `stopPropagation` on pointerdown (`FadeMarkers.tsx:52`): the e2e click test would probably go red without it, because `setPointerCapture` (`use-timeline-drag.ts:~113`) retargets the click to the clip, but I could not run it. No test asserts "pointerdown on X does not start a drag" directly.
- `pointer-events: none` on wedges (`timeline.css:43`): no test clicks or drags a clip through a wedge. Note the wedge is a descendant of the clip, so a pointerdown on it bubbles to the clip handler even without the rule, and its z-index 1 is below trim (2). Lower real risk, but the Non-functional requirement in the plan has no test.

## Low
- **L1. Marker for something export ignores (unverified).** `timeline-view-model.ts:47` sets `crossfadeIn` on any track kind. The inspector (`inspector-section.tsx:8` `appliesTo` video tracks only) renders `effects-crossfade` only for video clips, so a crossfade record on an audio-track clip draws a marker whose click selects the clip and focuses nothing. Whether the store can create one, and whether the export chain skips it, I did not verify (I saw only `video-clip-chain.ts:58`). Dev raised this in Ruling 3. Cheap fix: `if (crossfade && kind === 'video')`.
- **L2. Wedge draws for fades shorter than 2 frames.** `fadeFrames()` (`transition-geometry.ts:42`) returns 0 under 2 frames so preview/export draw no fade, while the wedge draws one for any duration > 0. Sub-pixel in practice; the plan said use `fadeDurationUs`, so this is within spec.
- **L3. Test survivor (M5 below).** No unit test has an audio clip with `fadeInUs: 0`, so removing the `> 0` guard at `timeline-view-model.ts:44` is not caught (a 0 px wedge would be drawn). The `fadeOutUs` side is guarded by e2e `:56` (count 0).
- **L4. Nested interactive control.** A `<button>` inside `role="button" aria-pressed` (`TimelineItemView.tsx:56-58`). Dictated by the plan; screen readers may not reach the inner button. Note it for the usability test.
- **L5. Type scan: 2 LOW `!`** in the unit test only (`:18`, `:38`); fine for tests.

## Checks you asked for (result)
1. **Shared geometry, stale crossfades**: PASS. `timeline-view-model.ts:5,58` uses `activeCrossfadesByTo(p)` once per build and `fadeDurationUs` at `:39-40`. Mutation M1 (draw from raw transitions, ignore crossfadeInForce) turned `test_viewModel_stale_crossfade_sets_no_crossfadeIn` RED, so the unit stale test is a real guard (dev's "passes before impl" note concerns the pre-impl state, not mutation strength).
2. **pointer-events / drag / trim / select**: wedges and svg inherit `pointer-events: none` and sit under trim; the X stops pointerdown. Keyboard path broken (H1). Not exercised by runnable tests (M3).
3. **`focusCrossfadeOf`**: see M2.
4. **12 px minimum**: present twice; unguarded (M3). Marker is anchored at the clip's left edge with width = overlap, so the X icon is centred in the overlap (grid `place-items: center`); it covers the top 22 px of the 8 px trim-start handle of clip B, the rest of the handle (34 px video, 18 px audio) stays free.
5. **a11y label**: uses `formatNumber(..., getLocale())` (`FadeMarkers.tsx:51`); vi/en strings present (`vi.json:19`, `en.json:19`). Unguarded (M1).
6. **AC-040 perf**: scratch benchmark in node (not Electron): `buildTrackViews` on 200 clips: 0.09 ms/build with no transitions, 0.83 ms/build with 600 transitions (200 fade-in, 200 fade-out, 199 crossfades, worst case; `fadeDurationUs` is `find` per clip, O(clips x transitions)). Negligible next to the dev's measured p95 15.1 ms vs 14.8 ms baseline (not re-run by me; the perf scene has no fades, which the dev said). A `FadeMarkers` extra DOM per fading clip only.
7. **Colour literals outside tokens.css**: 0 (regex scan of `timeline.css` and `FadeMarkers.tsx` for hex/rgb/hsl: none; `design-tokens.test.ts` 8/8 pass). Colours via `color-mix()` of `--video-black`, `--select`, `--s1`, `--gain-line`, `--item-tx`; all defined in `src/renderer/app/tokens.css`.
8. **Mutations on scratch copy** (`scratchpad/review-14f/clone`, baseline 8/8; script `mutate.sh`):

| # | Mutation | Result |
|---|---|---|
| M1 | stale crossfades drawn (raw transitions) | killed (stale test) |
| M2 | `fadeFromBlack` read as `fadeToBlack` | killed |
| M3 | audio fades also read on video tracks | killed |
| M4 | crossfade keyed on from-clip instead of to-clip | killed |
| M5 | drop `> 0` guard on audio fadeIn | SURVIVED (L3) |
| M6 | `durationUs: 0` in `crossfadeIn` | killed |
| M7 | `fromClipId` replaced by `toClipId` | killed |

   The view model is well guarded; the component and action layers are guarded only by the 4 e2e cases, which I did not run.

## Tech debt
- `FadeMarkers.tsx:50` and `timeline.css:51` both set the 12 px minimum; keep one (CSS) so the number lives in one place.
- Five tokens still unused outside tokens.css (`--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround`, `--deck-tx2`); dev left the decision to PM. Not a 14f defect.

## Declined to judge
- Whether the preview/export of an audio-track crossfade is meant to exist (L1): outside 14f.
- Fade-out wedge of A painting over B's start when A and B overlap (wedge z-index 1 versus clip z-index auto): visually plausible, not measurable without running the app. Combination of `fadeToBlack` on A with an in-force crossfade is not defined by the plan.
- A locked/invalid clip (opacity < 1 creates a stacking context) with a selected neighbour above its X marker: not checked in a browser.
- Dev-reported e2e / perf / golden results and "RED before impl" evidence: I did not re-run (forbidden by the brief); `out/` is the tester's.

## Positive observations
- Markers derive from project data through the shared helpers; the view model fields are optional and only set when > 0, so a clip with no fade allocates nothing extra.
- `Math.min(widthPx, ...)` clamps wedges to the clip; marker width choice (overlap anchored left) avoids overflow clipping.
- The e2e stale test carries a live control (C/D pair) so it is RED before implementation, not a vacuous negative.

## Recommended actions
1. Fix H1 (marker `onKeyDown` stopPropagation or target guard) and add the keyboard e2e case.
2. Pin the label with a 0.5 s crossfade and an exact vi string (M1).
3. Harden `focusCrossfadeOf` (disabled field, give-up signal) and unit-test the poll (M2).
4. Restrict `crossfadeIn` to video tracks (L1) once the store rule is confirmed.
5. Run `tests/e2e/effects` and `tests/e2e/audio` (phase step 6) in the tester's full run; `project-manager` to mark 14f done only after that.

## Questions for the user
1. Should the crossfade marker be drawn only on video tracks?
   - Khuyến nghị: yes, add `kind === 'video'` at `timeline-view-model.ts:47`, because the Effects inspector and the export chain are video-only.
   - Hệ quả nếu chọn sai: if audio-track crossfades are a real feature, no marker is drawn for them; if not, a clickable marker that does nothing remains.
   - Độ tin cậy: trung bình (inspector gating cited at `inspector-section.tsx:8`; export behaviour for audio tracks not read in full).
2. Is H1 acceptable to ship for UI-09 acceptance (mouse-only X marker)?
   - Khuyến nghị: no; fix before DONE, it is a two-line change and the aria-label promises keyboard use.
   - Hệ quả nếu chọn sai: a keyboard-only user selects the wrong clip (B) and never reaches the crossfade field; the usability test may report it as a defect.
   - Độ tin cậy: trung bình-cao (code path cited at `TimelineItemView.tsx:38-43`; not executed).
