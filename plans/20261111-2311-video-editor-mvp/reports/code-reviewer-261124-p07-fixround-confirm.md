# Code review: P07 fix rounds 2 and 3 (confirm-only), 2026-11-24

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, 0 errors)
- Build: not run (caller: another agent needs `out/`)
- Tests: 92/92 (`npm run test:unit -- tests/unit/renderer/preview`, 14 files); e2e and perf not run (caller rule)
- Handoffs: none
- Plan tasks: 7/7 P07 todos delivered per PM reconcile table (perf AC-015/016 on M2 only), missing: M1 8 GB run (T-025)

## Scope
- Files reviewed: `src/renderer/preview-engine/**` (frame-stats, play-frame, frame-failures, pool-deps, decoder-counts, layers, frame-renderer, gl-compositor, playback-controller, video-pool), `src/renderer/features/preview/test-hooks.ts`, `tests/unit/renderer/preview/{frame-stats,pool-deps,playback-controller,gl-compositor}.test.ts`, `tests/e2e/preview/pool-and-context.spec.ts`, `tests/perf/preview-playback.spec.ts`.
- Base..Head: none (no git; current files). Scanners: security 39 files 0 findings; type-safety 39 files 0 findings; no TODO/FIXME.
- Mutations ran in a scratch copy only (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/p07-confirm/`); no repo file edited.

## Answers to the four confirm points
1. **R-1 confirmed.** `gl-compositor.ts:181-183` no longer calls `loseContext()`. Mutation: put the call back, 2 unit tests go red (`test_glCompositor_a_new_compositor_on_the_same_canvas_after_dispose_draws`, `..._dispose_deletes_every_texture_and_program_but_leaves_the_context_alive`). The e2e `test_preview_engine_recreated_on_the_same_canvas_after_dispose_gets_a_working_context` (`pool-and-context.spec.ts:67`) runs the real dispose-then-create sequence through `remountPreviewEngine` (`test-hooks.ts:29`); creating the engine compiles the program, so a lost context throws (dev log: `PREVIEW_SHADER_COMPILE_FAILED`). I did not run the e2e (not allowed); evidence is the dev log plus the tester's 107/107. See L-2 for its limits.
2. **R-2 confirmed.** Mutation: delete `p.gl.releaseTexture(el);` in `pool-deps.ts:21`, 2 tests go red (`test_poolDeps_element_leaving_its_clip_loses_its_texture_and_its_sound`, `..._new_element_is_routed_into_audio_and_destroyed_with_the_pool`). Residual stated by dev is real: the `buildPoolDeps(...)` call in `preview-engine.ts` is covered only by e2e.
3. **R-5 confirmed.** Mutation: `if (lost) return;` instead of `return hooks.failed('PREVIEW_GL_LOST')` in `play-frame.ts:20`, `test_playbackController_context_lost_for_120_frames_stops_playback_cleanly_and_reports_codes` goes red. A restore that throws (`gl-compositor.ts:84-87`) leaves `lost = true`, so it takes the same path. The streak reset by `drawn()` for a draw that was in flight when the loss happened (`frame-renderer.ts:57`) costs at most one extra frame; not a finding.
4. **Frame counter: partly confirmed.** It cannot report more than the project fps, and a counter that never counts drops is caught (below). Two ways to hide a drop remain (M-1, M-2), and two guards are unpinned (M-3, L-1).

### Removed test
`test_frameStats_a_slot_without_new_content_counts_as_dropped` used the old `tick(us, boolean)` signature, which no longer exists, so it could not stay. Its replacements keep the intent: `..._ticks_without_content_are_not_presented_frames` (`frame-stats.test.ts:98`, 0 presented, 30 dropped), `..._real_gap_of_missing_frames_still_counts_as_dropped` (:59, exactly 3) and `..._real_gap_is_counted_for_every_start_phase` (:68). Removal justified. Mutations on `frame-stats.ts` in scratch:

| Mutation | Result |
|---|---|
| `dropped: 0` (counter never counts drops) | 3 red |
| every tick counts as presented (`idle` branch always on) | 3 red |
| content counted in the clock's slot (the old bug) | 4 red (451 dropped) |
| `presented = expected` in `snapshot` | 1 red |
| `SLOT_EDGE_BIAS_US = 0` | 0 red (M-3) |

## Critical
none

## High
none

## Medium
- **M-1. `idle` hides drops when a wanted clip is not drawable.** `frame-renderer.ts:60` `idle: layers.length === 0`, and `layers.ts:32` `if (!entry || !isDrawable(entry.el, entry.frames)) continue;`. When a clip is on the timeline at `t` but its element is missing or has no data yet (the exact stall AC-015 must see, for example at a clip boundary), `layers` is empty, `idle` is true, and `frame-stats.ts:61` `if (idle) seg.slots.add(slotOf(us));` marks the slot as presented. Result: fps overstated and the drop hidden. Fix: `idle` must mean "no video clip is wanted at `t`" (`activeVideoAt(idx, t)` empty), not "nothing drawable". Mutation in scratch: `idle: false` and `idle: true` both leave 92/92 green, so nothing in the unit suite pins the definition (T2, T5).
- **M-2. A stalled track is hidden while another track updates.** `frame-stats.ts:60` adds one slot per content frame whatever the layer, so with 2 video tracks a slot counts as presented if either layer got new content (stated ruling: "two layers count once"). The perf guard does not close this: `preview-playback.spec.ts:~92` uses `presentedPerTrack = decoderFramesPresented / VIDEO_TRACKS`, an average, and tolerates 5 %. One track stalling 5 % of the run moves the average by 2.5 %, which passes; the decoder drop assert allows 5 % too. The tolerance equals the AC-015 limit, so up to the limit can be lost unseen. Fix, cheap: assert per-track decoder counts (min over tracks), or count a slot as dropped when any wanted layer had no new content. Until then the M1 run (T-025) should read `decoder.presented` and `dropped` per track in `PERF_JSON`, not only the pass or fail.
- **M-3. The slot-edge bias is not pinned.** `frame-stats.ts:28` `SLOT_EDGE_BIAS_US = 1_000`. Scratch test with frames exactly on slot edges (`k * 1e6 / 30`, clock 1 ms later, 10 s): with the bias 300 presented, 0 dropped; with `SLOT_EDGE_BIAS_US = 0` 291 presented, 9 falsely dropped. The existing suite stays green without the bias (offsets 2 ms, 5 ms and a 1 ms sweep never sit on the edge in float). Add that edge test (T2).

## Low
- **L-1. `idle` slots count as presented, so fps includes gaps.** `frame-stats.ts:61`. Defensible ("nothing to drop"), but a project with gaps reports an fps that is not decoded frames. Say so in the AC-015 definition. Keep fps/drop as separate numbers; with a 30 fps grid `fps` is roughly `30 * (1 - drop)`, so the 28.5 and 5 % limits are the same test.
- **L-2. The R-1 e2e checks `contextLost` and `glErrors` of the second engine, no draw.** `test-hooks.ts:33-36`. Enough to catch the shader compile failure; a real StrictMode double effect (bridge subscriptions, ref handling in `use-preview-engine.ts:25-28`) is not covered. Dev raised it as open question 1; I agree with "not now".
- **L-3. Mapping ignores speed.** `layers.ts:24` `timelineStartUs + (mediaTimeUs - sourceInUs)`. Stated ruling (no speed field today). Pin with a note where a speed feature lands.

## Tech debt
- `frame-stats.ts` per-slot measure vs sources at another frame rate (24 fps in 30 fps project shows about 20 % "dropped"): dev's Known gap; decide with P14 or the first mixed-rate feature.
- Counter measures cadence only; a video that lags the clock by 100 ms but updates every slot reports 0 drops (see Declined to judge).

## Declined to judge
- A/V sync lag (content time vs audio clock) is not part of AC-015 (fps and drop only); not checked.
- Whether 120 lost frames (about 2 s) is the right stop limit: no measured restore times (dev open question 2).
- The M1 8 GB result: only M2 numbers exist; no AC PASS claim from this review.
- `job-runner.test.ts` timing flake seen by the dev (not P07); the 92 preview tests I ran were green.

## Positive observations
- RED and mutation logs in the dev report are real: I reproduced R-1, R-2, R-5 and the never-drops mutation as red.
- The perf spec separates "counter bug" from "real loss" in the assert messages.
- Failure codes only in logs; files under 200 lines (largest `playback-controller.ts` 192).

## Recommended actions
1. M-1: redefine `idle` as "no wanted video clip at t" and add a controller-level or renderer-level test that fails for `idle: false` and `idle: true`.
2. M-2: per-track decoder assert (min over tracks) in the perf spec, before the M1 run is accepted for AC-015.
3. M-3: add the exact-slot-edge test.
4. PM: keep AC-015 "met on M2, not verified" until M-1 and M-2 are closed and the M1 session ran.

## Questions for the user
1. Should M-1 and M-2 be fixed before the T-025 M1 session, or does the owner accept running M1 on the current counter and reading decoder numbers by hand?
   - Khuyến nghị: fix M-1 and M-2 first (small, about 20 lines plus 2 tests); the M1 run is the one that decides AC-015 and should use a counter that cannot hide a stall.
   - Hệ quả nếu chọn sai: an M1 run passes at 5 % loss that the counter did not see, and AC-015 is counted as verified wrongly (or, the other way, a re-run costs another M1 session).
   - Độ tin cậy: cao for M-1 (code path read and mutation shown), trung bình for M-2 (arithmetic from the spec's average, not observed on hardware).
