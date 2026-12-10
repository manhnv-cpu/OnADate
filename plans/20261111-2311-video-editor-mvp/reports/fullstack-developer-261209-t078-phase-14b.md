## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t078-phase-14b.md
- Phase: phase-14b-icon-set-transport-and-track-header-icons · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (one gap: shortcut hints in transport `title`, see Deferred)
- Tasks: icons.tsx + test: done · track flags as icons + locale + test: done · transport icons + timecode deck: done · e2e icon spec: done · preview/timeline regression: done
- Files changed (no git here; sizes from `wc -l`): NEW src/renderer/app/icons.tsx (68), tests/unit/renderer/app/icons.test.ts, tests/e2e/app/ui-icons.spec.ts; MODIFIED src/renderer/features/preview/Transport.tsx (51), preview.css (:5-8), timeline/TrackHeader.tsx (41), timeline/timeline.css (:10 `.timeline-flag`), timeline/locales/{vi,en}.json (3 glyph keys removed each), tests/unit/renderer/timeline/timeline-locales.test.ts. All within OWNED: yes
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 223 files / 1858 passed, 0 failed · e2e `npm run e2e:locked -- tests/e2e/app/ui-icons.spec.ts` exit 0, 4 passed; `... tests/e2e/preview tests/e2e/timeline` exit 0, 30 passed · Lint: `npm run lint` exit 1, 1 error, NOT in my files (see below); `eslint` on all my files + dirs exit 0 · Not run: full e2e, gate:release (per brief)
- RED evidence: unit `timeline-locales > test_trackHeader_glyph_keys_removed_from_catalog` failed (`expected ['timeline.track.glyph.muted', …(2)] to deeply equal []`); `icons.test.ts` failed to load (no `icons.tsx`). e2e ui-icons: 4 failed (`svg[data-icon]` Expected 1 / Received 0; flag width Expected 24 / Received 19.04; timecode colour Expected rgb(242, 181, 68) / Received rgb(242, 239, 233)). After impl: 8/8 unit, 4/4 e2e pass. Raw output in scratchpad red-unit.txt, red-e2e.txt, green-e2e-14b.txt.
- Contract: `IconName` (35 names), `ICON_PATHS`, `Icon({name, size?: 16|20})` in src/renderer/app/icons.tsx, as the phase specifies. Paths copied from the T-075 demo `<symbol id="i-*">` (6 unused demo icons omitted).
- Rulings:
  - play/pause/back/fwd render filled (`fill=currentColor stroke=none`), all others stroked 1.5 · because demo CSS `svg.i.fill` (demo :82) and the transport symbols are solid shapes; the phase's blanket `fill=none` would draw them as hollow outlines with rounded rect strokes · cost if wrong: one set of 4 names to flip in `FILLED`.
  - `.timeline-header .timeline-flag` selector (not bare `.timeline-flag`) · because bare class lost to `.btn-ico` 28 px (RED->still red 28 px in first green run) · cost if wrong: none, only specificity.
  - Icon rendered with `dangerouslySetInnerHTML` from static `ICON_PATHS` constants (the phase defines `ICON_PATHS` as raw inner-SVG strings) · because no user input reaches it; CSP untouched · cost if wrong: switch to JSX children per icon.
  - Dropped `min-width: 32px` rule for transport buttons (`.btn-ico` gives 28 px) · cost if wrong: re-add one CSS line.
- Needs outside OWNED: (1) `src/renderer/lib/use-modal-focus.ts:59` (14g's file) makes `npm run lint` exit 1 (`react-hooks/refs: Cannot update ref during render`); not mine, flagged for the 14g owner. (2) `src/renderer/features/preview/locales/{vi,en}.json` (not in 14b's OWNED list) to add shortcut hints to titles (see Deferred).
- Unblocks: 14c, 14d, 14f, 14h (`Icon`, `IconName`)
- Deferred / known gaps: Phase step 6 says transport `title` should carry the shortcut (Space, ←, →). Existing `title`s are plain labels and the play button has none; adding hint text needs new/changed keys in `preview/locales/*.json`, which 14b does not own. Proposed diff: `preview.stepBack` -> "Lùi một khung (←)" / "Previous frame (←)", `preview.stepForward` -> "Tiến một khung (→)" / "Next frame (→)" (note these keys are also the aria-label, so a separate `preview.*Title` key is cleaner), plus `title` on the play button = "Phát / Tạm dừng (Space)". Colour literals outside tokens.css: 0 (rg). `rg "icon-c|icns" src/renderer`, Transport ASCII, `glyph` in timeline: all empty. Type-safety scan: 0 findings.

## Open questions
1. Shortcut hints in transport titles: who owns `preview/locales/*.json`?
   - Khuyến nghị: PM adds it to 14c/14h ownership (or a one-line follow-up), using separate `*Title` keys so aria-labels stay unchanged.
   - Hệ quả nếu chọn sai: if the keys are reused, aria-label gains "(←)" and tests/users finding buttons by name may break; if skipped, mouse users miss the shortcut hint (minor).
   - Độ tin cậy: cao.
2. `npm run lint` is red from 14g's in-progress `use-modal-focus.ts`.
   - Khuyến nghị: 14g owner fixes before the phase-end gate (read the ref in `useLayoutEffect`/initialiser instead of render).
   - Hệ quả nếu chọn sai: the 14b "lint exit 0" step cannot be met by anyone until fixed; CI lint stays red.
   - Độ tin cậy: cao.

## Fix round 1 (review §14b)
- Files touched: tests/unit/renderer/app/icons.test.ts, tests/e2e/app/ui-icons.spec.ts only (no source change).
- L1 done: `test_icons_transport_shapes_are_filled_and_line_icons_are_stroked` now loops play, pause, back, fwd (filled: `fill="currentColor"`, `stroke="none"`) and 8 stroked samples (spk, spk-off, lock, unlock, eye, eye-off, export, x).
  - Mutant proof, scratch copy `scratchpad/m14b` (node_modules symlinked): dropping each of the four names from `FILLED` fails the test (`AssertionError: back|fwd|play|pause: expected ... to contain 'fill="currentColor"'`), 4 of 4 killed. sha256 of repo `icons.tsx` and `icons.test.ts` verified unchanged afterwards (`shasum -c` OK, list in scratchpad `m14b-before.sha`).
- L2 done: timecode test resolves `--deck-tx` / `--deck-bg` to rgb through a probe element in the page and compares `toHaveCSS` to those; also asserts the probe resolved (`^rgb(`) and the two differ, so an unresolved var cannot pass.
- L3: not new in 14b. The original `TrackHeader.tsx` already had `aria-pressed={active}` with `aria-label={t(active ? f.on : f.off)}` (seen before editing); 14b kept it. Left as is.
- M1: not touched, per PM (waits on owner decision for `preview/locales`).
- Verify: `npx vitest run --project unit tests/unit/renderer/app/icons.test.ts` 4 passed · `npm run lint` exit 0 (14g's earlier error is gone) · `npm run typecheck` exit 0 · `npm run e2e:locked -- tests/e2e/app/ui-icons.spec.ts` exit 0, 4 passed.
