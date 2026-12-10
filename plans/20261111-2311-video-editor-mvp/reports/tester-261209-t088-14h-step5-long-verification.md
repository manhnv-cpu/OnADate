## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: T-088 long verification set (4 steps) · Range: none (failures `unclassified`)
- Scratchpad (SP) = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t088
- Typecheck / lint: not run (not in brief)
- Verdict: **red (unclassified)** for the AC-036 test as the repo defines it; **green** for steps 2, 3, 4. AC-036 itself is **PASS only in a scratchpad variant** (see step 1).

| # | Command | rc | Key numbers | Output file | sha256 (16) |
|---|---|---|---|---|---|
| 0 | `node SP/gen/gen-60min.mjs SP/fixtures-long 3600` (builds only the 60 min fixture with the repo's own fixture modules; `fixtures:gen --long` would write into tests/fixtures and rebuild all 12 files) | 0 | beepflash-1080p30-60min.mp4, 15 837 064 B, 510.0 s | SP/gen/gen60.txt | n/a |
| 1a | `BETO_LONG=1 BETO_LONG_FIXTURE_DIR=SP/fixtures-long npm run test:integration -- tests/integration/export/av-sync.test.ts -t test_export_60min_beepflash_av_offset_le_1_frame` | 1 | 1 failed, 1 skipped, 600.2 s: `Error: export did not finish in time` at export-harness.ts:63 | SP/step1-avsync60.txt | b172f49685406759 |
| 1b | scratchpad variant, same body, wait deadline 3 500 000 ms: `BETO_LONG_FIXTURE_DIR=SP/fixtures-long node scripts/build-tools/run-awake.mjs -- npx vitest run --config SP/variant/vitest.variant.config.mts` | 0 | 1 passed, 629.1 s. Assertions: outcome `done:true`, `events == 360`, `maxAbsOffsetFrames <= 1` | SP/step1b-avsync60-variant.txt | 360d8816f86cfc3e |
| 2 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 passed (2.9 m); waited on out-lock held by pid 32558 first | SP/step2-golden.txt | 84b63041e907b96d |
| 3 | `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts` | 0 | 1 file, 14 passed; `IPC_CONTRACT_VERSION = 4` (src/shared/ipc-contract.ts:10, test asserts `toBe(4)` and doc version equal) | SP/step3-ipc-contract.txt | 532803a970c3d5e5 |
| 4 | `BETO_REAL_MEDIA_DIR=$HOME/BETO-media/real-clips npm run perf:locked -- tests/perf/media-derived.spec.ts` | 0 | 2 passed (1.1 m), not skipped | SP/step4-perf-media-derived.txt | 077aa4972727fb88 |

### Step 1 detail (AC-036)
- 1a failure: `test_export_60min_beepflash_av_offset_le_1_frame`, tests/integration/export/av-sync.test.ts:45 -> export-harness.ts:82 -> `wait()` export-harness.ts:63. Message: `Error: export did not finish in time`. Classification: unclassified. Judgement: **test/harness defect, not an A/V result and not flaky**. `wait(jobId, timeoutMs = 600_000)` (export-harness.ts:52) is used by `h.run()` with no override, so the 3 600 000 ms vitest timeout on the test is unreachable; failure fires at 600.0 s exactly (600 035 ms).
- 1b evidence: with only the wait deadline raised, the same export passes in 629 s total (export + decode/measure). So the export took roughly 600 to 625 s on this M2 under load (loadAvg 9 to 11 on 8 cores at step 4, other agents active), i.e. it misses the 600 s harness deadline narrowly. The console.log lines in the variant (EXPORT_WALL_S, AVSYNC_JSON) were not printed by the reporter, so exact export wall time and the measured max offset value are **not recorded**; only the pass/fail of the three assertions is.
- 1b is not the repo test: it is a copy in SP/variant/av-sync-60min-variant.test.ts (node_modules symlinked in SP/variant). Repo test files unchanged.
- Fixture: not present in the repo (tests/fixtures/media/generated has no 60min file) and BETO_LONG_FIXTURE_DIR was unset; built into SP/fixtures-long.
- No `integration:locked` script exists; the integration project does not use out/, so the plain `test:integration` (run-awake wrapper) was used.

### Step 2 detail (golden, min SSIM per case, threshold 0.95)
Run 5 = SP/../tester-run5/golden.txt (GOLDEN_JSON lines). Full table: SP/ssim-compare.txt. **All 18 cases bit-identical to run 5 (delta 0.000000).**

| case | min SSIM | | case | min SSIM |
|---|---|---|---|---|
| baseline-cuts-1080p | 0.991551 | | fade-black | 0.965785 |
| baseline-cuts-1080p-boundaries | 0.991731 | | self-check-720p | 0.983918 |
| burnin-off-no-cues | 0.991351 | | text-cut-1080p | 0.992878 |
| burnin-off-with-cues | **0.951486** | | text-range-with | 0.991830 |
| burnin-on-1080p | 0.990397 | | text-range-without | 0.991627 |
| crossfade-4k-1080p60 | 0.990327 | | text-vertical1080 | 0.996091 |
| crossfade-colour-a | 0.984540 | | text-vi-1080p | 0.992778 |
| default-subtitle-with | 0.992774 | | effects-colour-1080p | 0.985281 |
| effects-colour-bars-1080p | 0.986603 | | effects-colour-letterbox-vertical | 0.994274 |

Thinnest margins to 0.95: burnin-off-with-cues 0.951486 (+0.0015), fade-black 0.965785. Unchanged from run 5, so no regression, but the first has little headroom.

### Step 4 detail (AC-008 / AC-010)
- AC-008 `test_perf_proxy_4k_hevc_vfr_60s_le_30s`: proxyS 15.40, threshold 30. PASS (17.3 s).
- AC-010 `test_perf_thumbs_waveform_ready_le_5s`: thumbnailsS 1.16, waveformS 0.17, derivedS 1.16, threshold 5. PASS (11.3 s). (proxyS 9.65 in this record.)
- Machine in JSON: Apple M2, 8 cores, loadAvg 9.3 to 10.9 during the runs (loaded host), still well inside thresholds.
- Caveat: JSON reports `"isVfr": false` for the built source although the test name says VFR; not investigated.
- Real-clips integrity: `find $HOME/BETO-media/real-clips -type f -exec shasum -a 256 {} + | sort` BEFORE = SP/step4-sha-before.txt (7 files incl. .DS_Store, sha256 of listing 9c6e0aab7fa341b5), AFTER = SP/step4-sha-after.txt (same); `diff` rc=0, **empty**.

### Failures
- `test_export_60min_beepflash_av_offset_le_1_frame` tests/integration/export/av-sync.test.ts:45 · `Error: export did not finish in time` (export-harness.ts:63) · unclassified · suspicion: harness 600 s default wait is shorter than a 60 min export (about 600 to 625 s here); not an A/V defect (1b passes).
- Known flakies (thumbnails-waveform.spec.ts:46, job-runner-limits JOB_STALLED): not exercised in this set.

## Đã thay đổi
- Only SP files, fixture SP/fixtures-long (60min + probe-120.mp4), SP/variant/*, this report. Runners wrote out/, test-results/, golden-artifacts/ as usual. No source, test, dist/**, or BETO-media change (step 4 diff empty). No git, rm, kill, install, network used.

## Đã kiểm chứng
- Steps 2, 3, 4 as above (rc 0, numbers from the output files). IPC version 4. Real-clips sha unchanged.
- AC-036 assertions (events 360, offset <= 1 frame, export done) pass in the scratchpad variant on a 60 min beepflash built by the repo's fixture generator.

## Chưa kiểm chứng
- AC-036 via the unmodified repo test: it fails at the 600 s wait; a pass needs the test or harness to allow a longer wait.
- Exact export wall time and measured max A/V offset value for 60 min (variant output did not print console.log).
- Whether the miss is deterministic: one failing attempt of the real test, one passing of the variant; not repeated.
- typecheck, lint, unit/e2e/integration full suites, gate:release: not in brief, not run.
- Real-clip VFR nature (`isVfr:false` in AC-008/010 JSON).

## Còn lại
- Decision on the 600 s default in tests/integration/export/export-harness.ts:52 / av-sync.test.ts:45 (below).
- Re-run of AC-036 through the repo test after that fix.

## Open questions
1. Raise the export wait for the AC-036 test (for example `h.run` taking a `timeoutMs`, or `h.wait(jobId, 3_500_000)` in av-sync.test.ts) so the real test can run?
   - Khuyến nghị: yes, a developer edits the test/harness (not the tester), then tester re-runs 1a; keep my variant's 3 500 000 as the value.
   - Hệ quả nếu chọn sai: if left, AC-036 fails or passes only by timing luck at the 600 s edge and the 14h gate cannot be closed on evidence from the repo test.
   - Độ tin cậy: high that the harness deadline is the cause (failure at exactly 600.0 s, variant passes); medium on the export time (600 to 625 s is inferred, not measured).
2. Accept the variant pass (SP/step1b) as AC-036 evidence for the 14h step 5 sign-off?
   - Khuyến nghị: accept provisionally and mark "variant, not repo test"; close fully only after question 1.
   - Hệ quả nếu chọn sai: if rejected, step 5 stays open for a fix round; if accepted without the caveat, the repo's own AC-036 command is still red.
   - Độ tin cậy: medium.
3. Keep burnin-off-with-cues golden (min 0.951486 vs 0.95)?
   - Khuyến nghị: leave as is (identical to run 5), track the margin; do not touch DEFAULT_MIN_SSIM.
   - Hệ quả nếu chọn sai: a small renderer change could tip it under 0.95 and show as a golden fail unrelated to the change.
   - Độ tin cậy: medium (cause of the lower SSIM in that case not investigated).
