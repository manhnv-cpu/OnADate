# debugger-261209-proxy-vfr-flake-under-load

`test_proxy_vfr_5min_av_offset_le_1_frame` (tests/integration/media/import.test.ts:142-154). Investigated 2026-12-09 02:57 to 03:26 +07. No source, test or config edited. No git.
Scratch (all logs below): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/debug-proxy-flake/`. Machine: Apple M2, 8 logical CPUs (4P + 4E), 16 GB (`machine.txt`).

## Summary
- Symptom: in the full `test:integration` run the test throws `jobs did not finish in time: proxy 7x%` at wait-for-jobs-idle.ts:34 after 110 s. Run alone it passes in ~26 s.
- Root cause: the test budget is wrong for the load of the full suite. The proxy is encoded with `h264_videotoolbox`. That is one hardware encoder for the whole Mac. The 7 vitest workers (the default is `availableParallelism() - 1` = 7) each have their own job runner, and the export tests also encode with `h264_videotoolbox`. While the proxy runs there are on average 3.7 to 5 VideoToolbox encodes at once (max 8). The hardware encoder is shared between them, so the proxy needs about 125 s instead of about 20 s. CPU is not the bottleneck: all ffmpeg processes together use about 138% of 800%.
- Product bug: no. The job did not wait in the queue, it never stalled, the A/V result was correct, and AC-037 has no time limit. The in-app limit (at most 2 derived jobs plus 1 export) is respected inside each process. The 5 to 8 encodes at once come from parallel test workers, which the app never does.
- Confidence: cao. Reproduced 3/3 with the real suite. Isolated by a hardware-encoder-only load (E3). The fix was verified in a scratch copy (E7: the same suite is green with a 300 s budget, and the test takes 125 s).
- Reproduction: `npx vitest run --project integration` → `Error: jobs did not finish in time: proxy 72%` (E4, 03:15) and `proxy 73%` (E6, 03:21). Alone: `-t test_proxy_vfr_5min_av_offset_le_1_frame` → `1 passed`, 25.74 s (E0).
- Introduced by: unknown, no git. The suite was green at 29 files (tester-261207-p11a-p12a-fix1-reverify, 174.99 s) and red at 32 and 36 files. The files added in between include encode-heavy ones (`audio/detach-av-sync.test.ts`, 91 s in E6, mtime Dec 7 23:10). They add encoder work in the first ~140 s, which is when this test runs. This fits, but it is not proven (the old tree was not run).
- Fix belongs in: tests/integration/media/import.test.ts:26-31 and 142-154 (the idle budget and the `it` timeout of this one test). Owner: fullstack-developer. Not in `src/main/jobs/**` and not in `src/main/media/**`.
- Blast radius: any integration test that waits through `h.idle()` (default 110 s, media-harness.ts:58) on a long `h264_videotoolbox` encode while exports run. Today: the 4K HEVC test takes 38 to 46 s in the full suite (10 s alone), so it is at 2.4x margin and still passes. Export tests have budgets of 600 s.

## Timeline (E6, full suite, 03:18:08 start)
1. +0 s: 7 workers start: import, av-sync, music-bed, segment-seams, detach-av-sync, segment-cleanup and frame-accuracy (`e6-file-timeline.txt`).
2. The earlier tests in import.test.ts are slowed by the same contention (4K HEVC 46 s vs 10 s in E5). The VFR test starts at +77 s.
3. 03:19:25: the VFR proxy ffmpeg (pid 57943) is already running at the first sample. It did not wait in the queue.
4. 03:19:25 to 03:20:18: 6 to 8 `h264_videotoolbox` encodes are running. Each, including the proxy, uses 2 to 24% CPU. Total ffmpeg CPU is 55 to 196%.
5. From 03:20:28 only 3 encodes are left: the proxy, the av-sync segments and the music-bed segments, all reading the same 5-min fixture. The proxy uses about 50% CPU (225% alone).
6. 03:21:15: the 110 s deadline passes at `proxy 73%`.

## Evidence
- Proxy command line, captured from `ps` (`proxy-cmdline.txt`): `... -vf fps=fps=30,scale=w=-2:h=720,format=pix_fmts=yuv420p -fps_mode cfr -c:v h264_videotoolbox -q:v 60 -g 15 ...`. It has no `-threads` (47 OS threads). It comes from derived-jobs.ts:64. Export uses the same encoder: `src/shared/export-presets.ts:19`.
- Concurrency: the job runner limits derived jobs to 2 per process (`job-runner.ts:47`) and export never waits (`:134`). vitest 5.1.0 defaults to `Math.max(count - 1, 1)` workers in run mode (`node_modules/vitest/dist/chunks/index.Di8au7q4.js:1629-1631`). `vitest.config.mts` sets no `maxWorkers` or `fileParallelism`, so 7 runners are independent.
- Test budget: `h.idle()` defaults to `110_000` (media-harness.ts:58). The `it` timeout is `120_000` (import.test.ts:154).
- Users of the 5-min fixture that encode at the same time: `export/av-sync.test.ts:28` and `audio/music-bed.test.ts:21`.

| Run | What | Result | Proxy wall / test | VT encodes during the proxy (avg / max) | ffmpeg CPU during the proxy |
|---|---|---|---|---|---|
| E0 | test alone | pass | proxy ~19 s, test 25.7 s | 1 / 1 | ~225% |
| E1 | proxy ffmpeg alone (`proxy.sh`) | rc 0 | 21.3 s | 1 | n/a |
| E2 | proxy + 6 CPU-only loads (software decode of 4K HEVC, no VT) | rc 0 | 296 s, load avg 53 | 1 | saturated |
| E3 | proxy + 6 VT-only loads (flat colour 1080p into h264_videotoolbox, ~0.2 CPU each) | rc 0 | 279.6 s, all 7 encodes finished at 03:11:27 | 7 | low |
| E5 | import.test.ts + av-sync + music-bed only | pass | test 96 s | 2.8 / 3 | 128%, proxy 56% |
| E4 | full suite | **fail** `proxy 72%` | 110 s | 5.5 / 7 | 134% |
| E6 | full suite + timeline | **fail** `proxy 73%` | 110 s | 5.0 / 8 | 138%, proxy 39% |
| E7 | full suite, scratch copy with `h.idle(300_000)` and `it` 330 s | **36/36 pass** | test 125 s | 3.7 / 7 | 111% |

- E2 is an unrealistic CPU load (load avg 53). The real suite never comes close (load avg 3.6 to 5.9 during E4/E6, from background `mediaanalysisd` etc.). E2 only shows that CPU starvation could also do this; the samples show it is not what happens in the suite.
- E3 shows the encoder is shared per frame. 7 sessions of 9000 frames each all finished together after 279.6 s (about 225 frames/s in total). One flat-colour session alone does 1800 frames in 9 s, so the total throughput did not grow with more sessions.
- Logs: `e0-alone.*`, `e2-cpu-contention.log`, `e3-vt-contention.log`, `e4-full-suite.*`, `e5-import-avsync-musicbed.*`, `e5.json`, `e6-full-suite-json.*`, `e6.json`, `e6-file-timeline.txt`, `e6-proxy-summary.txt`, `e7-*`, `e7.json`, `e7-import-timeline.txt`, `fixcheck/` (the scratch test copy and its config).

## Hypotheses tested
| # | Hypothesis | Test | Result |
|---|---|---|---|
| H1 | Load from the full suite only (the test budget is wrong) | E4/E6 full suite vs E0 alone; E7 with 300 s | Confirmed. Fails 2/2 at 110 s (plus 2/2 in the tester reports). Passes at 125 s with a larger budget. |
| H2 | The shared hardware encoder (VideoToolbox) is the bottleneck | E3: VT-only load with almost no CPU; samples of encode count and CPU in E4/E6 | Confirmed. 21 s becomes 280 s with VT load only. In the suite CPU is idle while 5 to 8 VT encodes run. |
| H3 | ffmpeg thread oversubscription / CPU starvation | E2 and CPU samples in the suite | Rejected for the suite: total ffmpeg CPU 111 to 138% of 800%. E2 can starve the proxy, but that load is not present in the suite. |
| H4 | The proxy is starved by the job queue (follow-ups ranked first, `maxDerived` 2) | Test start (+77 s = 03:19:25) vs first sample of the proxy pid | Rejected. The proxy was running at the first sample; that runner had no other jobs (each earlier test waits in `idle()`). Progress kept rising to 72-73%. |
| H5 | Stall or failure in the product (watchdog, `-fs`, timeout) | E7 result and code | Rejected. E7 proxy completed and A/V was within 1 frame. `STALL_WATCHDOG_MS` 60 s did not trigger because progress kept coming. `defaultJobTimeoutMs(300 s)` = 1200 s. |
| H6 | The 3 files added on Dec 7 tipped the suite over the edge | Not testable without the old tree | Open: fits the 29 → 32 file change, not proven. |

## Proposed fix (not applied)
Smallest change, test-only, in tests/integration/media/import.test.ts:
1. Give `run()` (lines 26-31) an optional idle budget, for example `run(paths, projectFps = 30, idleMs?: number)`, and pass it to `h.idle(idleMs)`.
2. The VFR test (line 144) calls `run([...], 30, 300_000)` and its `it` timeout (line 154) becomes `330_000`. The idle budget must stay below the `it` timeout, so the failure still prints the job state instead of a bare vitest timeout.
3. Add a one-line comment saying why: the full suite runs 5 to 8 `h264_videotoolbox` encodes at once on one hardware encoder. It measured 125 s against about 20 s alone.

Why 300 s: measured 125 s under the full suite (E7), so about 2.4x headroom. The synthetic worst case (7 encodes of 9000 frames each for the whole run, E3) was 280 s. Do not change the 110 s default in media-harness.ts:58: the other tests are short, and the default still catches hangs quickly.

Not recommended as the smallest fix (larger, slows the suite): a separate integration project for the three 5-min VFR encode files with `fileParallelism: false`, or `maxWorkers` 3 for integration. E5 shows that even 3 parallel encodes put this test at 96 s, close to the old 110 s.

No product change. A shared encoder that slows a proxy during an export is expected behaviour, not starvation. The proxy time for AC-008 is already measured by `tests/perf/media-derived.spec.ts` on a quiet machine, so a real proxy slowdown in the product is still caught there.

Regression check:
- `npm run test:integration` 3 times in a row → 36/36 each time. Record the duration of `test_proxy_vfr_5min_av_offset_le_1_frame` (expect about 95 to 130 s).
- Run the test alone → pass in about 26 s.
- Optional: run the full suite with `--reporter=json` and check that the test's duration stays well below 300 s.

## Risks and side effects of the fix
- A larger budget lets a real 2x slowdown of the proxy pass in the integration suite. Mitigation: the perf spec (AC-008) on a quiet machine.
- A real hang of this test fails after 300 s instead of 110 s, so the suite takes about 3 minutes longer in that case only.
- The scratch check (E7) raised `idle()` for every test in the copy, not only the VFR test (sed replaced all 4 `await h.idle();` and both `120_000`). The result for the VFR test is unaffected; the other tests passed within their old budgets anyway (max 38 s).

## Questions for the user
1. Fix only the budget of this test (300 s), or also run the 5-min encode files one after another?
   Khuyến nghị: fix only the budget now. Running files in sequence makes the suite longer, and E5 shows it does not remove the risk.
   Hệ quả nếu chọn sai: budget only, while the suite later gains more encode-heavy files → it can turn red again at 300 s, but the message shows `proxy N%`, so the cause is easy to spot. Running in sequence when it is not needed → the suite gets slower for every run.
   Độ tin cậy: cao (E5, E6, E7 measured).
2. Should the AC-008 "proxy ≤ 30 s" target also hold while an export is running?
   Khuyến nghị: no, keep it on a quiet machine (perf spec), and say in the AC that the hardware encoder is shared with export.
   Hệ quả nếu chọn sai: if the target must hold during an export, the proxy has to leave the hardware encoder or wait for it. That is a product change, and P14 sets the numbers. If it is never written down, users may report "proxy slow during export" as a bug.
   Độ tin cậy: thấp (product decision; the 3 to 4x slowdown while an export runs is measured only in tests, E5).
