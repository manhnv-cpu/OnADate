## Summary
- Mode: run (+ independent mutation audit in a scratch copy) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all, full suites as asked · Range: none (no git run by order; baseline = tester-261127-t058-fix1-verify.md and its name list `scratchpad/p09/tfix1-unit-names.txt`)
- Raw output dir: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10a-tester/ (each .txt ends with `rc=`)
- Typecheck: pass (rc 0) · Lint: pass (rc 0, no output)
- Result: unit 1316 passed, 0 failed, 0 skipped (156 files) · integration 150 passed, 1 skipped (`BETO_LONG` 60-min test; baseline-known, dev reported the same), 0 failed (24 files) · e2e 117 passed (3.0 m) · golden 3 passed · gate:release pass. 0 failed, 0 flaky. Verdict: **green**
- Failures: none (nothing to classify new vs pre-existing).
- Not run: scripts suite (`test:scripts`) and perf suite (not in the list). No coverage requested.
- IPC check: `rg -n "IPC_CONTRACT_VERSION = 4" src/shared/ipc-contract.ts` = 1 hit (line 10). `rg -n "rasters-unsupported" src` empty.
- Dev claims confirmed: yes. Unit 1316 / 156 files, integration 150+1 skip / 24 files, golden min SSIM 0.991551 / 0.991731 / 0.983918 (equal to baseline and to dev), gate "no test hooks in out".

## Commands (cwd repo, one run each, requested order, Electron only through out/ lock)
| # | Command | rc | Result | sha256 (16) |
|---|---|---|---|---|
| 1 | `npm run typecheck` | 0 | tsc node + web clean | 5f10ad35f92ff97a |
| 2 | `npm run lint` | 0 | clean | fc3c32da741faa3d |
| 3 | `npm run test:unit -- --reporter=default --reporter=json --outputFile.json=<dir>/unit.json` | 0 | 156 files, 1316 passed, 13.4 s | 13b662c165daac2b |
| 4 | `npm run test:integration -- --reporter=default --reporter=json --outputFile.json=<dir>/int.json` | 0 | 24 files, 150 passed, 1 skipped, 125 s | 30249b9c5a6bd133 |
| 5 | `npm run e2e:locked` | 0 | 117 passed (3.0 m) | 2775c5f57cbe7b4c |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` x1 | 0 | 3 passed (36.8 s) | 3e7bf453f74d9172 |
| 7 | `npm run gate:release` (last) | 0 | `no test hooks in .../OnADate/out` | e28a7c5adf03764e |
| extra | `npx playwright test --list --project=e2e` (names only, no launch) | 0 | 117 tests / 29 files | e2e-list.txt |

Golden (run x1): baseline-cuts-1080p min 0.991551; boundaries 0.991731; self-check-720p 0.983918 (mean 0.986005). Times 15.7 / 14.6 / 6.3 s. All identical to baseline to 6 digits.

## 1. Test-name diff vs 261127 baseline (multiset, LC_ALL=C)
- Unit 1238 -> 1316 (+78 = +79 added, -1 renamed). Lists: `unit-names.txt` (current), baseline `p09/tfix1-unit-names.txt`.
- **Removed: 1, with a replacement** (rename in the A3 patch): `tests/unit/shared/ipc-contract.test.ts :: test_ipcContract_version_3_lists_media_stillFrame` -> `test_ipcContract_version_4_still_lists_media_stillFrame` (same body intent, version 4). No finding.
- The dev's note "size + cue-cap tests moved to `subtitle-service-limits.test.ts`": those tests did not exist in the 261127 baseline (new in 10a, split into a second file only to keep each file under 200 lines). Nothing was removed from the baseline by that move. The new file holds 5 tests: `import_20001_cues_returns_srt_too_many_cues`, `import_cap_counts_valid_cues_only`, `import_exactly_10MiB_is_read`, `import_exactly_20000_cues_is_read`, `import_over_10MiB_returns_srt_too_large`.
- Added 79 by file: srt.test.ts 16 · overlay-spans.test.ts 15 · subtitle-service.test.ts 11 · export-raster-check.test.ts 10 · overlay-stage.test.ts 10 · overlay-geometry.test.ts 5 · subtitle-service-limits.test.ts 5 · open-subtitle-dialog.test.ts 3 · export-service-rasters.test.ts 2 (`..._with_a_missing_picture_is_refused_before_anything_is_written`, `..._valid_rasters_written_one_at_a_time_then_job_starts`) · ipc-contract.test.ts 2 (the renamed one + `test_ipcContract_version_is_4_and_openSubtitle_req_empty`). Sum 79. 1238 - 1 + 79 = 1316, matches the run.
- E2E: 117 -> 117, `diff` of sorted names including file:line is empty (no change).
- Golden: 3 playwright names and line numbers identical to baseline (`baseline-cuts.spec.ts:50`, `:65`, `harness-self-check.spec.ts:15`).
- Integration: baseline only listed 8 golden integration tests (unchanged, all present). Full integration list now 151 (150 + 1 skipped); new 3 in `tests/integration/export/text-overlay-burn.test.ts` (`burn_off_draws_no_cue_and_needs_no_cue_picture`, `cues_on_both_sides_of_a_segment_cut`, `text_png_visible_only_inside_its_frames`). Counts match the previous full run's 150 passed (dev report); no earlier full-name baseline exists to diff the rest against.
- Skips: 0 skipped in unit JSON (all 1316 `passed`). `it.skipIf(...)` in `path-guard-identity.test.ts` is older code and did not skip here.

## 2. Can the new 10a tests fail? (mutants in scratch copy only)
Scratch: `<dir>/repo` (copy of src, docs, tests/unit|support|fixtures, configs; node_modules symlinked). Nothing in the repo was edited. Script `mutate.py`, logs `mutants.txt`, `mutants2.txt`. Each mutant = one replacement, file restored, targeted run of the 10a unit tests (93 tests; baseline run on the unmutated copy green: `scratch-base.txt`). Independent of the dev's 33+5 mutant list (overlap on purpose: NUL check, ms x100, end==start, latest-start, clamp).
Result: 81 mutants in two batches, **60 killed, 21 survived**. First batch 75 mutants (`mutants.txt`): 57 killed, 18 survived. Second batch 6 edge-tie mutants (`mutants2.txt`): 3 killed, 3 survived.

Killed (all the contract items hold): UTF-8 non-fatal, UTF-16 LE/BE branches removed, UTF-16 non-fatal, ms->us x100 (start and end), minute range, warning line number, blank-line drop on serialize, CRLF split, empty text, zero-width characters, serialize index base, cue/text clipping to the window (3 variants), latest-start-wins (stack pop and push boundaries), adjacent-span merge, withCues ignored, burn flag ignored (spans and `checkRasters`), subtitle position y and anchor, even-pixel geometry, 8 MiB cap value, 256 MiB cap value, total never accumulated, preset height over limit, IHDR size mismatch (width only / height only), PNG signature, missing / unknown / duplicate ref, `dialog:openSubtitle` write grant / wrong extension list / raw path, import guard bypass / ext check / zero cues -> SRT_PARSE_ERROR / `srt-too-large` boundary (stat `>` and read `>`) / cue cap (`>=`, 20001, check removed) / export write grant, ext, fresh uuid, empty trackId, warnings kept; cue-end edge at the exact half frame (-1us and +1us); text start floor.

Survivors, with my reading (G = gap in tests, E = equivalent or practically equivalent):
| Mutant | Reading |
|---|---|
| R1 per-picture `>` -> `>=` (exactly 8 MiB) | **G**: no test that exactly 8 MiB is accepted; only 8 MiB+1 refused. Phase says "≤ 8 MiB". |
| R3 total `>` -> `>=` (exactly 256 MiB) | **G**: same for the 256 MiB total; test uses 264 MiB. |
| R8 picture wider than preset not refused | **G**: only the height limit has a refusing test (1081 rows); no "wider than frame" case (R6 shows width == frame is accepted, but over-width never refused). |
| R9/R10 IHDR length / chunk type unchecked | G (low): signature-ok but non-IHDR first chunk not tested. ffmpeg would still reject; S-03 size rule is covered. |
| E3 cue start edge -1us, P14 +1us; E4 text start -1us; P13/P15/E5 text end/start +-1us | **G**: the half-frame tie is covered only for a cue END (34.5 frames at 1_150_000 us, killed). Cue start and both text edges have no tie test; a `+-1us` shift or a rounding change on the cue/text START passes. Text edges are checked only by a floor mutant (E6, killed). Integration test covers visibility in frames but with on-grid edges per dev note. |
| S9 short fraction ("1,5") padEnd -> padStart | G (low): dev's ruling "1,5 = 1.5 s" has no test. |
| S14 text line before timestamp not flagged | G (low): block without index line but junk first line has no test. |
| S16 `.` as ms separator | G (low): accepted by the parser, no test. |
| C6 `MAX_SRT_BYTES` 10 -> 11 MiB | G (low): tests import the constant, so the literal 10 MiB is not pinned (the `MAX_SRT_CUES` literal 20000 is pinned by `expect(...).toBe(20000)`). |
| C15 `not-a-file` unchecked | G (low): a directory named `x.srt` only fails with another reason; reason `not-a-file` untested. |
| P2 zero-length cue kept, P6 required-ids duration +1 frame | E: the sweep pops a zero-length cue at once; no item lies beyond the timeline end. |
| D4 `slice(0,1)` removed, D5 cancel ignored | E in practice: `openFile` (no multiselect) returns one path; Electron returns `[]` on cancel; the test mock feeds `[]`. |
No survivor shows a wrong shipped behaviour; they are missing boundary / negative tests. None breaks a stated success criterion; R1/R3/R8 and the cue-start / text tie rows touch the items you asked about (checkRasters limits, overlaySpansIn frame boundaries).

Other checks done by reading: `srt.ts`, `overlay-spans.ts`, `export-raster-check.ts`, `subtitle-service.ts`, `dialog-ipc.ts` (openSubtitle, `allowRead` only, `vetPaths` with `.srt`), `overlay-geometry.ts`. Limit of the audit: structural plus targeted mutation only; the "assert the wrong thing" class outside my mutant list is not covered. Not mutated: `overlay-stage.ts` filter graph beyond the dev's list (integration test with real ffmpeg covers visibility; I did not re-mutate it), `export-service.ts` sequential write.

## Hygiene
- `pgrep -fl vendor/ffmpeg` empty. PIDs 90723..90746 not touched. No `rm`, no git, no repo edit, real-clips and secrets untouched.
- `$TMPDIR`: `beto-*` count 87 (85 at the previous report): +2 from today's full integration/e2e runs. No `beto-golden-*` or `beto-frames-*`. Listed only, not deleted.
- `out/` is a release build (gate:release was the last Electron run).
- Scratch copy left in `.../p10a-tester/repo` (25 MB, node_modules is a symlink to the repo's).

## Unresolved questions
1. Add boundary tests for the survivors (exactly 8 MiB and exactly 256 MiB accepted, over-width refused, half-frame tie on cue start and on text start/end, IHDR chunk type) before 10a closes, or defer to 10b?
   - Khuyến nghị: add them now in a short fix round (all unit level, ~6 tests; no source change expected). The 8 MiB / 256 MiB equality and the over-width case matter most: they guard S-03, which 10a closes.
   - Hệ quả nếu chọn sai: a later `>=` slip refuses a legal 8 MiB picture, or lets a too-wide picture reach ffmpeg, with no red test; a tie slip makes a cue/text start one frame off between export and preview unnoticed.
   - Độ tin cậy: cao (each survivor reproduced in a scratch run; none is a product bug today).
2. Should `MAX_SRT_BYTES` be pinned to the literal 10 MiB in a test, like `MAX_SRT_CUES` is?
   - Khuyến nghị: yes, one `expect(MAX_SRT_BYTES).toBe(10 * 1024 * 1024)` line.
   - Hệ quả nếu chọn sai: the phase limit can drift without a failing test.
   - Độ tin cậy: cao.
3. The 87 stale `beto-*` temp dirs in `$TMPDIR` (grow by a few each full run): leave or clean?
   - Khuyến nghị: leave, keep the backlog item for suites to clean up after themselves (no tester deletion).
   - Hệ quả nếu chọn sai: slow growth of `$TMPDIR`; deleting while another agent runs can fail its test.
   - Độ tin cậy: trung bình (source suites not traced).


---

## Re-verify after fix round 1 (2026-11-27)
- Mode: run + scratch mutation · Range: none (no git; compared with my previous run in this file) · outputs `<dir>/r2-*.txt` (`<dir>` = /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10a-tester), each ends `rc=`.
- Result: **green**. 0 failed, 0 flaky, 0 skipped in unit; integration skips only the `BETO_LONG` test.

| # | Command | rc | Result |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | clean |
| 2 | `npm run lint` | 0 | clean |
| 3 | `npm run test:unit` (+ json) | 0 | 160 files, 1342 passed |
| 4 | `npm run test:integration` (+ json) | 0 | 24 files, 150 passed, 1 skipped |
| 5 | `npm run e2e:locked` | 0 | 117 passed (3.1 m) |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` x1 | 0 | 3 passed (31.7 s), min SSIM 0.991551 / 0.991731 / 0.983918 (unchanged) |
| 7 | `npm run gate:release` (last) | 0 | `no test hooks in .../OnADate/out` |

Dev claims confirmed: unit 1342 / 160 files, integration 150 + 1 skipped, golden 3, gate rc 0 all match "Fix round 1".

**(1) Names vs my previous run (1316).** Unit 1316 -> 1342 (+26): removed **none**, added 26: `overlay-spans-ties.test.ts` 13, `export-raster-check-limits.test.ts` 5, `subtitle-service-s03.test.ts` 5, `srt-warnings-cap.test.ts` 2, `subtitle-service-limits.test.ts` 1 (the C6 pin). Integration list (151) identical. E2E list (117) identical. All 1342 unit tests `passed` in the JSON.

**(2) Mutants, scratch copy only (`<dir>/repo` refreshed from the current repo; `r2-mutants.txt`).** Re-ran my 21 previous survivors + 5 new: 17 killed, 9 survived (182 tests per run, baseline of scratch = the repo suite).
- Killed now, from the 21 (13): P13, P14, P15, E3, E4, E5 (frame ties), R1, R3 (8 MiB / 256 MiB equality), R8 (over-wide picture), R9, R10 (IHDR length/type), C6 (10 MiB literal), C15 (`not-a-file`).
- New mutants, all killed: W1 warnings cap removed (2 tests red), W2 cap off by one, W3 cap 201, L1 `O_NONBLOCK` removed (FIFO test red).
- Still surviving (9):
  | Mutant | Reading |
  |---|---|
  | P2 zero-length cue kept, P6 required-ids duration +1 frame, D4 `slice(0,1)` removed, D5 cancel ignored | equivalent / practically equivalent (as before), may stay |
  | S9 short fraction "1,5" padEnd -> padStart | gap, low (not in the fix round) |
  | S14 junk line before the timestamp not flagged | gap, low |
  | S16 `.` as ms separator | gap, low |
  | R17 `png.length < 33` -> `< 20` | gap, low. A truncated PNG of 20-23 bytes would then throw a RangeError in `pngSize` instead of `raster-not-png`; no test feeds such a short buffer. Uncaught in `checkRasters` itself; check whether `export:start`'s handler wraps it. |
  | L2 `O_NOFOLLOW` removed (new) | gap, low. The symlink test passes without the flag because `resolveAllowed` (canonical path) already refuses first. The flag is defence in depth against a swap between grant and open, which a unit test cannot cheaply provoke. |
- No survivor is a product bug today.

**(3)** `rg -n "rasters-unsupported" docs/API_CONTRACT.md src` -> no hit (rc 1).

Hygiene: `pgrep -fl vendor/ffmpeg` empty; pids 90723..90746 untouched; no git, no `rm`, no edit of src/tests; `$TMPDIR` `beto-*` count 88 (87 before: +1). `out/` is a release build (gate was last).

### Unresolved questions
1. Close the remaining low gaps (S9, S14, S16, R17, L2)?
   - Khuyến nghị: close S9/S14/S16 (3 tiny parser tests) and R17 (a 20-24 byte buffer with a PNG signature must give `raster-not-png`, not a throw) in the next touch of those files; leave L2 as documented defence in depth.
   - Hệ quả nếu chọn sai: an odd SRT time (`1,5`, `.`) or a truncated PNG changes behaviour with no red test; for R17 a RangeError could surface as `INTERNAL` instead of a typed refusal.
   - Độ tin cậy: trung bình-cao (mutants reproduced; the R17 throw path is by reading, not run).
2. Does `export:start` convert a thrown error from `checkRasters` into a typed result?
   - Khuyến nghị: have the developer confirm and add one test with a 24-byte buffer (signature + 12 bytes) that `checkRasters` returns `raster-not-png`.
   - Hệ quả nếu chọn sai: a hostile or corrupt 20-23 byte raster could end as `INTERNAL`, not a closed `raster-*` reason (S-03 is about closed reasons).
   - Độ tin cậy: trung bình (not run; the code path was not exercised).
