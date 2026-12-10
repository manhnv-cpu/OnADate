## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t083-phase-14f.md
- Phase: phase-14f-timeline-fade-crossfade-markers · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: view-model fields + 4 unit: done · FadeMarkers wedge/ramp: done · X marker + focus: done · locale vi/en: done · e2e 4 cases: done · regression timeline/app/integration: done (effects/audio dirs not run, see Not run) · perf AC-040: done · golden effects-transitions: done
- Files changed (no git here, from my edits): src/renderer/features/timeline/FadeMarkers.tsx (new, 60), fade-marker-actions.ts (new, 17), timeline-view-model.ts (+24, now 79), TimelineItemView.tsx (+2), timeline.css (+13 at end, now 53), locales/vi.json (+1), locales/en.json (+1); tests/e2e/timeline/fade-markers.spec.ts (new, 95), tests/unit/renderer/timeline/timeline-view-model.test.ts (+~50, now 88). All within OWNED: yes. tokens.css / design-tokens.test.ts untouched, src/shared untouched.
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 224 files / 1870 passed (was 1866, +4) · Lint: `npm run lint` exit 0 · e2e: `npm run e2e:locked -- tests/e2e/timeline tests/e2e/app tests/e2e/integration` exit 0, 44 passed · new spec alone 4 passed (re-run after last edit, plus typecheck/lint re-run) · perf: `npm run perf:locked -- tests/perf/project-scale.spec.ts` exit 0, 2 passed · golden: `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts` exit 0, 6 passed (SSIM >= 0.95, threshold untouched)
- Not run: full e2e, and `tests/e2e/effects` + `tests/e2e/audio` listed in phase step 6 (your brief set the regression scope to timeline/app/integration; tester runs full).
- RED evidence: unit `timeline-view-model.test.ts` 3 failed / 5 passed before impl (e.g. audio test: expected `audioFadeInUs: 2000000`, field absent) → 8 passed after. e2e `fade-markers.spec.ts` 4 failed before (`toHaveCount(1)` waiting for `.timeline-fade.in`, `.timeline-fade.audio.in`, `crossfade-marker`) → 4 passed after. Raw: scratchpad/t083/red-unit.txt, red-e2e.txt, green-e2e.txt.
- Contract: `ItemView` (timeline-view-model.ts) gains `videoFadeInUs/OutUs`, `audioFadeInUs/OutUs`, `crossfadeIn {fromClipId, durationUs}`, all optional and only set when > 0; `focusCrossfadeOf(fromClipId)` in fade-marker-actions.ts. Numbers come from `fadeDurationUs` / `activeCrossfadesByTo` (shared), `clip.fadeInUs/OutUs` for audio tracks.
- Rulings:
  - Ruling: unit test `test_viewModel_stale_crossfade_sets_no_crossfadeIn` passes before impl · because it is a negative guard (field absent either way); the e2e stale test has a live-crossfade control (C/D pair must show exactly 1 marker), so it is RED before · cost if wrong: none.
  - Ruling: `focusCrossfadeOf` polls up to 20 animation frames for `[data-testid="effects-crossfade"]` instead of one rAF · because the inspector renders the field after the selection lands, one frame is not guaranteed · cost if wrong: focus silently skipped if the field never mounts (no error).
  - Ruling: video fades drawn only for `video` track clips, audio fades only for `audio` track clips (view model uses `track.kind`); `crossfadeIn` set on any clip track · because the phase says video clips do not carry audio fades; crossfades are track-agnostic in the shared helper · cost if wrong: an audio-track crossfade would also get a marker.
  - Ruling: marker width = max(12 px, overlap px), anchored at the clip's left edge (the overlap region), not centred with a transform · because the clip has overflow hidden and a centred 12 px box would be clipped for tiny overlaps · cost if wrong: marker sits at the overlap's left, not exactly its middle, only when overlap < 12 px.
  - Ruling: colours via `color-mix()` of existing tokens (`--video-black`, `--s1`, `--item-tx`, `--gain-line`, `--select`), no new token, no literal · because docs/design-guidelines forbids literals outside tokens.css · cost if wrong: none.
- Needs outside OWNED: none
- Unblocks: UI-09 acceptance; usability test of the standard AC-038 project (crossfade now visible).
- Deferred / known gaps: fades/crossfade not draggable (by phase); video-clip audio fades not drawn (phase accepted); `:where()` audio-colour rule in timeline.css untouched, new block appended after it.
- Perf AC-040 (after-frame p95, pointerup+commit): 50 px/s 15.1 ms (baseline 14.8), 2 px/s 19.7 ms (baseline 19.4); +0.3 ms, within run noise; pointermove 2.0 / 2.7 ms; threshold 100. The perf scene has no fades, so this measures the extra `activeCrossfadesByTo` + per-clip `fadeDurationUs` scan only.
- Tokens still unused in src (outside tokens.css, `var(--x)` count 0): `--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround`, `--deck-tx2`. `--gain-line` is now used (audio ramp line, timeline.css), 1 file.
- Type-safety scan on 6 changed files: 2 LOW `!` assertions remain, both in pre-existing lines of the unit test (line 18) or my small `viewOf` helper (line 38, `find(...)!` in a test helper); the one in my e2e spec was removed.

## Unresolved questions
- Should the tester also run `tests/e2e/effects` and `tests/e2e/audio` (phase step 6) since I did not? Khuyến nghị: yes, include in the full e2e run. Hệ quả nếu chọn sai: a regression in the crossfade field focus/inspector would reach review unseen. Độ tin cậy: cao (the change only adds elements inside timeline clips; the effects spec passed indirectly via the shared `effects-crossfade` id in my own test).
- Prune `--lane-alt`, `--primary-hi`, `--glow`, `--stage-surround`, `--deck-tx2`? Khuyến nghị: PM decides; none fits a fade marker. Hệ quả nếu chọn sai: removing a token a later phase wanted means re-adding it (cheap). Độ tin cậy: trung bình.

## Fix round 1

Status: completed (items 1-8; L2 and L4 out of scope per PM). All checked against the files on disk after the interrupted run. Scratch evidence: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t083/ (red2-unit.txt, red2-e2e.txt, red2-tokens.txt, green2-e2e.txt, e2e-reg2.txt, perf2.txt, perf-fades.txt, mutant-css-e2e.txt).

### Changes by item
1. H1: `FadeMarkers.tsx` marker has `onKeyDown` stopPropagation; `TimelineItemView.tsx:39` clip keydown returns when `e.target !== e.currentTarget`. e2e `test_timeline_crossfade_marker_keyboard_enter_...` and `..._space_...` (focus B, Tab, marker focused, key, A `aria-pressed=true`, B false, `effects-crossfade` focused). RED: both failed on A `aria-pressed` expected "true", received "false" (the Tab step passed); GREEN after the fix.
2. Q1: `timeline-view-model.ts:47` `crossfade && kind === 'video'`. Unit `test_viewModel_crossfade_record_on_audio_track_sets_no_crossfadeIn`: RED (marker present), GREEN.
3. M1: crossfade test now 0.5 s (B at 3.5 s) and asserts the exact vi label `Chồng mờ 0,5 giây với clip trước, bấm để chỉnh`. en: not done as a runtime test (no locale hook in e2e, node unit env has no `document` for `setLocale`); en text and `formatNumber(…,'en')` are covered by the existing catalog/number-format tests only.
4. M2: `fade-marker-actions.ts` rewritten: one module-level poll; it ends on found, 20 frames (cap kept), a new call, or a capture `pointerdown` / `focusin` on `document`. New `tests/unit/renderer/timeline/fade-marker-actions.test.ts` (fake rAF + fake document, real `projectStore`), 5 cases: field mounts on frame 5 (focused, clip selected), never mounts (20 looks, no throw, nothing focused, queue empty), pointerdown cancels, focusin cancels, second call cancels the first. RED: 4 failed (3 cancel cases + audio-track unit); late-mount and never-mount passed before the change because the old poll already did that (they are characterisation guards for the 20-frame cap).
5. M3: 12 px minimum now only in `timeline.css` (`min-width: 12px`); the `Math.max(12, …)` is gone from `FadeMarkers.tsx`. e2e `..._under_12px_overlap_is_12px_wide_and_clickable` (10 px/s, 0.5 s overlap = 5 px, box width 12, click selects A). e2e `test_timeline_pointer_on_fade_wedge_reaches_the_clip_and_drags_it`: `elementFromPoint` at the wedge centre is not inside `.timeline-fade`, and a mouse drag starting on the wedge moves A to 2 s and selects it. Mutant proof on the real file (backup in scratchpad, `shasum -c` OK after restore): removing `min-width: 12px` and `pointer-events: none` from timeline.css makes both tests fail (2 failed, 6 passed; they passed before, as the CSS already had both).
6. L3: unit `test_viewModel_audio_clip_with_zero_fade_in_has_no_audioFadeInUs`. Mutant proof on a scratch copy of src+tests (`scratchpad/t083/mut/`): `fadeInUs > 0` changed to `>= 0` makes it fail (1 failed, 9 passed); unmutated control 10 passed. The test passes on the current code, as expected for a guard.
7. Tokens: first `rg` across src/ and tests/ showed the 5 only in tokens.css and in REQUIRED_TOKENS. Added `test_designTokens_every_defined_token_is_used_by_some_css_rule` (allow-list `--wave`, read by `ClipWaveform.tsx` via `getComputedStyle`). RED: it listed `--deck-tx2, --lane-alt, --primary-hi, --stage-surround, --glow` (and `--wave`, then allow-listed); then removed the 5 from `tokens.css` and from REQUIRED_TOKENS: 9 passed.
8. Perf variant: new `tests/perf/project-scale-fades.spec.ts` (120 lines): 200 clips, fade from and to black on every clip (400), a 0.5 s crossfade in force on pairs 5, 15, 25, 35, 45 of each track (20); the dragged clip (first of V1) is in no crossfade; asserts the wedges are drawn and that no transition is dropped by the drags; measuring and 100 ms threshold copied unchanged.

### Perf (p95 ms, pointerup+commit after-frame; baseline 15.5 / 19.6)
| Run | 50 px/s | 2 px/s |
|---|---|---|
| fades, first run | 14.9 | 21.8 |
| fades, second run (with the regular spec) | 15.1 | 20.5 |
| regular spec, same run | 15.3 | 19.8 |
Fade scene at 2 px/s is +0.9 to +2.2 ms over the baseline 19.6; pointermove after-frame 2.2 / 3.6 ms. All far under the 100 ms threshold.

### Verification (after the last edit; no source edit followed the mutant runs, timeline.css restored and checked)
- `npm run typecheck` rc 0 · `npm run lint` rc 0
- `npm run test:unit` rc 0: 225 files, 1878 tests passed (was 1870)
- `npm run e2e:locked -- tests/e2e/timeline tests/e2e/effects tests/e2e/app tests/e2e/audio` rc 0: 55 passed
- `npm run perf:locked -- tests/perf/project-scale.spec.ts tests/perf/project-scale-fades.spec.ts` rc 0: 4 passed
- `fade-markers.spec.ts` alone: 8 passed (4 before this round, +keyboard x2, +12 px, +wedge pointer; the click test now uses 0.5 s)

### Files changed this round (all OWNED)
FadeMarkers.tsx, fade-marker-actions.ts (rewritten, 34 lines), timeline-view-model.ts (1 line), TimelineItemView.tsx (+1), tests/e2e/timeline/fade-markers.spec.ts (154), tests/unit/renderer/timeline/timeline-view-model.test.ts (+2 tests), tests/unit/renderer/timeline/fade-marker-actions.test.ts (new), src/renderer/app/tokens.css (-5 tokens), tests/unit/renderer/app/design-tokens.test.ts, tests/perf/project-scale-fades.spec.ts (new). All under 200 lines.

### Rulings
- Ruling: poll cancel listens on `document` capture `pointerdown` and `focusin` · because those are the two ways a user moves away; our own `field.focus()` happens after `stop()` · cost if wrong: a stray focusin from the app itself during the first frames would skip the focus (not seen in e2e).
- Ruling: no `console.warn` on giving up after 20 frames · because the brief asks for no throw and nothing focused, and production paths keep no console output · cost if wrong: a silent give-up stays undiagnosable.
- Ruling: the `--wave` allow-list lives in the new token test · because it is read from JS, not CSS · cost if wrong: another JS-read token would need adding to the list.
- Not done: en aria-label as a runtime test (see item 3).

## Unresolved questions (fix round 1)
- Should an en aria-label check be added through a locale e2e hook? Khuyến nghị: not now; catalog and `formatNumber` en are already covered. Hệ quả nếu chọn sai: an en-only typo in the label wiring would go unseen. Độ tin cậy: trung bình.

## Fix round 2

Status: completed (N1, N2, L-B). Files touched, all OWNED: `src/renderer/features/timeline/FadeMarkers.tsx` (-1 line), `tests/e2e/timeline/fade-markers.spec.ts` (184 lines), `tests/unit/renderer/timeline/fade-marker-actions.test.ts` (144), `tests/perf/project-scale-fades.spec.ts` (131). No real repo file was mutated this round; all mutants ran on copies under `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t083/mut/` (the real `fade-marker-actions.ts` was checked with `cmp` against the restored copy: identical). No rm used. Evidence in scratchpad/t083/: red3-e2e.txt, green3-e2e.txt, e2e-reg3.txt, perf3.txt, unit3b.txt.

### N1 (marker swallowed global shortcuts)
- Two e2e tests written first: `test_timeline_marker_focused_cmd_z_still_undoes_the_last_edit` (clip C dragged 2 s, X marker focused, Meta+z must bring C back to 20 s) and `test_timeline_marker_focused_key_s_still_splits_the_selected_clip` (A selected, playhead at 1 s, marker focused, key s must give 3 clips).
- RED before the change: undo test expected start 20000000, received 22000000; split test expected 3 clips, received 2. Both failed for the right reason (the shortcut never reached `window`).
- Fix: deleted `onKeyDown` stopPropagation in `FadeMarkers.tsx` (the `e.target !== e.currentTarget` guard at `TimelineItemView.tsx:39` already protects the clip from the marker's Enter/Space).
- GREEN: `fade-markers.spec.ts` 10 passed, including the Enter and Space cases from round 1.

### N2 (listener removal and capture flag unguarded)
- The fake document now records `(type, fn, capture)` and removes only on an exact match (like the real DOM). New helper `env.live()`. Assertions: 0 live listeners after found, give-up at 20 frames, pointerdown, focusin and second call; a new test pins exactly `[pointerdown capture, focusin capture]` while polling; another pins 2 listeners (not 4) after a second call.
- 7 tests in the file (was 5), all green on the real code. Mutants on the scratch copy (control: 7 passed):
  - (a) delete both `removeEventListener` lines: 6 failed, 1 passed (killed).
  - (b) drop the capture flag on both `addEventListener` calls: 7 failed (killed).

### L-B (perf scene did not assert the crossfade markers)
- `project-scale-fades.spec.ts` now asserts `activeCrossfadesByTo(project).size === 20` (the shared rule says all 20 are in force), scrolls the timeline to the first crossfade clip of each track and waits for at least 4 `crossfade-marker` elements in the DOM (the first-pair marker on each of the 4 tracks), then scrolls back to the dragged clip. Threshold (100 ms) and measuring unchanged. I did not assert all 20 are on screen at once: the timeline only renders clips in the scroll window.
- Not RED-first: the assertion passed on its first run (the scene was already valid), so it is a guard rather than a bug fix.

### Verification (after the last edit)
- `npm run typecheck` rc 0 · `npm run lint` rc 0
- `npm run test:unit` rc 0 on the final run: 225 files, 1880 tests passed. One earlier run failed once in `tests/unit/main/jobs/job-runner-limits.test.ts` (`test_jobRunner_progress_updates_rearm_the_watchdog…`, JOB_STALLED, a timing test outside my files); that file alone passed 9/9 and the full run then passed. Likely load-related flake; reported, not touched.
- `npm run e2e:locked -- tests/e2e/timeline tests/e2e/app tests/e2e/shortcuts` rc 0: 66 passed
- `npm run perf:locked -- tests/perf/project-scale-fades.spec.ts` rc 0: 2 passed. p95 pointerup+commit after-frame: 50 px/s 15.6 ms (baseline 15.5), 2 px/s 21.2 ms (baseline 19.6); threshold 100.

### Rulings
- Ruling: the marker keeps no key handler at all; Enter/Space rely on the button's native activation plus the clip guard · because a blanket stop kills Cmd+Z, S, Delete and Cmd+S while the X has focus · cost if wrong: none seen; Enter/Space e2e stay green.
- Ruling: the perf marker check counts markers at the first crossfade of each track (>= 4) instead of all 20 · because of the horizontal virtualisation of clips · cost if wrong: a crossfade beyond pair 5 that went stale would only be caught by the `activeCrossfadesByTo` size check (which is exact: 20).

## Unresolved questions (fix round 2)
- `job-runner-limits.test.ts` watchdog test failed once under load. Khuyến nghị: tester checks whether it is a known flake (it is outside 14f). Hệ quả nếu chọn sai: an intermittent red in the unit gate for unrelated work. Độ tin cậy: trung bình (passed alone and on the next full run; I did not look at the test body).
