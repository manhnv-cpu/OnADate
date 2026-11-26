## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261114-t014-ffmpeg-filter-allow-list.md
- Phase: T-014 (P02 follow-up, finding N1) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (2 follow-ups for other phases listed below, outside OWNED)
- Tasks: T-014: done (allow-list + gate + tests + rebuild + docs text). `security-auditor` verdict on `ssim:stats_file`: not mine, noted in P02/P08/P12.
- Files changed (all within OWNED: yes):
  - scripts/ffmpeg/configure-flags.txt (filters block rewritten: `--disable-filters`, 43 filters, `--disable-filter=` guard now 14 names)
  - scripts/ffmpeg/buildconf-rules.mjs (REQUIRED_FILTERS removed, `ALWAYS_ON_FILTERS`, `policy.filters`, filters go through `checkAllowList`, `FORBIDDEN_FILTERS` 7 -> 14)
  - scripts/ffmpeg/buildconf-test-fixtures.mjs (`ALLOWED_FILTERS`, `CLEAN_FILTERS`, `runChecker`, `violates` moved here)
  - scripts/ffmpeg/check-ffmpeg-buildconf.test.mjs (imports helpers, REQUIRED_FILTERS -> CLEAN_FILTERS)
  - scripts/ffmpeg/build-ffmpeg-lgpl.test.mjs (flag-contract test: `--disable-filters` + guard contains the 7 original names, no longer pins the exact line)
  - scripts/ffmpeg/check-ffmpeg-filter-allow-list.test.mjs (new, 12 tests, 119 lines)
  - .github/workflows/ffmpeg-build.yml (step label only; no action or SHA touched)
  - licenses/ffmpeg/SOURCE.md (configure line regenerated from the real build; attack-surface bullet)
  - plans/.../phase-02-*.md (+1 Security bullet), phase-08-*.md (+1 bullet, 1 sentence corrected; 13 887 B), phase-12-*.md (new `## Security Considerations`; 9 286 B). All < 15 KB.
  - vendor/ffmpeg rebuilt (git-ignored).
- Typecheck: n/a (only .mjs/.txt/.md/.yml touched) · Tests: `node --test 'scripts/**/*.test.mjs'` exit 0, 101 pass / 0 fail / 0 skipped · Lint: not run (no lint target for scripts/ffmpeg; `eslint .` covers src/tests, not touched)
- Not run: `vitest`/`playwright` suites (outside OWNED, another developer is editing src/**). Real-GitHub-runner CI run of `ffmpeg-build.yml` (cannot here).
- RED evidence: before the rules/flags change, 15 of 37 tests failed. Key ones: `test_filterGate_extra_filter_listed_exits_1_not_in_allow_list` (`drawtext` in `-filters` gave `{"violations":[],"missing":[...old REQUIRED_FILTERS...]}`, no allow-list violation), `test_filterGate_empty_filter_output_fails_closed` (no `no filters listed` violation), `test_filterGate_file_reading_or_writing_filters_each_exit_1_with_explicit_message`. After: 101/101. Second RED: `test_filterPolicy_allow_list_contains_every_filter_configure_forces_for_the_ffmpeg_program` failed (crop, rotate absent) before I added them to the flags.
- Contract: `configure-flags.txt` is still the single source; gate expects `-filters` == `--enable-filter=` names + `buffer abuffer buffersink abuffersink`.
- Rulings: see section Rulings.
- Needs outside OWNED: 2 text edits in phase-11 and phase-12 (proposed diffs below).
- Unblocks: P08 (compile-export test can import the allow-list), P09/P10/P12 golden (ssim still present), P04 (tile present).
- Deferred / known gaps: `security-auditor` ruling on `ssim`; P11/P12 measurement approach (below).

## Commands and results (all run after the last edit to code/flags)
| Command | Exit | Result |
|---|---|---|
| `MACOSX_DEPLOYMENT_TARGET=13.0 bash scripts/ffmpeg/build-ffmpeg-lgpl.sh` (twice: after first flags, after adding crop/rotate) | 0 | `BUILD_OK`, ~95 s each, sha256 ok |
| `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` | 0 | `{"violations":[],"missing":[]}` |
| `node scripts/ffmpeg/check-macho-bundle.mjs vendor/ffmpeg` | 0 | `{"checked":9,"violations":[]}`, minos 13.0 |
| `node --test 'scripts/**/*.test.mjs'` | 0 | tests 101, pass 101, fail 0 |
| `npm run fixtures:gen` | 0 | 11 files, all `ok`, manifest `verified` true for 11/11 (it uses `vendor/ffmpeg`) |
| smoke script (scratchpad `smoke-filters.sh`, 17 cases) | 0 | `FAILURES=0` |
| `ffmpeg -filters` count | | 439 -> 43. `metadata curves arnndn fieldhint psnr vmafmotion ametadata signalstats astats`: 0 hits |

Smoke cases (all exit 0, fixtures from `tests/fixtures/media/generated`): xfade graph (per-clip `setpts,fps,scale,pad,format,setsar` + `xfade` + `fade` + audio `aresample,aformat,afade,adelay,volume,amix,apad,atrim`, 3 inputs, h264_videotoolbox + aac, spike `build-graph.mjs` shape); overlay of looped PNG with `enable=between`, `color` gap + `concat` filter + `trim` + `null`; transparent `yuva420p` gap overlay; `lutyuv` + `hue`; concat demuxer `-c copy`; 4K HEVC VFR proxy; thumbnail sprite `fps,scale,tile`; waveform `-ac 1 -ar 8000 -f s16le`; audio-only proxy; autorotate 90/180/270/45 (displaymatrix via `-display_rotation`); `volumedetect`; `silencedetect`; `ssim`; fixture sources (`aevalsrc`, `sine`+`volume enable`+`pan`, `testsrc2`, `color`+`settb`+`setpts`).
Negative checks on the new binary: `metadata=...:file=<path>` -> `No such filter: 'metadata'`, no file created; `curves=psfile=...` -> `Filter not found`; `movie=` -> `Invalid argument` (unknown filter). `ssim=stats_file=<path>` still writes the file (56 bytes): that is why the app-side rule exists.

## Final filter list (43) and why
Always built in by libavfilter (4): `buffer abuffer buffersink abuffersink`.
Forced by FFmpeg 9.0.2 `./configure` `ffmpeg_select` (cannot be disabled while building the `ffmpeg` program): `aformat anull atrim crop format hflip null rotate transpose trim vflip`. I found `crop` and `rotate` only after the first rebuild (the gate reported them as extra); they cannot be removed without dropping the CLI, so they are listed and tested.

| Filter(s) | Needed by |
|---|---|
| `setpts` `fps` `scale` `pad` `format` `setsar` | P08 Key Insights line 13 (per-clip chain); `spike/export/build-graph.mjs` `fit()`; P04 proxy (`spike/derive/make-proxy.sh:31`) |
| `trim` | P08 Risk (`trim=start=` for VFR clips); ffmpeg inserts it for `-ss/-t` (`ffmpeg_filter.c:1540`); forced by configure |
| `concat` | P08 line 14 (join per track); `build-graph.mjs` `concat=n=` |
| `color` | P08 line 14 (`color=black`, transparent gap); fixtures `beepflash` |
| `overlay` | P08 line 14, P10 text PNG `overlay=enable='between'`; fixtures `beepflash` |
| `null` `anull` | `fftools/ffmpeg_mux_init.c:436` inserts them whenever a stream has no `-vf/-af`; spike `[v1_0]null[base]` |
| `xfade` `fade` | P12 (crossfade, fade from/to black) |
| `lutyuv` `hue` | P12 / OQ-016, `spike/ffmpeg/check-color-formula.py:16` |
| `transpose` `hflip` `vflip` `rotate` `crop` | autorotate and container crop inserted by ffmpeg (`ffmpeg_filter.c:1633-1665`, `1900-1935`); spike "rotation baked by ffmpeg autorotate" |
| `tile` | P04 thumbnail sprite (`make-thumbs-waveform.sh:7`) |
| `asetpts` `atrim` `aresample` `aformat` `adelay` `amix` `apad` | P08 line 15 audio chain; `build-graph.mjs` `AF`; `aresample`/`aformat` also auto-inserted for `-ar/-ac` (`ffmpeg_filter.c:1789`) |
| `volume` `afade` | P11 (gain, fades), spike; fixtures `volume=0:enable=` |
| `silencedetect` | P08 `av-sync.ts` (beeps), fixtures `fixture-audio-check.mjs:30` |
| `volumedetect` | P11 `meanVolumeDb`, fixtures `fixture-verify.mjs:76` |
| `ssim` | golden tests only (P09 `ssimOf`, P10, P12); not used by the shipped app |
| `aevalsrc` `sine` `testsrc2` `pan` `settb` | fixture generator only (`fixture-builders.mjs`); `settb` also P12 fallback |

Not added although named in the brief: `acrossfade` (no phase or spike uses it; audio fades are `afade`+`adelay`+`amix`), `signalstats` (see Rulings), `psnr`/`astats`/`asetnsamples`.

## Rulings
- Ruling: dropped `signalstats` (was in old REQUIRED_FILTERS) and did not add `astats`/`asetnsamples` · because `signalstats` and `astats` only expose values through `metadata`/`ametadata`, which the brief requires absent; with no print filter they are useless · cost if wrong: P11/P12 tests need a JS decode path (see proposed diffs); re-adding is a one-line flag change.
- Ruling: `crop` and `rotate` are in the allow-list even though no phase line needs them · because configure's `ffmpeg_select` forces them on (verified: first rebuild listed them; source `./configure` lines 4378-4380) · cost if wrong: none, they have no file-reading option.
- Ruling: `ALWAYS_ON_FILTERS` (4 buffer filters) is a constant in `buildconf-rules.mjs`, not in the flags file · because they are not configurable (`allfilters.c` lines 631-634) and `--enable-filter=buffer` would be meaningless · cost if wrong: a future FFmpeg that makes them configurable would show them as extra (gate fails closed).
- Ruling: one `--enable-filter=<name>` per line instead of a comma list (as the brief said), demuxers unchanged · cost if wrong: none (parser accepts both).
- Ruling: corrected P08 Security line: `-format_whitelist concat,mov` for the concat demuxer · because `-format_whitelist concat` alone fails on the new build (not filter related; I did not re-test the old binary): `Format not on whitelist 'concat'` raised from the inner `mov` open (smoke case, exit 234; with `concat,mov` exit 0, 14.02 s output) · cost if wrong: P08 dev uses the old text and sees the error immediately.
- Ruling: did not touch L1 (protocol regex indent) from the review; not part of T-014 · cost if wrong: still Low.

## Proposed diffs outside OWNED (not applied)
1. `phase-11-audio-mix-gain-detach-fade.md` step 5 (line ~43): replace "`rmsWindowsDb(file, windowMs)` (`asetnsamples` + `astats=metadata=1:reset=1` + `ametadata=print`)" with "`rmsWindowsDb(file, windowMs)` (decode with `-f s16le -ac 1 -ar 48000 -` and compute RMS per window in JS)". Also Overview line 9 and plan.md AC-022..025 row mention `astats`: change to `volumedetect` + PCM decode.
2. `phase-12-color-adjust-and-transitions.md` step 8 (line ~48): replace "`signalstats` YAVG từng khung" with "luma trung bình mỗi khung: giải mã `scale=32:18,format=gray` ra rawvideo và tính trung bình bằng JS (như `scripts/fixtures/fixture-verify.mjs` `forEachGrayFrame`)".

## Questions / open points
1. Q: Keep `ssim` in the shipped binary, or build a separate test-only FFmpeg (or strip `ssim`, `aevalsrc`, `sine`, `testsrc2`, `pan`, `settb` from release)? Today the same `vendor/ffmpeg` serves tests and the app bundle, so those test filters ship. `ssim` is the only one with a file-writing option (`stats_file`, confirmed 56 bytes written).
   - Khuyến nghị: let `security-auditor` rule; if it says remove, split into two flag sets (test build keeps them, release build drops them) and gate each. Until then the app-side rule (typed values only, no user text in options) stands.
   - Hệ quả nếu chọn sai: keep and the rule is violated by a future code path -> arbitrary file overwrite by a crafted filter string; split too early -> two builds to maintain and CI time doubles (~95 s locally, 10-20 min on CI).
   - Độ tin cậy: medium (70%).
2. Q: Should P11/P12 tests adopt the JS decode path (proposed diffs 1 and 2), or should `metadata`/`ametadata` be re-allowed for tests only?
   - Khuyến nghị: JS decode path; the helpers already exist in `scripts/fixtures/fixture-verify.mjs`, and `metadata:file=` is exactly the arbitrary-write vector from N1.
   - Hệ quả nếu chọn sai: re-allowing them in the release binary reopens N1; staying with decode costs a few lines of JS per test.
   - Độ tin cậy: high (85%).
3. Q: A clip with an odd display rotation (not 0/90/180/270) uses the `rotate` filter, which is now forced into the build. Is that acceptable or should the app pass `-noautorotate` and reject such files at import?
   - Khuyến nghị: accept (smoke 45 degrees passed, `rotate` has no file option); revisit only if the auditor objects.
   - Hệ quả nếu chọn sai: rejecting at import hides real phone footage; accepting leaves one extra filter in the surface.
   - Độ tin cậy: medium (65%).
4. Q: P08 compile test should assert "every filter name in a compiled graph is in the allow-list". Should it read `configure-flags.txt` directly (couples src tests to scripts/) or a generated constant in `src/shared`?
   - Khuyến nghị: read the flags file in the test (single source, no generated drift).
   - Hệ quả nếu chọn sai: a duplicated constant drifts and the test passes while the build rejects the filter.
   - Độ tin cậy: medium (60%).

## Follow-up 1 (owner-approved, applies the "Proposed diffs outside OWNED" and open question 2 and 4 recommendations)
- phase-11 step 5: `rmsWindowsDb` now decodes `-vn -ac 1 -ar 48000 -f s16le -` and computes RMS dBFS per window in JS; added test `test_rmsWindowsDb_known_pcm_sine_minus_20dbfs_returns_minus_20`; Overview line no longer cites `astats`.
- phase-12 step 8 (AC-028): mean luma per frame via `scale=32:18,format=gray` rawvideo decode and JS mean (like `forEachGrayFrame`); the Security bullet was reworded so neither file names `signalstats` or `astats`.
- phase-08 Security: the compile test reads `scripts/ffmpeg/configure-flags.txt` directly (no second constant); `rotate` stays (forced by `ffmpeg_select`, no file option).
- Verify: `rg -n 'signalstats|astats' plans/20261111-2311-video-editor-mvp/phase-1[12]-*.md` exit 1 (no hits). Sizes: phase-08 14 254 B, phase-11 8 237 B, phase-12 9 483 B (all < 15 KB). plan.md still mentions astats in its AC-022..025 row (not mine).

## Follow-up 2 (owner-approved): review Re-review 2, L1 and L2
Files (all in `scripts/ffmpeg/`): `buildconf-rules.mjs` (100 lines), new `check-ffmpeg-listing-drift.test.mjs`, `check-ffmpeg-filter-allow-list.test.mjs` (131 lines, +1 test). No rebuild, no `fixtures:gen`, nothing outside `scripts/ffmpeg/` and this report.

- L1 fix: one `parseListing()` for `-filters`, `-demuxers`, `-protocols`. Filters and demuxers: header must end with a `---` line (else violation `no separator line`); after it every non-empty line must match the exact 9.0.2 row layout, otherwise violation `unparsed <filter|demuxer|protocol> line (layout drift?): "<line>"`. Rows: filter ` TS name  VV->V desc`, demuxer ` D [d ] name[,alias] desc`, protocol headers `Supported file protocols:`/`Input:`/`Output:` then `  name` (exactly 2 spaces). This also closes the older protocol-indent Low (3-space line now a violation).
- RED first: 4 of 5 new tests failed on the old rules (drifted filter lines `TSC`, 1-char flag, glued name, no I/O column, no flags; drifted demuxer and protocol lines; missing separator). The 5th (real 9.0.2 layout with legend and trailing blank lines, exit 0) passed before and after, as intended.
- One test assumption corrected after GREEN: a protocol row such as `  http:` is well-formed, so it is reported as `not in the allow-list` (still exit 1); the test now asserts that message separately instead of calling it drift.
- L2 test: `test_filterPolicy_exact_43_filter_names_pinned_adding_one_needs_a_reviewed_test_edit` compares the sorted literal 43 names with `parsePolicy(configure-flags.txt).filters`. Mutation shown: appending `--enable-filter=geq` to the flags file -> exit 1, RED in `test_filterPolicy_exact_43_...` and `test_filterGate_extra_filter_listed_...` (which uses `geq` as its extra). Reverted (`cmp` identical to the backup; `rg -c enable-filter=geq` finds nothing).
- Mutants on the new parser (6 in a scratchpad copy): second flag optional, name+I/O optional, demuxer flags loose, protocol indent loose, unparsed line ignored, missing separator ignored. First run left "name+I/O optional" alive; added two drifted lines (empty input side `->V`, missing name column), re-ran: all 6 killed.
- Verification after the last edit:
  - `node --test 'scripts/**/*.test.mjs'` exit 0: tests 107, pass 107, fail 0, skipped 0.
  - `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` exit 0, `{"violations":[],"missing":[]}` (real binary output parses under the strict rows).
  - `node scripts/ffmpeg/check-macho-bundle.mjs vendor/ffmpeg` exit 0, `{"checked":9,"violations":[]}`.
- Not changed: `-encoders` parsing still lenient (not in L1 scope).

## Follow-up 3 (owner-approved): audit condition C-1, test-only filter block
Spec read first: `phase-08-security-requirements.md` step 4 (begin marker right before `--enable-filter=ssim`, end marker right after `--enable-filter=pan`, `settb` after the block). Files: `scripts/ffmpeg/configure-flags.txt`, `buildconf-rules.mjs` (125 lines), `check-ffmpeg-buildconf.mjs`, new `buildconf-test-only-block.test.mjs`. No rebuild, no `fixtures:gen`, nothing outside `scripts/ffmpeg/` and this report.

- Flags file: `# @test-only-begin` ... `# @test-only-end` around `ssim`, `aevalsrc`, `sine`, `testsrc2`, `pan` (lines 83 and 90). `settb` moved after the end marker with its own comment (it stays enabled, not test-only). Flag order is unchanged, so the build line and `ffmpeg-configure.txt` stay identical (markers are comments; the build script strips them). `rg -n '@test-only-' scripts/ffmpeg/configure-flags.txt` prints exactly those 2 lines.
- Parser: `parsePolicy(text)` now also returns `testOnlyFilters` (Set of the `--enable-filter=` names inside the block); those names are still in `policy.filters`. New exports `TEST_ONLY_BEGIN`, `TEST_ONLY_END`.
- Fail closed (throws `policy error: test-only filter block ...`): no markers, begin only, end only, end before begin, two blocks, nested begin, malformed marker (typo or trailing text on any line mentioning `@test-only`), empty block, any non-`--enable-filter=` line inside the block. The checker CLI catches it and exits 2 with that message (shown in a scratch copy with the end marker deleted: exit 2).
- RED first: all 4 new tests failed (`testOnlyFilters` undefined, no markers). GREEN after: `test_filterPolicy_test_only_block_equals_ssim_aevalsrc_sine_testsrc2_pan`, `test_filterPolicy_markers_appear_exactly_once_each_in_configure_flags`, `test_filterPolicy_block_parsed_from_well_formed_text_and_comments_inside_are_ignored`, `test_filterPolicy_broken_markers_throw_policy_error_fail_closed` (10 broken variants).
- Slip fixed on the way: my first parser edit deleted the `names`/`encoderNames` helpers, which turned 38 tests red; restored and re-ran. Mutant "unclosed block allowed" killed.
- Verification after the last edit:
  - `node --test 'scripts/**/*.test.mjs'` exit 0: tests 111, pass 111, fail 0, skipped 0.
  - `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg` exit 0, `{"violations":[],"missing":[]}`; `ffmpeg -filters` rows: 43.
  - `node scripts/ffmpeg/check-macho-bundle.mjs vendor/ffmpeg` exit 0, `{"checked":9,"violations":[]}`.
- For P08: read the set via `parsePolicy(readFileSync('scripts/ffmpeg/configure-flags.txt','utf8')).testOnlyFilters` (import from `scripts/ffmpeg/buildconf-rules.mjs`); it throws if the markers are broken.
