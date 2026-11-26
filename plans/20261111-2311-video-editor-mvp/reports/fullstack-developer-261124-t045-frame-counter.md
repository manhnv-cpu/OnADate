## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261124-t045-frame-counter.md
- Phase: P07 preview engine, task T-045 (code-review M-1, M-2, M-3) · Plan: plans/20261111-2311-video-editor-mvp/ · Status: completed (perf spec edited but not run, by rule)
- Tasks: M-1 done · M-2 done (unit + perf spec edit; perf run not done) · M-3 done
- Files changed (no git here, so no line counts; all within OWNED: yes):
  - src: `src/renderer/preview-engine/{frame-stats,frame-renderer,layers,gl-compositor,playback-controller,decoder-counts,video-pool,engine-types,engine-debug}.ts`
  - tests: `tests/unit/renderer/preview/{frame-stats,frame-renderer (new),playback-controller-stats (new),gl-compositor,decoder-counts,controller-fakes}.test.ts|ts`, `tests/perf/preview-playback.spec.ts`
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0, 111 files, 955 passed, 0 failed · Lint: `npm run lint` exit 0 · Not run: e2e, perf, build, gate:release (told not to; tester runs them)
- RED evidence: M-1 `test_frameRenderer_wanted_clip_without_an_element_is_not_idle` and `..._whose_element_has_no_data_is_not_idle` failed on the old code with `AssertionError: expected true to be false` (log `.../scratchpad/t045/red-m1-old-api.txt`) → pass after. M-2 and the rest, on the new API: 16 red before impl (`red-new-api.txt`), 3 more for per-clip decoder counts (`red-m2-decoder.txt`, `pool.decoderByClip is not a function`) → all green after.
- Contract: `getStats()` still `{ fps, presented, dropped }`; test hooks untouched. Internal changes: `FreshFrame {clipId, contentUs}` (frame-stats.ts); `DrawOutcome {fresh, wanted}` replaces `{contentUs, idle}`; `stats.tick(us, fresh, wanted)` plus new `stats.miss(us)`; `GlLayer.clipId`; `RenderResult.fresh` replaces `contentUs`; `PreviewDebugInfo.decoderFramesByClip` (additive); `pool.decoderByClip()`.
- Rulings: see below (4)
- Needs outside OWNED: optional, see "Proposed diff"
- Unblocks: T-025 (M1 run) can read per-track decoder numbers in `PERF_JSON` (`decoder.tracks[]`, `minTrackPresented`, `worstVsSlots`)
- Deferred / known gaps: perf spec not executed; clip-edge false-drop risk (below)

## What changed
- **M-1.** `idle` is gone. `frame-renderer.ts` `draw()` returns `wanted = wantedLayerIds(idx, t)` (new, `layers.ts`; every clip in `activeVideoAt`, drawable or not). A wanted clip with no element or no data is wanted but never fresh, so its slot is dropped. Empty `wanted` is the only gap. The lost-context early return also reports `wanted` (before: `idle:false`, which was right by luck). A failed frame (`failed` hook) now calls `stats.miss(now)` because `tick(now, [], [])` would read as a gap.
- **M-2.** `frame-stats.ts` keeps a record per slot: wanted clip ids, fresh clip ids, idle, missed. Slot presented iff every wanted id is in fresh (gap: idle; no tick at all or a miss: dropped). Two layers updating count once; one stalled layer is a drop while the other updates.
- **Perf spec.** `openScene()` returns the clip ids per video track. The decoder side is read per clip (`debug.decoderFramesByClip`) and summed per track. Asserts: worst track presented/slots ≥ 0.95; worst `|track/slots − 1|` ≤ 5%; worst track decoder dropped ratio ≤ 5%. The average `decoderFramesPresented / VIDEO_TRACKS` is removed. `PERF_JSON` carries `decoder.tracks[]`.
- **M-3.** `test_frameStats_frames_exactly_on_slot_edges_for_10s_report_no_drops` (frames at `k*1e6/30`, clock +1 ms, 301 frames).

## Mutation spot-checks (scratch copy `.../scratchpad/t045/mut/`, repo untouched; script `mutate.py`, output `mutations.txt`)
| Mutant | Result |
|---|---|
| `idle=true` equivalent: renderer reports `wanted: []` | 4 red |
| `idle=true` equivalent in stats: every tick marked idle | 0 red, equivalent: `idle` is read only when `wanted` is empty, so the next row is the real one |
| `idle=false` equivalent: stats never treats empty `wanted` as a gap | 3 red (`..._gap_with_nothing_on_screen_is_idle_not_dropped`, renderer gap + controller gap tests) |
| old definition: `wanted = layers.map(l => l.clipId)` (drawable only) | 3 red |
| lost-context path returns `wanted: []` | 1 red |
| `every` → `some` (any layer updated is enough) | 2 red |
| slot ends on any fresh content | 2 red |
| `SLOT_EDGE_BIAS_US = 0` | 1 red (`..._frames_exactly_on_slot_edges_...`) |
| failed frame as `tick(now, [], [])` instead of `miss` | 1 red |
| `dropped: 0` | 9 red |
| decoder `byClip` ignores retired clips | 2 red |
| debug snapshot drops `decoderFramesByClip` | 1 red |
After moving `frame-renderer.test.ts` to typed fakes I re-ran the three renderer mutants: 4, 3, 1 red.

## Rulings
- Ruling: `DrawOutcome.idle` replaced by `wanted: string[]` (idle = empty list), not kept as a second boolean · because M-2 needs per-clip identity anyway and a boolean next to the list could disagree · cost if wrong: anyone running the literal mutants `idle=false` / `idle=true` finds no `idle`; use the table above.
- Ruling: layer identity = clip id (not track id) · because a crossfade has two clips on one track and each must update · cost if wrong: none today (the transition pass is a hard-cut stub).
- Ruling: per-track decoder numbers come from a per-clip map in the debug info; the perf spec maps clips to tracks (it built them) · because `PoolEntry` has no track id and I did not want to change the pool contract · cost if wrong: spec must keep the clip list in sync with the scene (it returns it from `openScene`).
- Ruling: `PreviewDebugInfo` is imported as a type into the perf spec instead of extending the hand-copied `PreviewDebug` in `tests/e2e/preview/preview-helpers.ts` (not mine) · because it stays one source of truth · cost if wrong: perf spec depends on a src type path (typecheck passes, `tsconfig.node.json` includes `tests/perf`).

## Risks and limits
- The perf spec was typechecked and linted, not run. The new per-track asserts are unobserved on hardware.
- Clip edges now count per layer. A clip whose first frame has content time before its timeline start (non-grid `sourceIn`) leaves its first slot "dropped". The perf scene has `sourceIn = 0`, so about 5 boundaries per track, at most 0.3% of 1800 slots. Before this change the other track hid it.
- A tick that falls within 2 us before a clip start counts the new clip as wanted one slot early (the `EDGE_TOLERANCE_US` rule). Probability about 1e-4 per boundary.
- L-1 stays: a gap counts as presented, so `fps` includes gaps. Not changed.
- File sizes: largest src file `playback-controller.ts` 192; `frame-stats.test.ts` 200. I moved my new controller tests into `playback-controller-stats.test.ts` so `playback-controller.test.ts` stays at 293 (it was over 200 before).
- Type-safety scan of changed files: 0 critical, 0 high, 9 low (test casts such as `as HTMLVideoElement`).

## Proposed diff (optional, outside OWNED)
`tests/e2e/preview/preview-helpers.ts` `PreviewDebug`: add `decoderFramesByClip: Record<string, { presented: number; dropped: number }>` so other specs can read it without importing the src type. Not needed for this task.

## Questions
1. The M1 session (T-025): should it run on this counter, and read `decoder.tracks[]` from `PERF_JSON`?
   - Khuyến nghị: yes. The counter now judges every wanted layer and the spec judges the worst track.
   - Hệ quả nếu chọn sai: an AC-015 verdict taken from a counter that could hide a stall, or a wasted M1 session.
   - Độ tin cậy: trung bình (unit and mutation evidence is strong; no hardware run yet).
2. Should the first-frame-before-clip-start case (non-grid `sourceIn`) be forgiven by the counter now?
   - Khuyến nghị: not now. Look at the M1 `PERF_JSON` first; if boundary drops show up, accept the first content slot of a clip as its first wanted slot.
   - Hệ quả nếu chọn sai: a handful of false drops per clip start in projects with trimmed clips, or a counter that is more lenient than needed.
   - Độ tin cậy: trung bình (derived from reading `contentTimelineUs`, not measured).
