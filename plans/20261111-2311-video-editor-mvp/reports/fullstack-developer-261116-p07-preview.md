## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261116-p07-preview.md
- Phase: phase-07-preview-engine · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (perf measured on M2 16 GB only; AC-015/AC-016 NOT claimed PASS, see Perf)
- Tasks: clock: done · video pool: done · pass stubs: done · compositor + audio engine + engine: done · preview panel + transport + hooks: done · e2e frame code: done · perf AC-015/016: done (numbers recorded, M2 only)
- Files changed (all within OWNED: yes):
  - new `src/renderer/preview-engine/` (21 files, each <= 199 lines): `preview-engine.ts`, `engine-types.ts`, `engine-debug.ts`, `video-pool.ts`, `frame-plan.ts`, `frame-renderer.ts`, `frame-ready.ts`, `frame-stats.ts`, `clock.ts`, `layout.ts`, `layers.ts`, `canvas-size.ts`, `media-host.ts`, `audio-engine.ts`, `gl-compositor.ts`, `gl-program.ts`, `gl-shaders.ts`, `passes/{color-adjust-pass,transition-pass,overlay-pass}.ts`, `audio/audio-gain-plan.ts`
  - new/changed `src/renderer/features/preview/`: `index.tsx` (changed), `PreviewPanel.tsx`, `Transport.tsx`, `derived-probes.tsx`, `use-preview-engine.ts`, `use-transport-keys.ts`, `playback-bridge.ts`, `transport-model.ts`, `engine-registry.ts`, `test-hooks.ts`, `preview.css`, `locales/{vi,en}.json`
  - changed `src/renderer/features/timeline/TimeRuler.tsx` (ruler scrub moved to window listeners, see Rulings 11)
  - tests: `tests/unit/renderer/preview/` (9 test files + `frame-plan-fixtures.ts`), `tests/e2e/preview/{playback.spec.ts,transport.spec.ts,preview-helpers.ts}`, `tests/perf/preview-playback.spec.ts`
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Tests: `npm run test:unit` exit 0, 101 files / 847 tests passed (preview folder: 9 files / 49 tests) · e2e: `env -u ELECTRON_RUN_AS_NODE npm run test:e2e -- tests/e2e/preview` exit 0, 11 passed (also `--repeat-each=3`: 33 passed, exit 0) · Perf: `npm run test:perf -- tests/perf/preview-playback.spec.ts` exit 0, 2 passed · Release gate: `rm -rf out && npm run build && npm run check:test-hooks` exit 0 ("no test hooks in .../out") · Type-safety scan on 46 changed/new TS files: 0 findings
- Not run: M1 8 GB perf (machine not available); audio checked as graph state only (AudioContext `running`, 1+ `MediaElementAudioSourceNode`), not by ear; `webglcontextlost`/`restored` recovery has no test (handler written, path never exercised); seek-while-playing latency not measured (AC-016 numbers are paused seeks, as in the P00 spike); 3-text-layer variant of AC-015 (P14).
- RED evidence (first run before the code in each case):
  - clock, frame-plan, video-pool, pass stubs, layout, frame-stats, transport-model, playback-bridge: first run `Test Files 1 failed, no tests` (module missing) → pass after the module was written.
  - e2e (before engine/panel/hooks existed): `npm run test:e2e -- tests/e2e/preview` exit 1, `4 failed`, `TypeError: Cannot read properties of undefined (reading 'assetsWithProxy')` (hook `getPreviewDebug` absent). Output kept in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/p07-red-e2e.txt`.
  - Bugs found by the e2e/perf runs, each with a red test before the fix:
    - pool seek in flight not reported again: `test_videoPool_a_second_sync_during_a_seek_still_reports_that_seek_as_pending` red `expected [] to have a length of 1 but got +0`.
    - audio-only clip wait ran into the 2 s timeout (AC-016 first run: p50 2004 ms, p95 2005 ms): `test_videoPool_seek_of_a_clip_that_is_not_drawn_is_not_awaited` red `expected [ Promise, Promise ] to have a length of 1 but got 2` → after fix p95 32.1 ms.
    - black first frame (6 of 8 fresh launches, traced: draw ran with `seeking=true, readyState=1` although rVFC had delivered the frame): `test_layers_isDrawable_*` red (4 failed, function missing) → 33/33 e2e pass after.
    - playback restarted at the end (e2e `test_preview_play_to_the_end_stops_on_the_last_frame` red `Expected: 2000000 Received: 0`) → fixed in `playback-bridge.ts` + order in `endPlayback`. Honest note: the unit test `test_playbackBridge_engine_end_does_not_restart_playback` was written after the e2e failure and its red was "module missing"; the bug-level red is the e2e one.
- Contract: `src/renderer/preview-engine/engine-types.ts` (PreviewEngine exactly as in the phase) and stubs with the exact phase signatures: `passes/color-adjust-pass.ts` (`COLOR_ADJUST_GLSL`, `colorAdjustUniforms`), `passes/transition-pass.ts` (`transitionStateAt`), `passes/overlay-pass.ts` (`OverlayBitmap`, `overlayBitmapsAt`), `audio/audio-gain-plan.ts` (`clipGainAt`). Test hooks (compiled out of release): `capturePreviewFrame(tUs,w,h)`, `getPreviewStats()`, `seekAndWait(tUs)` → ms, plus `getPreviewDebug()`.
- Rulings: see section Rulings
- Needs outside OWNED: none required for function. Doc follow-ups (not mine): see Deferred.
- Unblocks: P09 (hook `capturePreviewFrame`, golden capture at preset size), P10 (replace `overlay-pass.ts`), P11 (replace `audio-gain-plan.ts`), P12 (replace `color-adjust-pass.ts`, `transition-pass.ts`), P14 (perf rerun).
- Deferred / known gaps: see section Deferred

## Perf (this machine: Apple M2, 8 cores, 16 GB; NOT verified on M1 8 GB)
Run command: `npm run test:perf -- tests/perf/preview-playback.spec.ts` inside the out/ lock. Scene: V1 + V2 six 10 s clips each (1080p30 proxies of `coded-1080p30-h264-10s`), V1 keeps its audio, V2 silent, A1 = 60 s of `music-7min.m4a` (two audio sources at any time), real transport, 60 s.

| Check | Measured (final run) | Threshold | Note |
|---|---|---|---|
| AC-015 fps | 29.92 | >= 28.5 (30 x 0.95) | content is 30 fps, so rate can only be reduced by drops |
| AC-015 dropped | 4 of 1799 slots = 0.22% | <= 5% | first run (before the audio fix) 30 of 1799 = 1.67% |
| AC-016 seek | p50 15.7 ms, p95 32.1 ms, max 85.4 ms (50 seeded seeks, paused, to drawn frame + 1 rAF) | p95 <= 200 ms | same order as the P00 spike (p95 31.8 ms) |

loadavg during the runs 2.4 (other work on the machine). These are M2 numbers and do not close AC-015/AC-016 (ADR-001 condition 6, P14).

## Behaviour decisions (how it works)
- Clock: `AudioContext.currentTime` drives playback (`clock.ts`); a `<video>` that drifts more than 1 frame gets one hard seek, at most once per 300 ms per element. No `playbackRate` nudging (P00 spike finding 3). Sound goes through one `GainNode` per pooled element (`audio-engine.ts`); elements are never muted (spike finding 2).
- Pool (`video-pool.ts`): one element per wanted clip (active, or the next clip prerolled paused on its first frame 1 s before its start); elements recycled; cap = 2 per video track + 1 per audio track (`maxPoolElements`); active clips first, then upcoming by start. Only `beto-media://local/...` URLs validated with `fromMediaUrl` are ever loaded.
- Paused seek: parks the element 1 ms inside the target frame, waits for the rVFC frame whose `mediaTime` is within half a frame, then draws. Elements are kept in a 1 px invisible host in the document (class in `preview.css`; CSP forbids inline styles).
- Stats (`frame-stats.ts`): project frame-grid slots; a slot is "presented" when a draw in it carried a new decoded frame; seeks restart the segment.

## Rulings
1. Ruling: `createPreviewEngine(canvas, opts?)` takes an optional 2nd argument (`onTime`, `onEnded`, `mediaHost`) and the returned handle has extra `getTimeUs/isPlaying/debug` · because the phase Interface has no way to write the playhead back to `playbackStore` · cost if wrong: none for callers using the phase type (additive).
2. Ruling: clip lookup looks 2 us ahead (`EDGE_TOLERANCE_US`), per lane the clip active 2 us ahead wins, else the one active now · because P05 edge-stuck starts can sit 1 us off the 30 fps grid (33333 vs 33334); tests: `test_framePlan_clip_starting_1us_after_a_grid_frame_owns_that_frame`, `test_framePlan_no_gap_at_a_cut_between_touching_clips_around_an_odd_frame` (every microsecond 33320..33350, touching and with a 1 us hole) · cost if wrong: a clip could appear <= 2 us early (invisible).
3. Ruling: AC-015 fps threshold is `fps >= 30 x 0.95 = 28.5` plus `dropped <= 5%` · because content is 30 fps CFR, a literal "fps >= 30" cannot be measured as a rate (spike ruling for E1); fps = presented slots / elapsed · cost if wrong: an owner who wants a strict 30.0 would need a different metric.
4. Ruling: a layer is drawable when `readyState >= 2` OR rVFC already presented a frame (`isDrawable`) · because traced in e2e: right after a seek Chromium still reports `seeking=true, readyState=1` though the sought frame was delivered (black preview in 6 of 8 runs otherwise) · cost if wrong: a stale frame could be drawn if rVFC fired for an earlier frame; the seek wait compares `mediaTime`, and 33 e2e runs decode the right frame.
5. Ruling: pool is per clip (not per lane); a clip on a hidden video track still gets an element when audible (sound is not hidden) · because `buildTimelineIndex` keeps hidden-track clips in the audio lane · cost if wrong: one extra element.
6. Ruling: seeks of clips that are not drawn (audio-track clips, hidden-track clips) are not awaited · because an audio-only element never fires rVFC: every seek hit the 2 s timeout (AC-016 p95 2005 ms) · cost if wrong: none (nothing to draw).
7. Ruling: `captureFrame` retries up to 5 times when a project/proxy update re-seeks it · because the panel feeds `setProject` from effects and the derived store, which can land during a capture · cost if wrong: a capture could throw `PREVIEW_SUPERSEDED` after 5 supersessions.
8. Ruling: derived URLs are read through one invisible `Probe` component per asset (`derived-probes.tsx`) · because `derived-store` exports only the per-asset hook `useDerived`, no subscribe (not mine to change) · cost if wrong: one tiny component per asset.
9. Ruling: `PreviewStage` is keyed by project id, so opening another project gets a new canvas, engine and pool · because the engine interface has no "clear"; edits keep the same id so nothing is rebuilt on edit · cost if wrong: a short black flash on project switch.
10. Ruling: `clipGainAt` stub returns 1, so `Track.gainDb`/`Clip.gainDb` are not applied until P11; muted tracks and `audioEnabled=false` are already silent (they are not in the audio lane) · because the phase says stub = 1 · cost if wrong: none until P11.
11. Ruling (TimeRuler, the only edit outside the preview folders): replaced pointer capture (`setPointerCapture`, `hasPointerCapture` in `onPointerMove`) with `window` listeners filtered by `pointerId`; a move with `buttons === 0` seeks there and ends the scrub; the listeners are removed on `pointerup`, `pointercancel` and unmount (`useEffect` cleanup); the `onPointerMove` prop is gone (about 40 lines in `TimeRuler.tsx`, `memo` + `useEffect/useRef` imports) · because DEVELOPMENT_GUIDELINES says to do it in P07 if scrubbing needs it, and every scrub move now triggers a heavy preview seek · cost if wrong: none; covered by `test_preview_ruler_scrub_follows_the_pointer_off_the_ruler_and_ends_on_a_move_without_buttons`.
12. Ruling: canvas backing store = css width x devicePixelRatio, capped at the project width, in the project aspect; captures render in a separate offscreen framebuffer at the requested size (1920x1080 in the e2e, not the canvas size) · because golden tests need preset resolution (Key Insights) · cost if wrong: none.
13. Ruling: the 4th hook `getPreviewDebug` (pool/audio/GL counters) was added beyond the 3 required · because the e2e needs "no leak", "audio graph exists" and "proxies seen by the engine" · cost if wrong: none (compiled out; `check:test-hooks` exit 0).

## e2e coverage (`tests/e2e/preview`, 11 tests, exit 0)
`test_preview_seek_shows_frame_code_of_target_frame` (frame 150, 1920x1080, decodes 150 +/- 0), `test_preview_upper_track_covers_lower` (decodes 90, the upper track), `test_preview_hidden_track_not_drawn` (decodes 30), `test_preview_webgl_upload_from_beto_media_succeeds` (the test `media-protocol.ts` asks the preview phase to add), `test_preview_cut_between_touching_clips_shows_the_first_frame_of_the_next_clip` (59 then 150), `test_preview_play_button_advances_playhead_through_web_audio_and_pause_stops_it`, `test_preview_space_key_toggles_play`, `test_preview_arrow_keys_step_one_frame_and_pause`, `test_preview_play_to_the_end_stops_on_the_last_frame`, `test_preview_pool_stays_within_two_elements_per_video_track_while_crossing_cuts`, `test_preview_ruler_scrub_follows_the_pointer_off_the_ruler_and_ends_on_a_move_without_buttons`. Frames are decoded with `decodeFrameCode` from `scripts/fixtures/frame-code.mjs` after `vendor/ffmpeg/bin/ffmpeg` turns the captured PNG into a gray plane (same method as `fixture-verify.mjs`). No bin item is located by text (all state through hooks / test ids).

## Deferred / known gaps
- Run on M1 8 GB (ADR-001 condition 6) and the 3-text-layer AC-015 variant: P14.
- `webglcontextlost` recovery: handler (`gl-compositor.ts`) re-inits the program and redraws on `restored`; no test, because a lost context cannot be forced reliably in e2e here.
- The playhead in `playbackStore` is not reset when another project is loaded (P01 store, not mine); the engine clamps its own position to the new duration but the store keeps the old value until the next seek.
- Docs/comments now stale, owned by others: `docs/DEVELOPMENT_GUIDELINES.md` line 13 ("`TimeRuler.tsx` still uses pointer capture only") and `src/main/media/media-protocol.ts` comment "Still to add by the preview phase: test_preview_webgl_upload_from_beto_media_succeeds" (now exists). Need `docs-manager` / P03-P04 owner.
- Process note: while orienting I ran one read-only `git status` (output cut to its first line) in a compound command before re-reading your "no git command" rule; it changed nothing. I held the out/ lock only inside my own runs and always released it (the lock directory was absent at every check).
- Release build left in `out/` (built without test hooks by the final gate); the next `test:e2e` rebuilds with hooks.

## Unresolved questions
1. AC-015 reads "fps >= 30 and dropped <= 5%". Content is 30 fps, so I check `fps >= 28.5` and `dropped <= 5%`. Accept this reading?
   - Khuyến nghị: accept (same reading as the P00 E1 ruling); write it into AC-015 wording at P14.
   - Hệ quả nếu chọn sai: a literal "fps >= 30.0" fails on any real run (29.92 here), so a correct engine would look broken.
   - Độ tin cậy: trung bình-cao.
2. The numbers above are from an M2 16 GB with loadavg ~2.4. When is the M1 8 GB run planned (P14 only, or earlier)?
   - Khuyến nghị: run `tests/perf/preview-playback.spec.ts` once on the M1 before P09 builds on this engine; no code change needed.
   - Hệ quả nếu chọn sai: if the M1 misses the thresholds, a late discovery costs a pool/seek redesign during P14.
   - Độ tin cậy: trung bình (M2 margin is large: 0.22% drops vs 5%, p95 32 ms vs 200 ms).
3. `playbackStore` keeps the old playhead when a project is closed/opened. Who resets it (P01 store owner, or the project open flow)?
   - Khuyến nghị: reset to 0 in `projectStore.load/close` consumers (P03 project-actions) or add `playbackStore.reset()` in P01; not in the preview.
   - Hệ quả nếu chọn sai: a second project opens with the playhead past its end; the engine clamps, the ruler/timecode show the stale value.
   - Độ tin cậy: cao.
4. `Track.gainDb` is ignored until P11 (`clipGainAt` stub returns 1). Is that acceptable for the P07 hand-off?
   - Khuyến nghị: yes; P11 owns the formula (clip dB, track dB, fades) and replaces the stub body only.
   - Hệ quả nếu chọn sai: a user who lowers a track gain hears no change in preview until P11 lands.
   - Độ tin cậy: cao.

---

# Fix round 1 (code review H1, M1-M5, L6)

Review: `code-reviewer-261116-p06-p07.md`. Status: completed. No git command was run. Everything is inside OWNED.
Raw logs in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/`: `red-controller.log`, `e2e-red-h1.log`, `e2e-red-m5.log`, `e2e-green.log`, `e2e-green-r3.log`, `perf-green.log`, `g-final.txt`.

## Structure change (needed to test M1-M4 and keep files under 200 lines)
- `preview-engine.ts` 199 -> 109 lines. The transport state machine moved to `playback-controller.ts` (199), with the clock, renderer, audio and rAF injected, so fakes can drive it.
- New small modules: `capture-retry.ts` (M4 policy), `frame-failures.ts` (M3 counters), `report-code.ts` (the only console write, code-only, once per code per engine), `gl-textures.ts` (texture ownership, M5/H1).
- `video-pool.ts` untouched (190).
- Behaviour was moved verbatim first; the new tests ran RED against that verbatim copy, then the fixes went in.

## H1 stale frame after element recycle (HIGH)
- Cause: the texture record outlived the clip, and the new clip's rVFC counter restarted at 0 and reached the same `frameId`, so the upload was skipped.
- Change: when the pool releases an element, its texture is deleted. `preview-engine.ts:41-44` calls `gl.releaseTexture(el)` from `onRelease`. `gl-compositor.ts:30,163` and `gl-textures.ts` `release()` implement it. A recycled element starts from a blank record (`frameId -1`), so the first draw always uploads. No pool-wide counter was needed.
- RED unit (stub WebGL, `gl-compositor.test.ts`): `TypeError: gl.releaseTexture is not a function` (test_glCompositor_recycled_element_uploads_again_after_releaseTexture).
- RED e2e (`pool-and-context.spec.ts`, `e2e-red-h1.log`): `Expected: 96  Received: 225`. Clip 4 drew clip 1's frame.
- GREEN: `npm run test:unit -- tests/unit/renderer/preview` exit 0, 73 passed. `env -u ELECTRON_RUN_AS_NODE npm run test:e2e -- tests/e2e/preview` exit 0, 13 passed.

## M1 seek during a pending play() left "playing" with no clock
- Change: `playback-controller.ts:120` restarts after a seek when `playing` (was `clock.isRunning()` before the seek). Stats `start` when the clock was not running, `discontinuity` otherwise.
- RED: `test_playbackController_seek_while_play_is_waiting_for_audio_still_starts_the_clock_at_the_seek_target`: `expected false to be true` (clock.isRunning).
- Guards that were already green and stay green: seek while running; pause after a seek during resume keeps the clock stopped.
- GREEN: same unit command, exit 0.

## M2 settle after dispose() could create elements and an AudioContext
- Change: `playback-controller.ts:45` `settle` returns before `renderer.sync` when disposed. `seek` (:112), `play`, `refresh` (:182) are no-ops. `captureFrame` throws `PREVIEW_DISPOSED` (:160, and inside `capture-retry.ts`). `audio-engine.ts:30,34,84`: a disposed audio engine never opens a context.
- RED: `expected [ +0 ] to deeply equal []` (sync called after dispose, x3 tests), `promise resolved ... instead of rejecting` (capture after dispose), `test_audioEngine_resume_and_attach_after_dispose_open_no_new_context` failed (second `AudioContext` created).
- GREEN: unit exit 0.

## M3 no error containment in the rAF loop, draw without catch
- Change: `playback-controller.ts:63-95`. `tick` wraps sync and draw. A failing frame is skipped and the loop stays alive. `settle` never rejects. After 120 consecutive failures (`frame-failures.ts`) playback stops cleanly: `playing=false`, clock stopped, stats stopped, position kept, `onEnded` then `onTime`. A successful draw resets the streak. Codes: `PREVIEW_FRAME_FAILED`, `PREVIEW_SETTLE_FAILED`, `PREVIEW_RENDER_FAILED`, logged once each. `debug().renderErrors` is new (`engine-debug.ts`, `engine-types.ts`).
- RED: `expected [Function] to not throw an error but 'Error: boom' was thrown`; `expected "vi.fn()" to not be called at all, but actually been called 1 times` (unhandled rejection from draw); persistent-failure and recovery tests failed (`Error: boom` escaped from the frame callback).
- GREEN: unit exit 0 (4 M3 tests).

## M4 captureFrame ignored a failed settle
- Change: `capture-retry.ts`: a settle that finished without its frame (not superseded) is retried once, then `PREVIEW_FRAME_TIMEOUT`. Superseded retries are kept (5).
- RED: `promise resolved "'data:image/png;base64,AA=='" instead of rejecting`; `expected 1 to be 2` (no retry).
- GREEN: unit exit 0.

## M5 GPU textures and bitmaps never freed; restore had no try/catch; context loss untested
- Change:
  - `gl-textures.ts` (new): video textures freed on release; overlay textures in an LRU capped at 8 and deleted on eviction; `reset()` on context loss; `disposeAll()`.
  - `gl-compositor.ts`: `onLost` drops GL state (:67-74), `onRestored` is in try/catch and calls the new hook `onRestoreFailed` (:80, stays lost, no throw into the browser), `dispose()` deletes textures and program and calls `loseContext()` (:170-172), a closed overlay bitmap (size 0) is skipped.
  - Ownership is documented in `passes/overlay-pass.ts`: the producer (P10) owns and closes the ImageBitmap, the compositor owns only its texture.
  - Engine reports `PREVIEW_GL_CONTEXT_LOST` and `PREVIEW_GL_RESTORE_FAILED`; restore redraws via `controller.refresh()`.
- RED unit (`gl-compositor.test.ts`, 6 of 8 failed): `expected +0 to be 3` (dispose deletes no textures), `expected 12 to be less than or equal to 8`, `expected 1 to be +0` (closed bitmap uploaded), `expected [Function] to not throw an error but 'Error: PREVIEW_GL_UNAVAILABLE' was thrown` (failed restore).
- e2e `test_preview_context_lost_and_restored_draws_the_frame_again` (real `WEBGL_lose_context` through new test hooks `losePreviewContext` / `restorePreviewContext`) passed on the first real run (`e2e-red-m5.log`, exit 0). The happy restore path already worked; this e2e is a regression guard, and the red evidence for M5 is the unit tests above. It also checks that a capture while lost fails with `PREVIEW_GL_UNAVAILABLE`.
- GREEN: unit exit 0; e2e exit 0.

## L6 TimeRuler comment vs behaviour
- Change: `TimeRuler.tsx:39`. Code kept (a new press ends whatever scrub is active, so a second finger takes over); the comment now says so. No behaviour change, so no new test.

## Gates (all run in this session)
- `npm run lint` exit 0
- `npm run typecheck` exit 0
- `npm run test:unit` exit 0, 104 files, 884 passed (preview: 12 files, 73 tests; was 9 files, 49)
- `env -u ELECTRON_RUN_AS_NODE npm run test:e2e -- tests/e2e/preview` exit 0, 13 passed (was 11)
- same with `--repeat-each=3` exit 0, 39 passed
- `env -u ELECTRON_RUN_AS_NODE npm run test:perf -- tests/perf/preview-playback.spec.ts` exit 0. Machine M2 (Apple M2, 8 cores), NOT verified on M1 8 GB, so not an AC-015/016 PASS claim:
  - AC-015: fps 29.87, presented 1792, dropped 7 (0.39 %), thresholds fps >= 28.5, drop <= 5 %
  - AC-016: 50 seeks, p50 29.5 ms, p95 32.1 ms, max 95 ms, threshold 200 ms
- Final gate `rm -rf out && npm run build && npm run check:test-hooks` exit 0 ("no test hooks in .../out"), run last, after all edits.
- Every e2e, perf and build run was inside the `onadate-out.lock` wrapper.
- Type-safety scan on the 20 changed or new TS files: 0 critical/high; 5 low `as` casts, all in test fakes (stub DOM objects).
- Mid-round typecheck and unit failures in `tests/**/relink*` and `path-guard.test.ts` belonged to the P06 developer's work in progress; they were gone in the final runs.

## Rulings
- Ruling: H1 fixed by freeing the texture on pool release, not by a pool-wide frame counter · because the compositor, not the counter, is the thing that keeps stale state, and a counter would still leave the old texture alive · cost if wrong: one `createTexture` per recycle (measured: perf p95 unchanged).
- Ruling: after 120 failed frames playback stops through `onEnded` · because the UI needs a paused state and there is no separate error callback in `PreviewEngineOptions` · cost if wrong: the store sees an "ended" at a mid-timeline position (the bridge then writes the position, so the playhead stays).
- Ruling: `report-code.ts` writes with `console.warn` and one `eslint-disable no-console` · because the renderer has no logger and logs must carry codes · cost if wrong: swap that single function for a logger.
- Ruling: L6 resolved by fixing the comment, not the code · because taking over on a second pointer is harmless and simpler · cost if wrong: a second finger interrupts a scrub.

## Known gaps
- Context-loss recovery while playing is not exercised in e2e (only paused); the compositor skips draws while lost and the loop continues, and `refresh()` redraws on restore only when stopped.
- `check:test-hooks` matches only the `__beto*Test|__TEST_HOOKS__` markers, not the hook names (L9 of the review, not part of this round).

## Unresolved questions
1. A persistent render failure ends playback through `onEnded`. Should the engine get a dedicated `onError(code)` option so the UI can show a message?
   - Khuyến nghị: yes, in a later UI phase; the UI only needs one optional callback and a toast string.
   - Hệ quả nếu chọn sai: the user sees playback stop with no explanation (code appears only in the console).
   - Độ tin cậy: trung bình.
2. The overlay texture cap is 8 and applies to P10's text and subtitle bitmaps. Is that enough?
   - Khuyến nghị: keep 8 until P10 shows how many overlays are on screen at once; the constant is `OVERLAY_TEXTURE_CAP` in `gl-textures.ts`.
   - Hệ quả nếu chọn sai: more than 8 simultaneous overlays would re-upload every frame (visible as dropped frames, not as wrong output).
   - Độ tin cậy: trung bình.
3. Should P10 be told that it must `close()` its ImageBitmaps and make a new one only when the text changes?
   - Khuyến nghị: yes, the rule is now written in `passes/overlay-pass.ts`; add it to the P10 brief.
   - Hệ quả nếu chọn sai: bitmaps leak in the renderer process during long edits with subtitles.
   - Độ tin cậy: cao.

---

# Fix round 2 (re-review R-1, R-2, R-5, perf test name)

Source: "Re-review 1" in `code-reviewer-261116-p06-p07.md`. Status: completed. No git, no `rm`, no shell lock loop; builds only through `e2e:locked`, `perf:locked`, `gate:release`.
Logs (scratchpad `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/`): `red2-r1.log`, `red2-r5r2.log`, `mut-r2.log`, `e2e-red2-r1.log`, `e2e2-green.log`, `e2e2-green-r3.log`, `perf2-green.log`, `g2-final.txt`.

## R-1 (Medium) loseContext() in dispose broke StrictMode
- Choice: `dispose()` frees textures and the program but no longer calls `loseContext()`. Not a fresh canvas per effect run, because that needs a keyed canvas in `PreviewPanel` plus a remount of the `<video>` host for no gain: a context is released with its canvas element anyway.
- Change: `gl-compositor.ts:172` (the call is replaced by a comment saying why). Test hooks now also have `remountPreviewEngine` (`features/preview/test-hooks.ts:29`, compiled out of release).
- Fake GL now models a browser: after `loseContext()`, `create*()` returns null, `getExtension()` returns null, and the canvas keeps returning the same lost context (`tests/unit/renderer/preview/fake-gl.ts`).
- RED unit (`red2-r1.log`):
  - `test_glCompositor_a_new_compositor_on_the_same_canvas_after_dispose_draws`: `Error: PREVIEW_GL_UNAVAILABLE`
  - `test_glCompositor_dispose_deletes_every_texture_and_program_but_leaves_the_context_alive`: `expected 1 to be +0`
- RED e2e (`e2e-red2-r1.log`): with the `loseContext()` line put back temporarily, `test_preview_engine_recreated_on_the_same_canvas_after_dispose_gets_a_working_context` fails in real Chromium with `Error: page.evaluate: Error: PREVIEW_SHADER_COMPILE_FAILED`. The line was removed again; `rg` shows no mutation text left.
- The M5 context-loss e2e is unchanged and still uses `WEBGL_lose_context` through the test hook, not through dispose.
- I did not run a dev build with StrictMode; the e2e hook reproduces its dispose-then-create sequence on the production bundle.

## R-2 (Low) the `gl.releaseTexture(el)` line had no unit test
- Change: the pool glue moved out of `preview-engine.ts` into `pool-deps.ts` (`buildPoolDeps`: audio attach/gain/detach, `releaseTexture`, remove). `preview-engine.ts:38-46` builds the pool from it. New `tests/unit/renderer/preview/pool-deps.test.ts` drives a real `createVideoPool` with fake elements: when a clip's element is released the log is `['gain:0','releaseTexture']`.
- RED: the module did not exist (`Cannot find module .../pool-deps`).
- Mutation (`mut-r2.log`): removing `p.gl.releaseTexture(el)` in `pool-deps.ts` gives 2 red (`expected [ 'gain:0' ] to deeply equal [ 'gain:0', 'releaseTexture' ]`); restored, 2 green.
- Residual: deleting the `buildPoolDeps(...)` call in `preview-engine.ts` is still only caught by the e2e `test_preview_recycled_video_element_shows_the_new_clip_not_the_previous_one`.

## R-5 (Low) a context that never restores must stop playback
- Change: new `play-frame.ts` (`renderPlayFrame`): while the compositor is lost the frame is a failure with code `PREVIEW_GL_LOST` (pool and audio still sync to the clock), and a draw that resolves false while lost no longer resets the streak. `playback-controller.ts:61,82` uses it and passes the code to `frame-failures.ts:16`. `frame-renderer.ts:34` exposes `isLost`. After 120 lost frames: `playing=false`, clock and stats stopped, position kept, `onEnded` then `onTime`, codes `PREVIEW_GL_LOST` and `PREVIEW_RENDER_FAILED`.
- RED (`red2-r5r2.log`): `test_playbackController_context_lost_for_120_frames_stops_playback_cleanly_and_reports_codes`: `expected true to be false` (still playing over a black canvas).
- Guards added and green: restore before the limit keeps playing and resets the streak; a lost context still syncs the pool.
- Size: `playback-controller.ts` 199 -> 192 lines (the frame step moved out).

## Perf test name
- `tests/perf/preview-playback.spec.ts:65-66`: renamed to `test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct`, with a one-line comment citing the owner decision 2026-11-16 Q3. No `ge_30` left in `src`, `tests` or `scripts`. Plan files `phase-07-preview-engine.md:57` and `phase-14-i18n-ux-polish-usability-perf.md:28` still mention the old name; they are read-only for me (PM to update).

## Gates (run after the last edit)
- `npm run lint` exit 0
- `npm run typecheck` exit 0
- `npm run test:unit` exit 0: 105 files, 902 passed (preview folder 13 files, 79 tests)
- `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked -- tests/e2e/preview` exit 0: 14 passed
- same with `--repeat-each=3` exit 0: 42 passed
- `npm run perf:locked -- tests/perf/preview-playback.spec.ts` exit 0, machine M2 (not M1 8 GB, so no AC PASS claim):
  - AC-015: 29.92 fps, 4 of 1795 dropped (0.22 %), thresholds fps >= 28.5, drop <= 5 %
  - AC-016: p50 30.2 ms, p95 32.0 ms, max 87.7 ms (50 seeks)
- `npm run gate:release` exit 0 ("no test hooks in .../out"), run last.
- Type-safety scan on the 13 changed or new TS files: 4 low, all `as` casts in test fakes.
- Files: all under 200 lines (largest `video-pool.ts` 190, `playback-controller.ts` 192). All changes are inside OWNED.

## Rulings
- Ruling: R-1 fixed by not calling `loseContext()` in dispose, not by a fresh canvas per effect run · because a context is freed with its canvas and the keyed-canvas route touches the panel and the media host · cost if wrong: the GPU context of a discarded canvas lives until the element is garbage collected.
- Ruling: while the context is lost, playback keeps syncing the pool and audio for up to 120 frames and then stops · because a driver restore usually takes well under 2 s and sound should not cut during it · cost if wrong: a slow restore (over about 2 s at 60 Hz) stops playback; the user presses Play again.
- Ruling: R-2 pinned by extracting `pool-deps.ts` instead of an engine-level DOM test · because `createPreviewEngine` needs `document`, `ResizeObserver` and `AudioContext` and the unit env is node · cost if wrong: the one-line `buildPoolDeps(...)` call is covered only by the e2e.

## Unresolved questions
1. Should the e2e `remountPreviewEngine` check be replaced by a real `npm run dev` smoke (StrictMode on) in CI?
   - Khuyến nghị: no for now; the hook runs the same dispose-then-create sequence on the production bundle and costs nothing; add a dev-server smoke only if another dev-only bug shows up.
   - Hệ quả nếu chọn sai: a StrictMode-only regression other than the context (for example a double bridge subscription) would pass CI and appear only in `npm run dev`.
   - Độ tin cậy: trung bình (no dev build was run).
2. Is stopping after 120 lost frames (about 2 s) the right limit for a context that is slow to restore?
   - Khuyến nghị: keep 120 until real GPU resets are seen; the constant is `MAX_CONSECUTIVE_FRAME_FAILURES` in `frame-failures.ts`.
   - Hệ quả nếu chọn sai: too low, playback stops during a normal restore; too high, the user watches a black canvas longer.
   - Độ tin cậy: thấp (no measurement of real restore times).
3. Plan files `phase-07-preview-engine.md:57` and `phase-14-...:28` still name the old perf test.
   - Khuyến nghị: PM updates both to `..._fps_ge_28_5_drop_le_5pct` so the phase commands match the spec name.
   - Hệ quả nếu chọn sai: someone runs `-g` with the old name, finds no test and reads it as a pass.
   - Độ tin cậy: cao.

---

# Fix round 3 (AC-015 frame counter, PM Option A)

Source: `debugger-261118-p07-ac015-frame-drops.md`. Status: completed. No git, no `rm`; builds only through `e2e:locked`, `perf:locked`, `gate:release`.
Logs (scratchpad `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/`): `red3-frame-stats.log`, `mut-r3.log`, `perf3-run1.log` to `perf3-run5.log`, `e2e3-green.log`, `g3-final.txt`.

## Change
- A decoded frame is now counted in the slot of its own content time, not of the audio-clock reading at the animation frame.
  - `video-pool.ts:25-27` (`PoolEntry.mediaTimeUs`, -1 before the first callback). The rVFC loop moved to `decoder-counts.ts` (`watchFrames`, :6-18), which stores the callback's `mediaTime` in microseconds. `video-pool.ts` is 186 lines.
  - `layers.ts:23` `contentTimelineUs(clip, mediaTimeUs, fallback)`: timeline time = `timelineStartUs + (mediaTime - sourceInUs)`; the fallback is the clock time when no callback has reported yet. `layers.ts:34` puts it on `GlLayer.contentUs`.
  - `gl-compositor.ts`: `render()` now returns `{ uploaded, contentUs[] }`, the content time of each layer that really got a new texture. `frame-renderer.ts` `draw()` returns `DrawOutcome { contentUs, idle }` (idle = nothing on screen, a gap). `play-frame.ts` and `playback-controller.ts` pass it on.
  - `frame-stats.ts:28-35,56`: `tick(us, contentUs[], idle)`. `us` (the clock) only bounds the measured range; each content time marks `floor((contentUs + 1 ms) * fps / 1e6)`. The 1 ms bias keeps a frame on an exact slot edge out of the previous slot. Two layers or two source frames in one slot count once. The slot in progress stays uncounted.
- The phase of the video against the slot grid no longer matters; a real gap (no frame with that mediaTime) is still a dropped slot.

## RED
- `test_frameStats_fresh_frames_at_slot_edge_with_quantised_audio_clock_reports_no_drops`, written against the old `tick(us, boolean)` API (`red3-frame-stats.log`): `AssertionError: expected 451 to be less than or equal to 1`; 1 failed, 5 passed.
- The same test (same name) was then migrated to the new API with content times and passes with the fix. Because the new API could not run the old logic, the RED run is on the old signature, as modelled by the debugger (clock floored to 5 333 us steps, offset 2 ms and 5 ms, 60 s).
- New tests, all green (`frame-stats.test.ts`):
  - phase sweep 0..33 ms: max dropped <= 1
  - real gap of 3 missing frames: exactly 3 dropped
  - a 2-frame gap at 34 phases: min 2, max 3 (3 only when the phase leaves slot 0 empty in the model)
  - gap with nothing on screen (`idle`): 0 dropped
  - ticks without content: counted as dropped
  - plus the old cases migrated (two layers in one slot count once, seek discontinuity, stop/start)
- Wiring pinned: `test_playbackController_stats_count_the_content_time_of_each_drawn_frame_not_the_clock_reading`. Mutation (`mut-r3.log`): passing `[]` instead of `outcome.contentUs` gives `expected { fps: +0, presented: +0, dropped: 60 } to match object { presented: 60, dropped: +0 }`; restored, 18 green.
- Also added: `gl-compositor.test.ts` (render reports the content time of uploaded layers only), `layers.test.ts` (2 mapping tests), `video-pool.test.ts` (mediaTime kept, -1 before the first frame), `decoder-counts.test.ts` (2 tests). `FakeEl` in `frame-plan-fixtures.ts` gained rVFC and `getVideoPlaybackQuality`.

## Defense in depth (perf spec)
- `decoder-counts.ts` sums, over every clip an element served, the rVFC presented frames and `getVideoPlaybackQuality().droppedVideoFrames` (banked when the pool releases an entry, because the browser resets them with the source). `video-pool.ts:176` `decoderTotals()`; `getPreviewDebug` has `decoderFramesPresented` and `decoderFramesDropped`.
- `tests/perf/preview-playback.spec.ts`: PERF_JSON gets `decoder {presented, dropped, presentedPerTrack, vsSlots, droppedRatio}`. Two new asserts with their own messages: `|decoder frames per track / slots - 1| <= 0.05` ("counter bug") and `decoder dropped ratio <= 0.05` ("real loss"). Constants `VIDEO_TRACKS = 2` and `COUNTER_AGREEMENT = 0.05`.

## Gates (run after the last edit)
- `npm run lint` exit 0
- `npm run typecheck` exit 0
- `npm run test:unit`: first run exit 1, 914 passed and 1 failed: `tests/unit/main/jobs/job-runner.test.ts` `test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted` (timing, 1011 ms; not my area). Re-run exit 0: 106 files, 915 passed (preview folder 14 files, 92 tests).
- `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked -- tests/e2e/preview` exit 0: 14 passed
- `npm run perf:locked -- tests/perf/preview-playback.spec.ts` x5, all 5 exit 0 (both tests pass each time), Apple M2, 8 cores, not M1 8 GB. AC-015:

| Run | fps | presented / dropped | dropRatio | decoder presented / dropped | decoder per track vs slots | loadAvg 1m/5m/15m |
|---|---|---|---|---|---|---|
| 1 | 29.886 | 1793 / 6 | 0.0033 | 3602 / 10 | 1.0011 | 2.88 / 2.66 / 2.37 |
| 2 | 29.975 | 1798 / 1 | 0.0006 | 3600 / 0 | 1.0006 | 3.27 / 2.91 / 2.50 |
| 3 | 29.886 | 1793 / 6 | 0.0033 | 3602 / 10 | 1.0011 | 3.30 / 3.07 / 2.60 |
| 4 | 29.977 | 1798 / 1 | 0.0006 | 3602 / 0 | 1.0011 | 2.59 / 2.95 / 2.60 |
| 5 | 29.975 | 1798 / 1 | 0.0006 | 3600 / 0 | 1.0006 | 2.64 / 2.92 / 2.62 |

  Runs 1 and 3 print identical counts (also identical decoder counts) at different load averages; the decoder shows the same 10 dropped frames in both. AC-016 in run 5: p50 30.3 ms, p95 32.0 ms, max 90.4 ms.
- `npm run gate:release` exit 0 ("no test hooks in .../out"), run last.
- Type-safety scan on 19 changed or new TS files: 2 low (`as` casts in the test fakes).
- Files under 200 lines (largest `playback-controller.ts` 192, `gl-compositor.ts` 188, `video-pool.ts` 186). All inside OWNED.

## Rulings
- Ruling: content time is mapped as `timelineStart + (mediaTime - sourceIn)` (no speed factor) · because clips have no speed field and `sourceTimeUs` in `frame-plan.ts` uses the same 1:1 map · cost if wrong: a future speed feature must change both.
- Ruling: the statistics' start and end still come from the clock (`us`), only the marking uses content time · because a frame ahead of the clock by under one slot is counted when its slot completes, and the range must follow wall time · cost if wrong: none seen in the 34-phase sweep.
- Ruling: the decoder-side assert tolerates 5 % between slots and decoder frames per track · because preroll and seek frames and clip edges add a few frames (measured +0.06 % to +0.11 %) · cost if wrong: a flaky agreement check on a slower machine; the two messages tell counter bug from real loss.
- Ruling: `decoder dropped <= 5 %` reuses the AC-015 drop threshold · because no separate target exists · cost if wrong: the owner may want a stricter decoder limit.
- AC-015 numbers before this change are not comparable with these (the debugger's risk note).

## Known gaps
- The frame statistics are still per project grid slot; a source at a different frame rate than the project (for example 24 fps in a 30 fps project) would show repeated slots as drops by design. The perf scene uses 30 fps proxies only.
- `getVideoPlaybackQuality` dropped counts include frames dropped around seeks and clip switches; the 10 in runs 1 and 3 fits that.
- The flaky `job-runner` unit test (above) is not mine and was green on re-run.

## Unresolved questions
1. Should the perf spec keep the 5 % decoder-vs-slots agreement and 5 % decoder-drop assertions permanently, or only record them in PERF_JSON?
   - Khuyến nghị: keep both asserts for P07 and P14 on the M1 8 GB; the messages separate "counter bug" from "real loss", and the measured margin here is 0.1 % and 0.3 %.
   - Hệ quả nếu chọn sai: if only recorded, a counter regression would again pass or fail by luck; if kept and the M1 drops more decoder frames, P14 goes red for a real reason that the owner must then rule on.
   - Độ tin cậy: trung bình (5 runs on an M2 only).
2. Do projects with a source frame rate different from the project frame rate need a different AC-015 definition?
   - Khuyến nghị: not for P07 (all fixtures are 30 fps); decide when P14 or a feature adds mixed rates, and count one slot per project frame that shows new content, as now.
   - Hệ quả nếu chọn sai: a 24 fps clip in a 30 fps project reports about 20 % "dropped" although nothing is lost.
   - Độ tin cậy: trung bình.
3. Runs 1 and 3 are identical to the last digit (frames, dropped, decoder counts). Is a deterministic decoder pattern at clip boundaries the explanation?
   - Khuyến nghị: treat as plausible (same fixture, same 6 clip boundaries per track, 10 dropped frames at them) and not investigate unless a later run shows the same pair on a different scene.
   - Hệ quả nếu chọn sai: if the numbers were cached or stale, the 5-run evidence would be weaker; the other three runs differ, so the risk is low.
   - Độ tin cậy: trung bình.
