## Summary
- Mode: run (+ baseline refresh + one independent mutant) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all (CI order) + perf x2 + gate · Range: none (no git); no failures, so nothing to classify new vs pre-existing
- WS: repo has no `.claude/`; WS = /Users/nguyenvanmanh/AI-Workspace. Report path given by caller.
- Typecheck: pass (0 errors) · Lint: pass
- Result: unit 1231 passed, 0 failed, 0 skipped · integration 139 passed, 1 skipped, 0 failed · scripts 130 passed · e2e 115 passed, 0 failed, 0 flaky, 0 skipped · perf 3 passed · gate pass · Verdict: **green**
- Mutant (delete `installCancelOnQuit(app, stills, log)`): FAIL as expected; same spec PASS on the unmodified repo.
- Not run: golden (no `tests/golden/**`, per earlier scope), M1 8 GB numbers. Skipped integration test = `test_export_60min_beepflash_av_offset_le_1_frame` (BETO_LONG gate, same as before).
- Coverage: not requested
- Output dir: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t055b/

## Đã thay đổi
Only these files, nothing in src/ or tests/:
- /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/unit-names-261126d.txt (1231 lines, sha256 cb111dfbae77bc4f, `LC_ALL=C` sorted, `sort -c` ok)
- /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/test-name-baselines/e2e-names-261126d.txt (115 lines, sha256 e99e6d2b971986ea)
- this report
Written with `cp -n`; older baselines untouched. Format as 261126c.

## Đã kiểm chứng
Commands (cwd repo, `caffeinate -i`, one run each, no re-runs, nothing flaky seen):

| # | Command | rc | Result | Output (t055b/) | sha256 (16) |
|---|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | tsc node + web, no errors | typecheck.txt | 19eb51a1dc1b7487 |
| 2 | `npm run lint` | 0 | eslint, no output | lint.txt | 672a13c6cfa37005 |
| 3 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=<dir>/unit.json` | 0 | Test Files 147 passed; Tests 1231 passed; 12.7 s | unit.txt | 05c8f628b2b94ec2 |
| 4 | `npm run test:integration -- --reporter=default --reporter=json ...` | 0 | Test Files 22 passed; Tests 139 passed, 1 skipped (140) | integration.txt | 4b1a5d0bb50ef3b6 |
| 5 | `npm run test:scripts` | 0 | tests 130, pass 130, fail 0, skipped 0 | scripts.txt | ac36973b51ec21c5 |
| 6 | `npm run e2e:locked` | 0 | 115 passed (2.8 m) | e2e-full.txt | fc45b72a1cbb2c91 |
| 7 | `npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0 | 2 passed (1.4 m) | perf-preview.txt | c5b97872c278240e |
| 8 | `npm run perf:locked -- tests/perf/export-time.spec.ts` | 0 | 1 passed (1.0 m) | perf-export.txt | b72ea671e67529ab |
| 9 | `npm run gate:release` (last) | 0 | `no test hooks in .../OnADate/out` | gate.txt | c5b39aa5a0a0a459 |
| 10 | `npx playwright test --list --project=e2e` | 0 | Total: 115 tests in 27 files | e2e-list.txt | not computed |

Deltas vs previous green (unit 1183, integration 139+1 skip, scripts 130, e2e 114): unit +48, e2e +1, integration and scripts unchanged. Unit files 140 -> 147.

### Perf (M2, load avg 6.5 at start of the preview run, 3.8 at the AC-016 test; 6.8 for the export test)
| Metric | P07 | Previous run (261126 verify) | This run | Flag |
|---|---|---|---|---|
| AC-015 fps | 29.95 | 29.92 | 29.97 (presented 1798, dropped 1, ratio 0.00056; threshold fps 28.5, drop 0.05) | no (>= 29.95) |
| AC-016 seek p95 | 32 ms | 31.6 ms | 32.1 ms (p50 15.8, max 84.1, 50 seeks; spec threshold 200) | no (p95 32.1 vs 32; flag is > 64) |
| Export 5 min 1080p30 2 tracks | 58.0 s | 58.13 s | 57.64 s (limit 150) | no |

Fix round 1 (gl-compositor split into gl-upload) shows no draw-loop regression: fps and p95 are at P07 level. Seek p50 15.8 ms is back to the dev's 16-17 ms (the previous run's 29.6 ms was load).

### Still latency and SSIM (integration, S-3)
- 1080p H.264: p50 41.9, p95 54.4, max 60 ms; ssimMin 0.99147, mean 0.99245
- 4K HEVC VFR: p50 113.9, p95 144.5, max 166.6 ms; ssimMin 0.988917, mean 0.99180
Both >= 0.95.

### Independent mutant: `installCancelOnQuit(app, stills, log)` removed
- Scratch copy: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t055b/mutant/ (rsync excluding node_modules, spike, out, test-results, plans; `node_modules` is a symlink to the repo's; fixtures and vendor copied). `diff` against the repo's `src/main/media/media-ipc.ts` shows exactly one deleted line (line 34).
- Run: `npm run e2e:locked -- tests/e2e/media/still-quit-kills-decode.spec.ts` in the copy, rc=1 (mutant-run.txt, sha256 a95521e2e93d3af9). Its build in `mutant/out/main/index.js` has the `installCancelOnQuit(` call once (jobs-ipc, line 3830), the repo build has it twice (also line 4735, the still one).
- Result: `test_stillFrame_real_quit_kills_a_still_decode_that_is_running` FAILED (14.6 s) at spec line 83 `expect.poll(() => pids.filter(isAlive)).toEqual([])`: received `[48413]` after the 10 s timeout. That is the live still ffmpeg shim surviving quit. The precondition (decode running before quit) held, so the test fails for the intended reason. The shim was killed by the spec's own `afterEach`; `ps` after the run showed no `beto-e2e-still-shim` process; I killed nothing by hand and touched none of the protected pids.
- Same spec on the unmodified repo (`npm run e2e:locked -- <spec>`, rc=0): 1 passed (1.7 s) (repo-run.txt, sha256 b2ca9b711022fc7a).
- Conclusion: the wiring line is now pinned by a test that fails without it.

### Repo untouched
`find <repo> -newer <marker-start> -type f` excluding node_modules, spike, out, test-results returned one file: `plans/.../reports/code-reviewer-261126-t055-fix-round-2-review.md` (the parallel reviewer's report, 23:53, not mine). Nothing under src/, tests/, docs/, configs. `out/` and `test-results/` were rewritten by builds and runs; `out/` is now a release build (after `gate:release`).

### Baseline diff 261126c -> 261126d (multiset `comm`, `uniq -d`)
- Unit: 1183 - 4 + 52 = 1231. Duplicates: 0.
  - Removed 4, all one intentional rename, in `tests/unit/main/media/still-frame-service.test.ts`: `test_stillFrame_odd_or_oversized_size_{1080,1919,1920,3840}_returns_validation_error` -> `..._size_{1919_x_1080,1920_x_1081,3840_x_2160,1080_x_1921}_returns_validation_error`. Dev report fix round 1, Low 3: "`it.each` titles `..._size_%s_x_%s_...`, 4 unique names". The old titles used only the width, so `1080` meant a 1080 x 1921 case and the titles hid the height. No other removal.
  - Added 52 by file: still-frame-service-outcomes 8 (new file), still-frame-service 8, still-frames-cache 9, still-frames-scheduling 5 (new file; it also holds tests moved from the cache file with unchanged titles), clip-source-chain 6, fetch-still 4, frame-renderer-capture 4, ipc-contract 4, gl-compositor-upload 3 (new file), frame-renderer-capture-overlap 1.
  - The 4 `ipc-contract` additions are `test_ipcSchema_stillFrame_rejects_relative_or_overlong_originalPath` and `test_ipcSchema_media:{ensureDerived,relinkCheck,relinkSearch}_accepts_relative_originalPath_for_relink_and_derived`. Neither the old stillFrame title nor the old 3-channel titles were in 261126c, so they were introduced and renamed within the fix rounds, not removed from the baseline.
  - The phase-named `test_ipcContract_version_3_lists_media_stillFrame` is still present.
- E2E: 114 -> 115. Removed 2 lines, added 3; the two removed are the same two tests with the line number moved by +4 (`still-frame.spec.ts:32` -> `:36`, `:46` -> `:50`). Net new test: `still-quit-kills-decode.spec.ts:62` `test_stillFrame_real_quit_kills_a_still_decode_that_is_running`. Duplicates: 0.
- Integration (no baseline file): count unchanged, 139 + 1 skip.

## Chưa kiểm chứng
- NFR-004 golden SSIM on the 1080p baseline: no `tests/golden`, not run (unchanged).
- M1 8 GB perf numbers: not run (T-025).
- One run per suite, so no flakiness data. Perf is on an M2 with other agents loading the machine (load avg 3.8-6.8).
- Mutant check covers one mutation (the wiring line). I did not mutate anything else; other fix-round mutants (the dev's 26 unit mutants) are the dev's claim, not re-run.
- "RED before GREEN" per step is the dev's claim.
- Test names contain the literal fixture string `secret.mp4` (`io-errors-errno-shape.test.ts`); not a secret. No secret values seen in any output.

## Còn lại
- Nothing blocks green. `out/` holds a release build; the next e2e/perf run rebuilds with hooks.
- The code-reviewer's round-2 report was written in parallel (file above); this run did not read it.

## Unresolved questions
1. The phase step-5 name `test_stillFrame_odd_or_oversized_size_returns_validation_error` does not exist verbatim (it is `it.each`, 4 titles `..._size_W_x_H_...`). Accept?
   - Khuyến nghị: accept; 4 unique titles cover 4 sizes, and the rename fixed ambiguous titles.
   - Hệ quả nếu chọn sai: a checklist that greps the exact phase name finds nothing (cosmetic).
   - Độ tin cậy: cao.
2. Should the new mutant (delete `installCancelOnQuit` in media-ipc) go into a standing mutation list for later phases?
   - Khuyến nghị: yes, note it in the phase-09a record; it costs about 15 s in a scratch copy.
   - Hệ quả nếu chọn sai: a later refactor of media-ipc wiring could drop the line and only this e2e spec would catch it, if someone remembered to run it (it is in the normal e2e suite, so CI would still catch it).
   - Độ tin cậy: trung bình.
