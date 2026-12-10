## Summary
- Mode: run (+ baseline refresh + 2 independent mutants) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (CI/release order) + golden x2 + perf preview x1 · Range: none. No failure occurred, so nothing to classify new vs pre-existing.
- WS note: the repo has no `.claude/`; the workspace root is /Users/nguyenvanmanh/AI-Workspace (same as tester-261126-t055-final-verify). Report path was given by the caller. Rule 0 literally says "stop" when the given WS lacks `.claude/`; I treated the caller's explicit path as OUTPUT_PATH and continued.
- Typecheck: pass (rc 0) · Lint: pass (rc 0, no output)
- Result: unit 1235 passed · scripts 130 passed · integration 147 passed, 1 skipped · e2e 117 passed · golden 3 passed (x2 runs) · perf preview 2 passed · gate pass. 0 failed, 0 flaky anywhere. Verdict: **green**
- Dev claims confirmed: yes, all numbers match (unit 148 files/1235, integration golden 8, e2e +2, golden min SSIM to 6 digits, gate rc 0, no `beto-golden-*` left).
- Mutants: 2 of 2 failed as intended (see Audit). Repo unchanged.
- Not run: M1 8 GB (dropped by owner); `tests/perf/export-time.spec.ts` and the media perf specs (caller asked only preview-playback). Skipped integration test = `test_export_60min_beepflash_av_offset_le_1_frame` (BETO_LONG gate, same skip as t055 baseline).
- Coverage: not requested
- Output dir: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t058/

## Commands (cwd repo, one run each unless noted; nothing re-run)
| # | Command | rc | Counts | Output file (t058/) | sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | tsc node + web, no errors | typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run lint` | 0 | no findings | lint.txt | 672a13c6cfa37005 |
| 3 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=...` | 0 | Test Files 148 passed; Tests 1235 passed; 14.06 s | unit.txt, unit.json | bef969a58b68cd78 |
| 4 | `npm run test:scripts` | 0 | tests 130, pass 130, fail 0, skipped 0 | scripts.txt | 427ea03f4719b4c6 |
| 5 | `npm run test:integration -- --reporter=default --reporter=json ...` (full) | 0 | Test Files 23 passed; Tests 147 passed, 1 skipped (148); 120 s | integration.txt, integration.json | 36fa1617afa09ce9 |
| 6 | `npm run e2e:locked` (full) | 0 | 117 passed (3.0 m), 0 failed/flaky/skipped | e2e-full.txt | 53a7b22d09c36b4a |
| 7 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` run 1 | 0 | 3 passed (30.4 s) | golden1.txt | dfbe85c5bab37c7d |
| 8 | same, run 2 | 0 | 3 passed (30.4 s) | golden2.txt | 3e1b19edb34163f0 |
| 9 | `npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0 | 2 passed (1.4 m) | perf-preview.txt | 10e002564b73726d |
| 10 | `npm run gate:release` (last of the Electron runs) | 0 | `no test hooks in .../OnADate/out` | gate.txt | 55bfe177369596a7 |
| 11 | `npx playwright test --list --project=e2e` / `--project=golden` (list only, no build, after gate) | 0 | 117 tests in 29 files / 3 | e2e-list.txt, golden-list.txt | not computed |

Deltas vs t055-final-verify (unit 1231, integration 139+1 skip, scripts 130, e2e 115): unit +4 (new `tests/unit/golden/golden-frames.test.ts`, 1 file), integration +8 (`tests/integration/golden/golden-frames.test.ts`), e2e +2 (`import-place-export.spec.ts:32`, `thumbnails-waveform.spec.ts:46`), scripts 0, golden new (3). Unit files 147 -> 148.

## Golden min SSIM (this M2 16 GB; two runs identical to 6 digits)
| Case | Preset | min | mean | frames | Playwright time run1 / run2 | <= 3 min |
|---|---|---|---|---|---|---|
| `test_golden_two_tracks_cuts_1080p_20_frames_ssim_ge_095` | 1080p | 0.991551 (frame 264) | 0.992757 | 20 | 12.9 s / 12.9 s | yes |
| `test_golden_two_tracks_cuts_1080p_boundary_frames_ssim_ge_095` | 1080p | 0.991731 (frame 60) | not printed | 8 (59,60,119,120,149,150,239,240) | 11.0 s / 10.9 s | yes |
| `test_golden_harness_720p_single_clip_20_preview_and_export_frame_codes_match` | 720p | 0.983918 | 0.986005 | 20 | 6.3 s / 6.3 s | yes |

All >= 0.95 (NFR-004). Per-frame values equal the dev's lists (golden1.txt/golden2.txt `GOLDEN_JSON` lines). `ls $TMPDIR | rg beto-golden` printed nothing (rg exit 1) after the runs.

## Perf: preview-playback, one run (load avg 5.5 at start, 4.1 at the AC-016 test)
| Metric | T-025 (3 runs) | This run | Flag |
|---|---|---|---|
| AC-015 fps | 29.89 / 29.96 / 29.95 (median 29.95) | 29.90 (presented 1794, dropped 5, ratio 0.0028; threshold fps 28.5, drop 0.05) | none: inside the T-025 range |
| AC-016 seek p95 | 32.9 / 32.2 / 32.0 ms (median 32.2) | 31.9 ms (p50 15.7, max 94.8, 50 seeks, threshold 200) | none |
No regression. One run only, machine shared with other agents.

## Test-name baselines (multiset compare against 261126d, `LC_ALL=C` sorted, `sort -c` ok, duplicates 0)
- Written with `cp -n` (older baselines untouched):
  - /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/unit-names-261127.txt (1235 lines, sha256 b391b6b081b7ae70)
  - .../e2e-names-261127.txt (117 lines, sha256 1f4c9ede3d5ef5f2)
  - .../golden-names-261127.txt (11 lines, sha256 dbfb3835b6fc9d3f): 3 `[golden]` Playwright cases + 8 integration cases of `tests/integration/golden/golden-frames.test.ts`
- Removed names: **none** (unit 0, e2e 0). Added: unit 4 (`test_golden_parseSsimAll_reads_all_value_from_stderr`, `..._without_all_line_throws`, `test_golden_evenSampleTimesUs_20_frame_starts_skip_first_and_last`, `..._more_samples_than_interior_frames_throws`), e2e 2 (above). 1231 + 4 = 1235; 115 + 2 = 117. Expected `it.each` suffixes `_k1`, `_k150`, `_k298` appear only in the integration golden file (not in the unit or e2e baseline sets), as additions.
- Note: e2e baseline lines carry `file:line`; no existing e2e line moved this time.

## Audit: can the new golden/e2e tests fail?
Scratch copy `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t058/mut/` (rsync without node_modules, spike, out, test-results, plans, .git; `node_modules` symlinked). Neither assertion was among the dev's mutation-proof rows. Both mutations were confirmed by `diff -r` against the repo's `tests/` (exactly one changed line each) before running.
| # | Mutation (scratch only) | Assertion targeted | Result |
|---|---|---|---|
| M1 | `golden-harness.ts:77` `c.sampleTimesUs ?? evenSampleTimesUs(...)` -> `evenSampleTimesUs(...)` (explicit times ignored) | `baseline-cuts.spec.ts:51` `expect(result.ssims).toHaveLength(8)` | `npm run test:golden -- --grep boundary_frames` in the copy: rc=1, FAIL at line 51 `Expected length: 8, Received length: 20` (mut1-golden.txt, sha256 dfd2365ddf793c04). The SSIM assertion on line 52 would still PASS here (min 0.991551): only the length check guards that explicit boundary times are honoured. |
| M2 | `integration-helpers.ts:6` `offsetPx = 0` -> `400` (drop 8 s right of lane start) | `import-place-export.spec.ts:45` clip placed `[[v1.id, 0]]` | `npm run e2e:locked -- tests/e2e/integration/import-place-export.spec.ts` in the copy: rc=1, FAIL at line 45, poll timeout, received start `8000000` vs expected `0` (mut2-e2e.txt, sha256 3035fbd658cbd9b2). |
Both failed on the targeted assertion, not on setup. Both runs executed real tests (`✘ 1 [golden]`, `✘ 1 [e2e]`), so the dev's symlinked-`scripts/` trap did not apply (scripts copied, not linked).

Repo unchanged: `find tests src -newer <marker-start> -type f` returned nothing (marker t058/marker-start, created before the first command). A repo-wide `find` (excluding node_modules, out, test-results, spike, .git) listed one newer file: `plans/20261111-2311-video-editor-mvp/reports/code-reviewer-261127-t058-phase-09-review.md` (the parallel reviewer, not mine). `out/` is now a release (hook-free) build from `gate:release`; `test-results/` was rewritten by Playwright. Protected pids 90723 90737 90738 90739 90741 90745 90746: all 7 still alive after my runs; I killed nothing.

## What I did not verify
- Dev claim "RED before GREEN" and its 20 other mutants: not re-run (dev's claim); I ran 2 of my own.
- Dev's own equivalent mutant (drop the 1 ms pre-roll in `extractFrame`) still passes: a known weak spot, not re-tested.
- One run per suite (two for golden), so little flakiness data; perf is one run on a loaded M2.
- `.git` exists in the repo directory although the caller said no git; I ran no git command.
- No secrets or personal data seen in outputs.

## Unresolved questions
1. WS has no `.claude/`. Should the next briefs pass WS = /Users/nguyenvanmanh/AI-Workspace (where `.claude/` lives) instead of the repo path?
   - Khuyến nghị: yes; keep the explicit report path.
   - Hệ quả nếu chọn sai: a strict tester run returns `Report: none` and runs nothing.
   - Độ tin cậy: cao.
2. Perf evidence is one run (29.90 fps, p95 31.9 ms) on a shared M2. Enough as "no regression vs T-025"?
   - Khuyến nghị: yes; both sit inside the T-025 3-run range.
   - Hệ quả nếu chọn sai: a small draw-loop regression hidden by load noise would pass; the thresholds (28.5 fps, 200 ms) are far looser than the numbers anyway.
   - Độ tin cậy: trung bình.
3. M1 shows the boundary case relies on `toHaveLength(8)` alone to prove explicit times are used. Add an assert that `result.ssims[i].tUs` equals the requested times?
   - Khuyến nghị: yes, one line in `baseline-cuts.spec.ts` (developer change, not mine).
   - Hệ quả nếu chọn sai: a harness change that keeps 8 samples but at other times would pass the boundary case unseen.
   - Độ tin cậy: trung bình.
