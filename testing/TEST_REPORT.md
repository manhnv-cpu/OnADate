# Test Report

> Owner: `qa-engineer` · Status: P14 final run recorded (2026-12-09); older runs live in plans/20261111-2311-video-editor-mvp/reports/

## Runs

| Date | Commit | Command | Executed | Passed | Failed | Not run |
|---|---|---|---|---|---|---|
| 2026-12-09 | none (no git run) | `npm run typecheck` · `npm run lint` | 2 | 2 | 0 | |
| 2026-12-09 | none | `npm run test:unit` | 1976 (232 files) | 1976 | 0 | |
| 2026-12-09 | none | `npm run test:scripts` | 253 | 253 | 0 | |
| 2026-12-09 | none | `npm run test:integration` | 197 (36 files) | 196 | 0 | 1 skipped (60-min test, needs BETO_LONG=1) |
| 2026-12-09 | none | `npm run e2e:locked` | 266 | 262 | 0 | 4 skipped (zz-ui-review-screens, needs BETO_UI_SCREENS=1) |
| 2026-12-09 | none | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 18 | 18 | 0 | |
| 2026-12-09 | none | `BETO_REAL_MEDIA_DIR=$HOME/BETO-media/real-clips npm run perf:locked` | 11 | 11 | 0 | |
| 2026-12-09 | none | `npm run gate:release` | 1 | rc 0, "no test hooks in out" | 0 | |

## Failures and notes

### QuickTime check (AC-031 QuickTime part, phase 14h step 6), 2026-12-09
- Source: the AC-031 integration project (`tests/integration/export/presets-quality.test.ts` project: 10 s 1080p30 H.264 clip), exported through the real export harness at Thấp (quality 0) and Cao (quality 2) by a scratch-only vitest file (repo unchanged); copies kept outside the repo.
- ffprobe: both h264 1920x1080 + aac, 10.0 s. Average bitrate Thấp 313,348 b/s, Cao 710,725 b/s (Cao > Thấp).
- AVFoundation (QuickTime engine, `spike/ffmpeg/check-avfoundation-playable.swift`, frame at 5 s): both `playable=true`, frame decodable, duration 10.0; `swift` exit 0.
- Both files opened in QuickTime Player for the owner (`open -a "QuickTime Player"`, exit 0); re-opened and played 23:4x. Owner visual confirmation 2026-12-09 ("OK"): both play in QuickTime; the frame the owner saw (gradient, black top bar with white blocks, grey vertical bar) matches the PM's ffmpeg frame grab at 5 s of both files.
- AC-038 (usability run, 14h step 7): waived by the owner 2026-12-09, not run.

### P14 final run (T-092, phase 14h step 9), 2026-12-09
Full report: plans/20261111-2311-video-editor-mvp/reports/tester-261209-full-run-8-p14-final.md. Verdict green, 0 failed, 0 flaky. Machine was not idle (load average 4-6 during the run).

- vs previous full run (run 7): unit 1963 to 1976, e2e 233 to 262 passed (+4 skipped screen specs), scripts 253 unchanged, golden 18 and gate unchanged, perf 4 to 11 specs.
- Golden min SSIM per case identical to T-088 (18/18, delta 0.000000). Thinnest: burnin-off-with-cues 0.951486 (threshold 0.95).
- Perf (ms p95, threshold 100): 200 clips 14.8 (50 px/s) and 20.2 (2 px/s); with fades 15.2 and 22.7; open 200 clips cold 52.4 ms (threshold 3000). Export 5 min 58.8 s (limit 150 s); export 100 clips 62.1 s, RSS 365 MB. AC-008 proxy 9.41 s (limit 30 s); AC-010 derived 1.15 s (limit 5 s); AC-015 29.90 fps, 0.28 % dropped; AC-016 seek p95 31.8 ms (limit 200 ms).
- Real-clips folder sha256 listing unchanged (before = after).
- Release build: independent search for test-hook names in out/ found 0 hits.
- AC-008 caveat: the 4K HEVC perf source is effectively constant frame rate 29.97 (1793 of 1798 deltas exactly 1001/30000 s, one 2-frame gap); the spec reports isVfr false. A genuinely variable-rate 4K HEVC clip is not measured.
- Not measured: English UI at 1100 px (timeline-controls-layout tests run in Vietnamese only). AC-036 not re-run (closed by T-090).
- Tracked flakies: thumbnails-waveform.spec.ts:46 passed (1 fail in 13 attempts overall); job-runner-limits JOB_STALLED did not appear.

## Coverage

Not requested; no coverage tool is configured in package.json scripts.
