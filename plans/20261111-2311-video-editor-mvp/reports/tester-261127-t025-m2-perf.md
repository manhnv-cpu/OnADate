## Summary
- Mode: run (+ wrote the missing media perf spec) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: T-025 (AC-008, AC-010, AC-040, AC-015/016, AC-030, still-frame latency) · Range: none (no git)
- Machine: Apple M2, 8 cores, 16 GB (`sysctl`), macOS 15.7.4, on AC power (`pmset`: 'AC Power', 100% charged). Runs through `npm run perf:locked` (out/ lock + caffeinate). Machine was shared with other agents: load avg (1 min) before each run is in the tables, range 2.2-8.9.
- Outputs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t025/ (`<spec>-run<N>.txt`, `<spec>-uptime.txt` with uptime + rc per run). sha256 (16) at the end.
- Typecheck: pass (rc=0) · Lint: pass (rc=0, no output) · Unit: 147 files, 1231 passed, 0 failed (rc=0) - same counts as tester-261126-t055-final-verify, so the new spec broke nothing.
- Result: every perf spec passed 3 of 3 runs (media spec: 2 tests x 3 runs). Verdict: **green** (0 failed, 0 flaky, 0 skipped in the runs; see "Caveats" for what the numbers do and do not show).
- Failures: none in the 3-run series. One failure earlier, in my smoke run of the new spec (not part of the series): my own `isVfr === true` assertion, see "New spec" below. Fixed in the spec, classification n/a (no RANGE; new file).
- Not run: AC-040 "open project <= 3 s" half (the spec measures drag only); SSIM golden (P09 step 7); M1 8 GB (no machine, owner decision 2026-11-27).
- Coverage: not requested.

## New spec (files written)
- `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/tests/perf/media-derived.spec.ts` - path named by phase-04 step 11.
  - `test_perf_proxy_4k_hevc_vfr_60s_le_30s` (AC-008): asserts `proxyS <= 30` (`expect(times.proxyS).toBeLessThanOrEqual(PROXY_THRESHOLD_S)`), also source >= 59 s, codec `hevc`, and that the proxy `job:done` fired. Clock: renderer `performance.now()` from just before the Import click to the proxy `job:done` event.
  - `test_perf_thumbs_waveform_ready_le_5s` (AC-010): asserts `derivedS <= 5` (`DERIVED_THRESHOLD_S`), clock from proxy `job:done` to the last of thumbnails/waveform `job:done`.
  - Skips when `BETO_REAL_MEDIA_DIR` is unset/missing; prints `PERF_JSON {...}` and attaches `ac-008.json`/`ac-010.json`; each test imports into a fresh cache (no cache hit); a failed job fails the test.
- `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/tests/perf/support/real-media-source.ts` - builds the AC-008 source from the real clips: concat of IMG_7067, 7068, 7070, 7069, 7067, 7068 (4K portrait H.264, timestamps kept via `-fps_mode passthrough`), cut to 60 s, re-encoded with `hevc_videotoolbox` (`-tag:v hvc1 -q:v 60`) + AAC. Result: HEVC 2160x3840, 60.00 s, 135 MB, in `$TMPDIR/beto-perf-media/hevc-vfr-4k-60s-<hash>.mov` (outside the repo, reused while the real clips are unchanged). Real clips are only read. Build takes ~35 s on first use and is not part of any measured time.
- Fail-ability: the threshold assertions are in the spec, margin is large (9.0 s vs 30 s, 1.07 s vs 5 s). I did NOT run a mutant (a lowered threshold needs a second spec file under tests/perf that I cannot delete afterwards). The one failure I did see (smoke run, `isVfr` assertion at spec line 117, rc=1, `media-smoke.txt`) shows the assertions run and can fail.
- Spec decision to review: `isVfr` is reported in PERF_JSON but not asserted. The app's probe (`src/main/media/probe-parser.ts:63`) flags VFR only when `r_frame_rate` and `avg_frame_rate` differ by more than 1%. The real phone clips differ by ~0.1% (e.g. IMG_7067: r 30000/1001, avg 243600/8123), so the app reports `isVfr: false` for them and for the HEVC clip built from them (all 6 runs). See question 1.

## Per-AC results
Commands run with `cd /Users/nguyenvanmanh/AI-Workspace/src/OnADate && BETO_REAL_MEDIA_DIR=/Users/nguyenvanmanh/BETO-media/real-clips npm run perf:locked -- <spec>`; each spec 3 times, rc=0 every time.

| AC | Spec / command | rc (x3) | Metric | Samples | Median | Worst | Threshold | Verdict |
|---|---|---|---|---|---|---|---|---|
| AC-008 | `tests/perf/media-derived.spec.ts` | 0,0,0 | proxy time, 4K HEVC ~60 s, click -> proxy done (6 samples: 2 tests x 3 runs) | 9.12, 8.86, 8.94, 9.01, 8.97, 9.00 s | 8.98 s | 9.12 s | <= 30 s | PASS |
| AC-010 | same | 0,0,0 | thumbs+waveform after proxy (6 samples) | 1.067, 1.067, 1.065, 1.075, 1.090, 1.093 s | 1.07 s | 1.09 s | <= 5 s | PASS |
| AC-040 | `tests/perf/project-scale.spec.ts` | 0,0,0 | p95 drag, 200 clips, 50 px/s: pointermove->rAF / ->after-frame / pointerup->rAF / ->after-frame | run1 0.2/1.4/15.1/15.5, run2 0.2/1.3/14.6/15.4, run3 0.2/1.4/15.1/16.0 ms | 0.2/1.4/15.1/15.5 ms | 0.2/1.4/15.1/16.0 ms | <= 100 ms (all four) | PASS |
| AC-040 | same | same | p95 drag, 200 clips, 2 px/s (zoomed out) | run1 0.2/2.0/15.9/18.2, run2 0.2/1.9/16.1/18.3, run3 0.2/1.9/15.9/18.1 ms | 0.2/1.9/15.9/18.2 ms | 0.2/2.0/16.1/18.3 ms | <= 100 ms | PASS |
| AC-015 | `tests/perf/preview-playback.spec.ts` | 0,0,0 | content fps / dropped (presented+dropped ~1800 slots) | 29.89 (6 dropped, 0.33%), 29.96 (2, 0.11%), 29.95 (2, 0.11%) | 29.95 fps, 0.11% | 29.89 fps, 0.33% (worst video track 0.22%) | fps >= 28.5 (owner 2026-11-16 Q3; AC text says 30), drop <= 5% | PASS |
| AC-016 | same | 0,0,0 | seek p95 (50 seeks, seed 42) | p95 32.9, 32.2, 32.0 ms (p50 15.3/15.6/15.8, max 83.2/95.4/94.7) | 32.2 ms | 32.9 ms (max 95.4) | <= 200 ms | PASS |
| AC-030 | `tests/perf/export-time.spec.ts` | 0,0,0 | export 5 min 1080p30, 2 tracks | 58.11, 57.62, 57.61 s | 57.62 s | 58.11 s | <= 150 s | PASS |

Output files (all under the scratchpad dir above): `media-run1..3.txt`, `scale-run1..3.txt`, `preview-run1..3.txt`, `export-run1..3.txt`. Machine load avg at the start of each run (from `*-uptime.txt`): media 2.93/5.61/8.88 (the third run started right after the two before it; proxy times did not move: 8.97, 9.00), scale 2.35/2.45/2.93, preview 3.63/2.81/3.51, export 3.54/3.86/5.24.

Compared with the P07 / t055 baselines (tester-261126-t055-final-verify): AC-015 29.95, AC-016 p95 32, export 58.0 s: this series matches (no regression flag).

## Still-frame latency (09a)
Re-measured: the integration test `tests/integration/media/still-frame.test.ts` prints `STILL_TIMINGS`. Command `npm run test:integration -- tests/integration/media/still-frame.test.ts`, 3 runs, rc=0 each, 3 tests passed each (`still-run1..3.txt`; load avg at start 2.20/3.51/3.75). This is an integration test (vitest), not a perf spec, and has no latency threshold of its own; the P09a note is "revisit at P14 if p95 > 1 s".

| Clip | p50 ms (3 runs) | p95 ms | max ms | SSIM min / mean |
|---|---|---|---|---|
| 1080p H.264 10 s | 29.0, 29.2, 29.5 | 32.9, 32.1, 33.7 (median 32.9) | 36.8, 39.1, 36.5 | 0.99147 / 0.99245 |
| 4K HEVC VFR 60 s (generated fixture, not the real-clip HEVC) | 98.3, 96.6, 99.6 | 113.0, 113.9, 113.3 (median 113.3) | 116.2, 114.4, 117.1 | 0.988917 / 0.99180 |

The t055-final-verify numbers were p95 54.4 / 144.5 ms under load 3.8-6.8; now 32.9 / 113.3 ms. Both far under 1 s.

## Caveats
- AC-008 clip is a 60 s HEVC clip built from the owner's real 4K H.264 phone clips (looped and re-encoded), not an original iPhone HEVC recording; no original 60 s HEVC VFR clip exists in `real-clips` (6 files: 4-25 s, 4 of them 4K H.264, 2 are 1080p H.264). Proxy time depends on decode + scale + h264_videotoolbox encode, so the HEVC re-encode is on the right path, but timestamp irregularity of a native iPhone HEVC file is not reproduced (see `isVfr: false`). The spike report asked for "re-measure with original HEVC VFR iPhone clip before P14".
- Perf specs measure inside the Electron renderer/main of this build with `BETO_TEST_HOOKS=1`; `out/` ends as a hook build (as the t055 report noted), run `npm run gate:release` before any release.
- AC-015 spec has no text overlays (AC lists 3 text; re-measured in P14 per spec header). AC-030 spec has no text/cues (same, P14). AC-040 "open <= 3 s" is not covered by the spec.
- Machine load was 2-9 (other agents) and the numbers still sit within ~2% run to run for AC-008/010/030, so no run looks distorted by load; the load is not controlled, so treat as "typical shared M2", not a quiet-machine number.
- 3 runs per spec, none failed, nothing flaky seen. Pids 90723 90737 90738 90739 90741 90745 90746 not touched.

## sha256 (first 16) of output files
media-run1 9204e536e17fa01f · media-run2 a4df770876bc47d2 · media-run3 19ff846e3f6b0898 · media-smoke 418e596801b52e7c · scale-run1 9946d4990862e7b0 · scale-run2 3c47e3f2eca67796 · scale-run3 b2e525f938becceb · preview-run1 e1cb017e6509aee5 · preview-run2 c34311157db8710e · preview-run3 fa9dd502837c1290 · export-run1 e003526c8431f9fe · export-run2 a0ace9d9ea61d2a0 · export-run3 3a30e4628a867024 · still-run1 4a3a5e2bfb6ed202 · still-run2 f2523144aa8dbaaa · still-run3 d9995774bbb8a119 · lint 672a13c6cfa37005 · typecheck 19eb51a1dc1b7487 · unit 64c6b11b29b491a6

## Unresolved questions
1. Should AC-008 be re-measured with a native iPhone HEVC VFR clip, and should the probe's VFR heuristic (> 1% difference r vs avg frame rate) change?
   - Khuyến nghị: accept the M2 number as AC-008 evidence for now (8.98 s median, 3.3x margin), keep a note "built from real 4K H.264 phone clips, re-encoded to HEVC"; ask the owner for one original iPhone 4K HEVC clip (~60 s) for the P14 re-measure; open a separate low ticket on the 1% heuristic (real phone clips are labelled CFR by the app although their timestamps jitter; the proxy still comes out CFR because of the `fps` filter, so no AC-008 failure).
   - Hệ quả nếu chọn sai: if the native HEVC VFR clip is slower to decode than my re-encoded one, P14 could find a number nearer 30 s; if the 1% heuristic is wrong for real phones, the media bin shows no "VFR" badge and AC-037 reasoning that relies on VFR detection may be incomplete.
   - Độ tin cậy: medium (the decode/scale/encode path is the same; the unknown is the native file's structure).
2. May PM close P04 / P05 / P07 "partial only because no M1 number" items on this M2 evidence (AC-008, AC-010, AC-040 drag, AC-015, AC-016, AC-030)?
   - Khuyến nghị: yes, per the owner's 2026-11-27 decision; record AC-015 as fps >= 28.5 (owner 2026-11-16 Q3) not 30, and AC-040 as drag-only (open <= 3 s unmeasured), AC-015/AC-030 as no-text variants with P14 re-measure.
   - Hệ quả nếu chọn sai: if the AC-015 floor is read as 30, a 29.89-29.96 result is a fail on the AC text; if AC-040 is marked fully verified, the 3 s open half has no evidence.
   - Độ tin cậy: high for the numbers, medium for the AC wording (PM's call).
3. Should AC-040 "open project <= 3 s" get its own perf test (T-025 follow-up)?
   - Khuyến nghị: yes, small test in `project-scale.spec.ts` or a sibling, timing `openProject` of the 200-clip project to first timeline paint; it was not in the T-025 scope as briefed, so I did not add it.
   - Hệ quả nếu chọn sai: AC-040 stays "partly verified" and the 3 s half could regress unseen.
   - Độ tin cậy: medium (the open path in the app may be a hook call, not a real file open).
4. Is a one-off mutant check of the new media spec needed (lower threshold to 1 s / 0.5 s, confirm FAIL)?
   - Khuyến nghị: run it in a scratch copy of the repo if wanted; I could not do it in place without leaving an extra spec file in tests/perf (no rm allowed).
   - Hệ quả nếu chọn sai: very low; the assertions are plain `toBeLessThanOrEqual` on a finite checked number, the smoke run showed the harness fails on a false assertion.
   - Độ tin cậy: high.
