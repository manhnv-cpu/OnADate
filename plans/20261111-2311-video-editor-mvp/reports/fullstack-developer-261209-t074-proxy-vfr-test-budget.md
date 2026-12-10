## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t074-proxy-vfr-test-budget.md
- Phase: T-074 proxy VFR test budget · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-074: done
- Files changed: tests/integration/media/import.test.ts (+4/-4), all within OWNED: yes (no git here; checked by reading the file, 156 lines)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Tests: `npm run test:integration` x3, exit 0 each, 36/36 files, 196 passed | 1 skipped (197) each
- Not run: golden, e2e, gate:release, dist (owner rule, out/ lock). No git commands.
- RED evidence: test-first not applicable (PM). Need shown by the debugger report (debugger-261209-proxy-vfr-flake-under-load.md): the full suite failed 4/4 with `jobs did not finish in time: proxy 7x%` at 110 s (E4 `proxy 72%`, E6 `proxy 73%`, plus the 2 tester reports). Same suite green with 300 s budget (E7, 125 s). After this change: 3/3 green full-suite runs below.
- Contract: none changed. `run()` gets an optional 3rd param `idleMs?: number`; `undefined` falls through to the default `110_000` in media-harness.ts:58, so the other callers behave as before.
- Rulings: none
- Needs outside OWNED: none
- Unblocks: full `test:integration` as a stable gate
- Deferred / known gaps: none for this task. Other `h.idle()` callers still use 110 s (PM decision).

## Change
- import.test.ts:26 `run(paths, projectFps = 30, idleMs?)` calls `h.idle(idleMs)`.
- import.test.ts:144-145 one-line comment (names the shared `h264_videotoolbox` hardware encoder and the debugger report), then `run([...], 30, 300_000)`.
- import.test.ts:155 `it` timeout 120_000 -> 330_000 (idle 300 s < it 330 s, so the `proxy N%` message still shows).
- Not touched: media-harness.ts, vitest config, maxWorkers, any product code, any other test.

## Verification
| Command | Exit | Result |
|---|---|---|
| `npm run typecheck` | 0 | tsc node + web clean |
| `npm run lint` | 0 | eslint clean |
| `npm run test:integration:run -- tests/integration/media/import.test.ts -t test_proxy_vfr_5min_av_offset_le_1_frame` | 0 | 1 passed, 6 skipped; duration 25.53 s (expected ~26 s) |
| `npm run test:integration` run 1 (start 03:28:18) | 0 | 36/36 files, 196 passed, 1 skipped; suite 198.68 s; VFR test 123.17 s |
| `npm run test:integration` run 2 (start 03:31:40) | 0 | 36/36 files, 196 passed, 1 skipped; suite 198.41 s; VFR test 121.52 s |
| `npm run test:integration` run 3 (start 03:35:02) | 0 | 36/36 files, 196 passed, 1 skipped; suite 198.64 s; VFR test 123.20 s |

- Full-suite runs used extra reporter flags only (`-- --reporter=default --reporter=json --outputFile.json=<scratch>/runN.json`) to capture timing.
- VFR test duration under load: 121.5 to 123.2 s. That is above the old 110 s idle default, so the old budget would have failed these runs; it is about 2.4x below the new 300 s.
- Failures on other tests: none, so no new / pre-existing classification needed.
- The 1 skipped test is in `tests/integration/export/av-sync.test.ts` ("2 tests | 1 skipped" in run 2's log). It is not from this change. I did not check why it is skipped.
- Logs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t074/ (`typecheck.log`, `lint.log`, `alone.log`, `run1.log`..`run3.log`, `run1.json`..`run3.json`).

## Questions
1. The VFR test now takes ~122 s of a 300 s budget (~2.4x headroom). Should we add another encode-heavy file later, and who re-checks the margin?
   Khuyến nghị: yes, record the 121-123 s figure; if the test passes 200 s in any future run, treat it as a signal to rethink (separate project / `fileParallelism: false` for the 5-min encode files).
   Hệ quả nếu chọn sai: if nobody watches, the suite goes red again at 300 s (message still shows `proxy N%`); if we over-react, the suite gets slower for every run.
   Độ tin cậy: trung bình (3 runs, same machine, no other load).
2. Should the 1 skipped test in export/av-sync.test.ts be confirmed as intentional?
   Khuyến nghị: yes, a quick look by the owner of that file; it is outside this task.
   Hệ quả nếu chọn sai: a coverage gap stays hidden behind a green 36/36.
   Độ tin cậy: thấp (I only saw the "1 skipped" count, did not read the reason).
