# Debugger: P07 AC-015 frame drops after fix round 2 (T-031)

Scratch dir (L): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/debug-ac015/`

## Summary
- Symptom: `test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct` (tests/perf/preview-playback.spec.ts:66, assert :83) fails on some runs on the M2, with fps 22.5 to 25.4 and dropRatio 15 to 25 %.
- Root cause: this is a measurement artefact, not frame loss and not a fix-round-2 regression. `frame-stats.ts` assigns each fresh draw to a slot using the audio-clock time read at the animation frame (`playback-controller.ts:74,85`, then `frame-stats.ts:49-51`). `AudioContext.currentTime` moves in 5.33 ms steps (256 frames at 48 kHz). When the 30 fps video grid starts close to a slot boundary, two new frames fall in one slot and the next slot gets none, so the next slot counts as dropped. Where the grid starts relative to the slots is random for each play, so a run either passes with about 0 drops or reports 15 to 25 % drops.
- Confidence: cao. I reproduced it with the real spec on the unchanged build. Per-slot instrumentation shows the mechanism, and the real `createFrameStats` gives 25.0 % with a simulated clock where no frame is lost.
- Reproduction: `env -u ELECTRON_RUN_AS_NODE npm run perf:locked -- tests/perf/preview-playback.spec.ts -g fps_ge_28_5` (r7): `fps 25.38, presented 1522, dropped 277, dropRatio 0.154` on bundle `index-DpSdtdk0.js`. That is the same bundle that passed 6 times just before. A probe run (p3 run3) gave `fps 22.49, dropped 450, dropRatio 0.250`, the same numbers as the tester's 6b (22.54 / 0.248).
- Introduced by: not by fix round 2. `frame-stats.ts` (mtime 2026-11-16 08:13) and `clock.ts` (08:09) are older than both fix rounds. Earlier passes were lucky starting positions. Unknown whether round 1 fails at the same rate: no round-1 snapshot exists, so I could not rebuild it.
- Fix belongs in: `src/renderer/preview-engine/frame-stats.ts:46-52` (`tick`), together with its feed at `playback-controller.ts:82-91`. It probably also needs the presented frame's `mediaTime` from `video-pool.ts:184-188`. Owner: fullstack-developer.
- Blast radius: AC-015 (P07, and P14 on the M1 8 GB) can go red or green on any run without any code change. The `fps` value in `getPreviewStats` has the same flaw. Playback itself is not affected: frames are decoded and drawn on cadence.

## Timeline
1. Round 1, bundle `index-BPhJqvGV.js`: 29.94 / 3 dropped (`tester-rerun-261117/7-perf.txt:35`) and 29.87 / 7 (`perf-green.log:31`). Pass.
2. Round 2, last source edit `gl-compositor.ts` at 2026-11-17 23:26:35. The dev's perf ran at 23:32 (`perf2-green.log`) on bundle `index-DpSdtdk0.js 787.81 kB`: 29.92 / 4. Pass.
3. Tester, 2026-11-18 ~23:03 and ~23:23, on the same bundle `index-DpSdtdk0.js` (`6-perf.txt`, `6b-perf-rerun.txt`): 23.89 / 366 and 22.54 / 447. Fail.
4. My runs on the same bundle (2026-11-18 to 20): r1 to r6 pass, r7 fails (table below).
5. The dev's measurement was not stale. `find src tests scripts vendor -newermt "2026-11-17 23:33"` returns nothing, and the bundle hash is the same in the dev's pass and the tester's fails.

## Evidence

### Real spec runs, round-2 code (bundle `index-DpSdtdk0.js` unless noted)
| Run | Condition | fps | dropped | ratio | loadAvg 1m | Result |
|---|---|---|---|---|---|---|
| dev `perf2-green.log` | normal | 29.92 | 4 | 0.002 | 3.68 | pass |
| tester 6 | normal | 23.89 | 366 | 0.203 | 3.54 | FAIL |
| tester 6b | normal | 22.54 | 447 | 0.248 | 3.08 | FAIL |
| r1 | quiet, on battery | 29.90 | 5 | 0.003 | 2.29 | pass |
| r2 | quiet | 29.82 | 10 | 0.006 | 3.75 | pass |
| r3 (`-g`) | quiet | 29.90 | 5 | 0.003 | 3.44 | pass |
| r4 (`-g`) | busy desktop (VS Code, CocCoc ~100 % CPU) | 29.80 | 11 | 0.006 | 3.22 | pass |
| r5 (`-g`) | + 1 VideoToolbox 1080p decode loop | 29.72 | 16 | 0.009 | 2.88 | pass |
| r6 (`-g`) | + 6 CPU busy loops (`yes`) | 28.99 | 60 | 0.033 | 7.14 | pass |
| r7 (`-g`) | normal | 25.38 | 277 | 0.154 | 4.65 | FAIL |
| r8 (`-g`) | instrumented bundle `index-HU_rI_fG.js` | 29.94 | 3 | 0.002 | n/a | pass |

- Thermal pressure was 0 in every sampled second of r1 to r6 (`notifyutil -g com.apple.system.thermalpressurelevel`, `r*-samples.txt`).
- Load does not explain the fails. 6 busy CPU loops at loadavg 7.14 still pass (3.3 %), while r7 fails at 4.65.
- The tester ran on AC while the battery charged from 1 % after a hibernate wake (`pmset -g log`: `21:04:30 Wake from Hibernate ... Using AC (Charge:1%)`, `23:29:21 ... Batt(Charge: 100)`). My r7 failed on battery, so power state is not required.

### Probe (scratch spec `exp/ac015-slots.spec.ts`: same scene; rAF intervals, `requestVideoFrameCallback` counts, `getVideoPlaybackQuality`)
- p3 run1 (FAIL, 16.0 %):
  - `rafMax 17.7 ms`, `over40ms 0`: the frame loop never stalled.
  - Frames presented per element (vfc): `894, 894, 900, 899` = 3587 of 3600. `droppedVideoFrames 0`.
- Per-slot log (temporary line in `frame-stats.ts`, `analyze-slots.py`):
  - run1 FAIL: fresh draws per slot `{0: 288, 1: 1148, 2: 355, 3: 8}`; 242 of 288 empty slots sit next to a slot with 2 or more. Fresh draws land at deciles 8, 9 and 0 of the slot (on the edge).
  - run2 PASS (2 drops): `{0: 2, 1: 1796, 2: 1}`; fresh draws land at deciles 3 and 4 (mid-slot) for the first 10 s.
  - run3 FAIL (25.0 %): `{0: 450, 1: 900, 2: 449}`, exactly 75 empty slots per 10 s window in every window. Fresh draws land at deciles 9 and 0.
  - All three runs: audio-clock step between animation frames `16 ms ×~3100, 21 ms ×~430` (5.33 ms quanta). Wall time between fresh draws is 33 to 34 ms in pass and fail alike.
- Simulation with the unchanged `createFrameStats` (`sim-frame-stats.mts`, `node --experimental-strip-types`): every video frame is fresh and only the start position changes.
  - Offset 0, 10, 16, 20, 28, 31, 33 ms: dropped 0.
  - Offset 2 and 5 ms: `presented 1350 dropped 449 ratio 0.250 fps 22.51`.

## Hypotheses tested
| # | Hypothesis | Test | Result |
|---|---|---|---|
| 1 | The dev measured before the last edit | Compare bundle hash and source mtimes | Ruled out: same `index-DpSdtdk0.js`, no source newer than 2026-11-17 23:33 |
| 2 | A round-2 code regression (pool churn, `isLost()` per frame, play-frame scheduling, leaked engine) | Same bundle, 11 spec runs: 8 pass / 3 fail; leaked-engine check through the probe | Ruled out as the cause of the fails: the identical build passes and fails. `poolElements 5`, `canvases 2` (one engine), `glErrors 0`, `contextLost false` |
| 3 | CPU load on the machine | r6 with 6 busy loops | Ruled out: 3.3 %, pass |
| 4 | Contention on the hardware video decoder | r5 with a VideoToolbox decode loop | Ruled out: 0.9 %, pass |
| 5 | Thermal state or AC charging | Sampler; r7 on battery | Not needed for the failure (thermal 0, r7 on battery fails) |
| 6 | Window hidden or rAF throttled | Probe rAF intervals, `visibilityState` | Ruled out: `visible`, max interval 17.7 ms |
| 7 | The counter depends on where the video grid starts relative to the slots | Per-slot log of pass and fail runs; simulation with the real `createFrameStats` | **Confirmed** |

Fix-round-2 bisect not done: when the same build both passes and fails, bisecting the code cannot isolate anything.

## Proposed fix (not applied)
- Where: `frame-stats.ts:46-52`. Do not use the audio-clock time read at the animation frame to decide which slot a new frame belongs to.
- Option A (recommended): count content frames.
  - In `countFrames` (`video-pool.ts:184-188`), keep the `mediaTime` the callback already receives.
  - Pass the timeline time of the uploaded frame to `stats.tick(...)`.
  - Mark `slotOf(contentUs)`. Each decoded frame then maps to its own slot, wherever the clock grid sits.
- Option B (smaller): mark the slot of `now + halfSlot`, or count a fresh draw toward the nearest empty neighbour slot. This hides the 5.33 ms clock steps but stays tied to an assumption about where the grid sits.
- Regression test (unit, `tests/unit/renderer/preview/frame-stats.test.ts`): `test_frameStats_fresh_frames_at_slot_edge_with_quantised_audio_clock_reports_no_drops`.
  - Ticks every 16 667 us, the `us` value rounded down to 5 333 us steps and offset 2 to 5 ms, fresh on every second tick.
  - Expect `dropped <= 1`.
  - Today it gives 449 of 1799 (from the simulation). The existing `test_frameStats_steady_30fps_content_on_a_60hz_display_drops_nothing` (line 8, ideal `i * RAF_US` times) cannot catch it.
- Defense in depth: have the perf spec also assert on decoder truth, i.e. the sum of `requestVideoFrameCallback` counts or `getVideoPlaybackQuality().droppedVideoFrames`. Then a counter bug and real frame loss show up separately.

## Risks and side effects of the fix
- A content-time counter also hides real repeats if `mediaTime` is mapped wrongly at clip boundaries or around a resync seek. Test both.
- With two layers out of step, counting per layer can over-count. Keep "one slot counts once".
- AC-015 numbers from before the fix are not comparable with numbers after it.

## Repo state
- `frame-stats.ts` got one temporary line, which I removed. sha256 `4e7081a3…189db` before and after.
- Tree hash list of `src tests scripts`: identical before and after (`hash-before.txt` = `hash-after.txt`, sha256 `e4151d3b…c584`).
- `out/` is restored with `npm run gate:release` (rc 0, "no test hooks", bundle `index-b2zUkfTY.js`, the same as found).
- `test-results/` holds a failure folder from r7 (an untracked artefact dir).
- I left no background processes running.

## Questions for the user
1. Should AC-015 be re-measured only after the counter fix, before P07 is closed?
   - Khuyến nghị: yes. Fix `frame-stats.ts` first (Option A) with the regression test above, then run the perf 5 times on the M2.
   - Hệ quả nếu chọn sai: if P07 closes on the current counter, AC-015 on the M1 in P14 is a coin toss: a real regression can pass by luck, or a healthy build can fail.
   - Độ tin cậy: cao.
2. Should the dev's "fix round 2" be treated as cleared for AC-015?
   - Khuyến nghị: yes for the fails seen so far. The identical build passes and fails, and decoder counts show no lost frames. I could not compare against round 1, because there is no round-1 snapshot.
   - Hệ quả nếu chọn sai: blocking round 2 sends the dev after a code cause that does not exist.
   - Độ tin cậy: cao for "not caused by round 2"; thấp for "round 2 did not change the fail rate" (not measurable without round-1 code).
