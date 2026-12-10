## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261130-t060-phase-10c.md
- Phase: phase-10c-text-subtitle-golden-ssim-and-regression-gate · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: 1 entry check: done · 2 AC-017 cases (3): done · 3 AC-021 cases (2) + startF assertion: done · Q1 vertical case: done · 4 two full golden runs: done · 5 regression gate: done (7 of 7 rc 0)
- Files changed (both new, no git here so no diff stat; `wc -l`): tests/golden/text-subtitles.spec.ts (+141), tests/golden/text-subtitle-cases.ts (+110), all within OWNED: yes. No src/, harness, frames or 10a/10b file touched (`ls -la tests/golden`: the other files keep their Nov 27 mtimes).
- Typecheck: `npm run typecheck` exit 0 · Tests: golden full x2 exit 0 (10 passed each), unit exit 0, integration/export exit 0, e2e 148 passed exit 0, perf 3 passed exit 0 · Lint: `npm run lint` exit 0 (after fixing one unused import of mine) · Gate: `npm run gate:release` exit 0 · Not run: none
- RED evidence: first run of the new spec = 6 passed, 1 failed (`test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095`: `frame 937: 0 dark px, text expected`). Cause was my own oracle (exact microseconds), not the product (see Ruling 1). After the fix: 7 passed. No case was below 0.95.
- Contract: none added. Consumes `runGoldenCase`, `GoldenCase`, `goldenArtifactPaths`, `DEFAULT_MIN_SSIM`, `ssimOf`, `planSegments`.
- Rulings: see below (4).
- Needs outside OWNED: none
- Unblocks: P10 close; P14 (AC-015 / AC-030 full-text perf).
- Deferred / known gaps: see "Chưa kiểm chứng".

## Output files (all under /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c/)
| File | rc |
|---|---|
| step5-new-spec-run1.txt (first run, 6 pass 1 fail) | 1 |
| step5-new-spec-run2-after-oracle-fix.txt (7 pass) | 0 |
| step6-golden-full-run1.txt (10 pass) | 0 |
| step6-golden-full-run2.txt (10 pass) | 0 |
| step7a-lint.txt (1 error: unused `makeProject` import, mine) | 1 |
| step7a-lint-rerun.txt | 0 |
| step7b-typecheck.txt | 0 |
| step7c-unit.txt | 0 |
| step7d-integration-export.txt | 0 |
| step7e-e2e-run1.txt (148 passed, 3.3 m) | 0 |
| step7f-perf.txt (3 passed, 2.4 m) | 0 |
| step7g-gate-release.txt (last) | 0 |
| fx.png (a fixture frame, for my own look) | n/a |

The unused import was removed after the full golden runs. It was an import only, so those runs still stand; typecheck, lint, unit, integration, e2e, perf and gate ran after it.

## Entry check
`rg -n "'test-results'" tests/golden/golden-harness.ts`: no match. `caseDir` uses `GOLDEN_ARTIFACTS_DIR = 'golden-artifacts'` (`golden-harness.ts:48-49`). T-059 Q3 is done.

## startF assertion
`planSegments(project, 30)[1].startF === 750`: PASS. It is its own test (`test_golden_burnin_plan_cuts_segment_at_frame_750`, 0-1 ms, in every spec run) and is asserted again at the top of both burn-in golden tests before any export.

## Min SSIM per case (preview vs export)
Run 1 and run 2 are the two consecutive full `npm run test:golden` runs. Isolated spec runs gave the same values.

| Case (GOLDEN_JSON name) | Run 1 min | Run 2 min | Delta | Frames |
|---|---|---|---|---|
| baseline-cuts-1080p (P09) | 0.991551 | 0.991551 | 0 | 20 |
| baseline-cuts-1080p-boundaries (P09) | 0.991731 | 0.991731 | 0 | 8 |
| self-check-720p (P09) | 0.983918 | 0.983918 | 0 | 20 |
| text-vi-1080p | 0.992778 | 0.992778 | 0 | 20 |
| text-cut-1080p | 0.992878 | 0.992878 | 0 | 6 |
| text-range-with (preview vs export, text project) | 0.991830 | 0.991830 | 0 | 8 |
| text-vertical1080 (Q1) | 0.996091 | 0.996091 | 0 | 10 |
| burnin-on-1080p | 0.990397 (frame 750) | 0.990397 | 0 | 10 |
| burnin-off-with-cues (preview vs burn-off export, meant to differ) | 0.951486 | 0.951486 | 0 | 4 |

All 3 P09 cases match their baselines and stay >= 0.95. The delta limit was 0.002; the measured delta is 0.

Other numbers of the two-render cases (same in both runs):
- `test_golden_text_only_inside_range_vs_no_text_export`: SSIM(export with text, export without) outside the range 20:1.0000 45:1.0000 250:0.9937 280:1.0000 (needs >= 0.99); inside 90:0.9672 150:0.9663 200:0.9666 230:0.9671 (needs < 0.99).
- `test_golden_burnin_off_export_has_no_subtitles`: SSIM(export burn-off, export without cues) 700/760/901/930 all 1.0000 (needs >= 0.99); preview vs burn-off export 0.9515-0.9569 (needs < 0.99).

## Tests written
10a/10b are covered by 7 golden tests, `test_<system>_<situation>_<expected>`, AAA comments:
- AC-017: `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095`, `test_golden_text_over_cut_boundary_frames_ssim_ge_095`, `test_golden_text_only_inside_range_vs_no_text_export`
- Q1: `test_golden_vertical1080_text_ssim_ge_095` (1080x1920 project and preset, white text, `outlinePx` 3 = 5.3 px at 1920 high, 10 frames in 60-239)
- AC-021: `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095` (the 10 frames of the phase), `test_golden_burnin_off_export_has_no_subtitles`, plus the `startF` test.

Every case also asserts the sample frames asked for, the export length (within 1 frame), and a dark-pixel check on the export picture (text band for text, subtitle band for cues). The pixel check is there because SSIM alone passes when text is missing on both sides.

## Rulings
1. Ruling: cue "on screen" oracle follows ADR-005 D3 (`usToFrame(start) <= k < usToFrame(end)`), not exact microseconds · because `overlay-spans.ts:3` documents the rule and the preview and export agree on frame 937 (SSIM 0.9972, both show no cue) while the cue ends at 31.234 s = frame 937.02 which rounds to 937 · cost if wrong: if the owner wants exact-us semantics, 10a/10b change, not this test.
2. Ruling: added a dark-pixel presence check (luma < 32, thresholds 200 present / 20 absent) in the OWNED helper · because fixture A is a soft gradient with a bright marker bar, so only the black outline is dark in the middle and lower bands; checked on the real exports in run 1 · cost if wrong: a fixture with dark content would false-fail; the thresholds are in one place (`text-subtitle-cases.ts`).
3. Ruling: style of the text is white `#FFFFFFFF`, bold, sizeRel 0.08, outlinePx 3; the subtitle style is white on `#000000B2`, sizeRel 0.07, bold, outlinePx 3 · because the phase asks for white text with a black outline; the subtitle outline and box make "burn-off differs from preview" robust · cost if wrong: none for the gate; the default product subtitle (outlinePx 0) is not what these cases exercise.
4. Ruling: the vertical case sets project settings to 9:16 1080x1920 · because the export dialog lists only presets of the project's aspect (`presetsForAspect`), so `vertical1080` is not selectable on a 16:9 project · cost if wrong: none.

## Perf compared with T-025 (reports/tester-261127-t025-m2-perf.md)
One run now (the gate asked for no repeats) against T-025's 3 runs. Same machine class (Apple M2, 8 cores), shared load: load1 5.70 at the export start, 4.2-4.6 in the playback tests.

| AC | Metric | Now | T-025 (runs) | Threshold | Result |
|---|---|---|---|---|---|
| AC-030 | export 5 min 1080p30, 2 tracks | 58.125 s | 58.11 / 57.62 / 57.61 s | <= 150 s | PASS, +0.9% vs median |
| AC-015 | fps / dropped | 29.936 fps, 3 of 1796 (0.17%) | 29.89 (0.33%), 29.96 (0.11%), 29.95 (0.11%) | >= 28.5, <= 5% | PASS |
| AC-016 | seek p95 / p50 / max | 32.0 / 15.8 / 84.9 ms | p95 32.9, 32.2, 32.0; p50 15.3-15.8; max 83-95 | <= 200 ms | PASS |

Important: `tests/perf/export-time.spec.ts` has no text overlays and no cues (its header says the full version is re-measured in P14). So the table does NOT re-measure `-loop 1` with real text PNGs. No perf number for export with text exists yet. Golden exports with text ran 5-26 s wall for 8-50 s of video, but they are not perf measurements. No threshold was changed.

## Đã thay đổi
- Created `tests/golden/text-subtitle-cases.ts`: project builders (single clip, cut, 50 s burn-in with the 3 cues), text and subtitle styles, frame helpers, the cue oracle, the dark-pixel check.
- Created `tests/golden/text-subtitles.spec.ts`: 7 tests.
- The harness writes pictures to `golden-artifacts/<case>/` (text-vi-1080p, text-cut-1080p, text-range-with, text-range-without, text-vertical1080, burnin-on-1080p, burnin-off-with-cues, burnin-off-no-cues) as it already does for P09; not mine to manage.

## Đã kiểm chứng
- Entry check, 7 new tests pass, 10 golden tests pass twice with identical min SSIM, lint / typecheck / unit / integration-export / e2e (148) / perf (3) / gate:release all rc 0. Exact commands and rc are in the file table above.
- Q2 was not needed: `raster-collection-time.spec.ts` passed this time (772 ms). No hang seen, so T-061 did not show up in this run; it is not shown fixed.
- Type-safety scan: 1 hit, a false positive (`: {}` as an empty object literal in a spread at `text-subtitle-cases.ts:40`, not a type).

## Chưa kiểm chứng
- Export time with text overlays (see the perf note). `-loop 1` cost at 5 min is not measured; P14.
- Margin of the "text only inside range" case: outside-range SSIM is 0.9937 at frame 250 (limit 0.99) because two VideoToolbox encodes of the same input differ by encoder noise there; inside is 0.966-0.967. Gap to the limit is 0.0037 on one side and 0.023 on the other. Stable across 3 runs here, but a different encoder load could move it.
- Only one machine (Apple M2, macOS 15, H.264 VideoToolbox). Hardware encoder results elsewhere unknown.
- Subtitle default style (outlinePx 0, `DEFAULT_SUBTITLE_STYLE`) is not covered by a golden; the cases use an outlined style.
- Only the first perf run of each spec (not 3 runs).

## Còn lại
- PM: mark P10c done and decide on P10 close; hand the P14 perf item (export with text, `-loop 1`).
- Nothing else for this phase.

## Unresolved questions
1. Should the "text-only-inside-range" outside-range limit (0.99 at frame 250 scores 0.9937) get a looser or per-frame limit if it flakes on other machines?
   - Khuyến nghị: keep 0.99 as the phase says; if it flakes, open a ticket instead of changing the limit here.
   - Hệ quả nếu chọn sai: a flaky golden blocks the P10 gate on a noisy machine; or a loose limit hides a leaked text pixel.
   - Độ tin cậy: medium (3 identical runs, one machine).
2. Should P14 add a text-and-cue variant of `export-time.spec.ts` so `-loop 1` with text PNGs is measured?
   - Khuyến nghị: yes, as the spec header already plans; reuse `singleClipProject`-style builders but do not touch this phase's files.
   - Hệ quả nếu chọn sai: AC-030 stays proven only for the no-text case; a slow `-loop 1` path would show up late.
   - Độ tin cậy: high.
3. Is ADR-005 D3's frame rule (cue ends at `round(end)`, so a cue ending at 31.234 s does not show on frame 937 that starts at 31.2333 s) what the owner wants for off-grid cues?
   - Khuyến nghị: yes, keep it: preview and export agree and the rule is documented.
   - Hệ quả nếu chọn sai: off-grid cues would be one frame shorter at the end than a viewer's clock says (33 ms); changing it means editing 10a and 10b.
   - Độ tin cậy: high.

---

# Fix round 1 (2026-12-01): tighten the golden checks

## Summary
- Status: completed. Only `tests/golden/text-subtitles.spec.ts` (191 lines) and `tests/golden/text-subtitle-cases.ts` (191 lines) changed. The harness, frames file, golden-codes, src/ and the P09 specs are untouched (`ls -la tests/golden`: their mtimes are still Nov 27).
- Tests: spec alone 9 passed (rc 0); full golden x2 = 12 passed each (rc 0), min SSIM identical in both runs (delta 0, limit 0.002), P09 cases unchanged. typecheck rc 0, lint rc 0, `gate:release` rc 0 (last).
- Frame-250 verdict: encoder state, not an overlay residual (numbers below). Q2 STOP condition not hit. Confidence medium-high, not proof.
- Outputs, all under /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-fix1/ (each test run ends with rc=):

| File | rc |
|---|---|
| step1-new-spec-run1.txt (first run: 10 pass, incl. the temp control) | 0 |
| step1-new-spec-run2-final.txt (final spec, 9 pass) | 0 |
| shift-demo-a-subtitle-y-0.85.txt (expected to fail) | 1 |
| shift-demo-b-vertical-size-literal-swapped.txt (expected to fail) | 1 |
| step2-golden-full-run1.txt / step2-golden-full-run2.txt (12 pass each) | 0 / 0 |
| step2-min-ssim-both-runs.txt | n/a (extract) |
| step3-typecheck.txt / step3-lint.txt | 0 / 0 |
| step4-gate-release.txt (last) | 0 |
| pre-typecheck.txt, pre-typecheck2.txt, pre-lint2.txt (before the final runs) | 0 |
| m4-existing-artifacts-diff.txt, m4-control-diffmaps.txt, m4-density.txt, m4-keyframes.txt (frame-250 analysis) | n/a (analysis) |
| darkprofile-before.txt (ink rows measured before designing the check) | n/a |

Analysis scripts (diffmap.py, bigdiff.py, density.py, darkprofile.py) and the `gop-probe.mp4` made with the vendored ffmpeg are in the same directory. They only read pictures in `golden-artifacts/`.

## Items
| # | Item | Status | Where (file:line) and test |
|---|---|---|---|
| 1 | M1 preview ink + floor 0.98 | done | `survey()` spec:40 reads BOTH the preview and the export PNG of every sample (ink and size). `MATCH_MIN_SSIM = 0.98` is a local constant at spec:16; `DEFAULT_MIN_SSIM` untouched. Applied in `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095`, `..._text_over_cut_boundary_frames_...`, `..._text_only_inside_range_vs_no_text_export` (both projects), `..._vertical1080_...`, `..._burnin_on_cue_frames_...`, the default-style case. Burn-off keeps its "must differ" 0.99 rule; it now asserts the PREVIEW shows the cue and the export does not (`check(..., side === 'preview')`). |
| 2 | M2/M6 vertical | done | `test_golden_vertical1080_text_ssim_ge_095`: ink on both sides + size read from the PNG header (`pngSize`, cases:111) against the literals 1080x1920 (spec:122), not from `EXPORT_PRESETS`. Preview capture size is checked too: the harness writes the capture to a PNG, so its header is read. Shown: with the literal swapped to 1920x1080 the test fails ("frame 61 preview: 1080x1920, want 1920x1080", shift-demo-b file). All other cases also assert 1920x1080 on both pictures. |
| 3 | M3 default subtitle style | done | `test_golden_burnin_default_subtitle_style_box_ssim_ge_098` (spec:177) with `DEFAULT_SUBTITLE_STYLE` imported from `src/renderer/text-rasterizer/default-styles.ts`; project builder `defaultStyleSubtitleProject` (cases:96); 4 frames inside a 2-8 s cue, burn-in on, SSIM >= 0.98. Presence method: mean luma of rows 0.86-0.94 in the with-cue picture vs the no-cue run (same project, no cue), for preview AND export; band above (0.70-0.82) must not change (`boxProblem`, cases:186). Measured below. |
| 4 | M4 frame-250 control | done | Temporary test measured it (removed). Kept a cheap permanent form: `test_golden_text_only_inside_range_vs_no_text_export` exports the no-text project twice and asserts SSIM >= 0.9999 (spec:99-105). Cost ~6 s. Verdict below. |
| 5 | L1 range edges | done | Same test: outside = 20, 45, 59, 240, 250, 280; inside = 60, 90, 150, 200, 230, 239. Ink present on 60 and 239, absent on 59 and 240, both sides. |
| 6 | L2 literal pins | done | `test_golden_burnin_cue_oracle_rounds_off_grid_edges_like_adr005` (spec:137): `[900, 901, 936, 937]` -> `[false, true, true, false]`. |
| 7 | L3 one 750 assertion | done | Only `test_golden_burnin_plan_cuts_segment_at_frame_750` (spec:128) asserts `cuts[1] === 750`; removed from the two golden tests. |
| 8 | L4 counts and all-black | done | Measured counts below. `inkProblem` (cases:173) fails "present" when dark >= half the band, so an all-black frame is a failure; `INK_PRESENT_MIN` raised 200 -> 2000, `INK_ABSENT_MAX` 20. |
| 9 | Narrow SUBTITLE band | done | `SUBTITLE_INK` (cases:166): ink must lie in rows 0.84-0.96 (was 0.80-0.98) and its mean row within 0.005 of `SUBTITLE_Y = 0.9`, a literal in the test file, not imported from src (cases:165). Text uses the same idea (`TEXT_INK`, centre 0.5). Shown: with `SUBTITLE_Y` temporarily 0.85 the burn-in test fails on every cue frame, e.g. "frame 690 preview: ink rows 0.855-0.944 mean 0.9009, want inside 0.79-0.91 around 0.85" (shift-demo-a file); file restored byte for byte (`cmp`). |

## Min SSIM per case (preview vs export): both full runs
Same numbers in both runs; delta 0 for every case. P09 cases unchanged.

| Case | Run 1 | Run 2 | Delta |
|---|---|---|---|
| baseline-cuts-1080p (P09) | 0.991551 | 0.991551 | 0 |
| baseline-cuts-1080p-boundaries (P09) | 0.991731 | 0.991731 | 0 |
| self-check-720p (P09) | 0.983918 | 0.983918 | 0 |
| text-vi-1080p | 0.992778 | 0.992778 | 0 |
| text-cut-1080p | 0.992878 | 0.992878 | 0 |
| text-range-with | 0.991830 | 0.991830 | 0 |
| text-range-without (new reference, preview vs export) | 0.991627 | 0.991627 | 0 |
| text-vertical1080 | 0.996091 | 0.996091 | 0 |
| burnin-on-1080p (lowest at frame 750) | 0.990397 | 0.990397 | 0 |
| burnin-off-with-cues (meant to differ) | 0.951486 | 0.951486 | 0 |
| burnin-off-no-cues | 0.991351 | 0.991351 | 0 |
| default-subtitle-with | 0.992774 | 0.992774 | 0 |

`default-subtitle-without` is asserted >= 0.98 but its min is not logged (not printed, so no number).

## Frame-250 verdict: encoder state, not an overlay residual
Numbers (ctl = temporary 3-export control; `a`/`b` = no-text project twice; `text` = with text; files m4-*.txt):
- No-text exported twice: SSIM 1.0000 at all 12 frames (238-290), and 0 differing pixels at frame 250 (`identical`). The encoder is deterministic here.
- With text vs no text: 238:0.9666 and 239:0.9667 (text on screen), then 240:0.9948, 241:0.9939, 242:0.9938, 245:0.9938, 250:0.9937, then 255, 260, 270, 280, 290 all 1.0000. Frames 20, 45 and 280 were 1.0000 earlier too.
- Keyframes of an export of this fixture (`h264_videotoolbox -q:v 60`): every 12 frames, 228, 240, 252. The effect covers 240-251, exactly the GOP that starts at the keyframe 240 (the first frame after the text) and is gone from the next GOP.
- The differences are not where the text was: frame 250 has 397 690 differing pixels (19%), max luma difference 4, none above 8, bounding box the whole frame. Density of differing pixels is 0.235 in the text rows and 0.187 outside them (about 1.3x). At frame 245, 208 pixels differ by more than 8, all in one column (x = 1714, the moving marker bar's edge).
- Ink check: 0 dark pixels at 240, 250, 280 on both sides, so no text is drawn after frame 239.

Reading: text frames change the rate-control state of the hardware encoder, which shows as a global, tiny difference in the next GOP, then it resets. A residual of the overlay input would be limited to the text rectangle and would not stop at a GOP edge. What is not proven: the cause of the 1.3x higher density inside the text rows (likely the encoder carrying the previous text's detail), and I cannot read the filter output before the encoder without a product change. Hence "medium-high". Consequence for the test: the 0.99 limit is not loosened; the outside-range frames 240-250 are the weakest (0.9937-0.9948), others are 1.0000.

## Measured ink counts (dark pixels, luma < 32; "preview/export")
- Text, 1080p (rows 0.4-0.6): 8 612-8 770 where shown; 0 where not (frames 20, 45, 59, 89, 180, 240, 250, 280, and every frame of the no-text project).
- Text, vertical 1080x1920 (rows 0.4-0.6): 36 871-36 963 (5.3 px outline); ink rows 0.4-0.6, mean row about 0.50.
- Subtitle, burn-in on (rows 0.2-1.0): 7 812-9 853 where a cue shows; 0 on 689, 810, 900, 937. Ink rows 0.855-0.944, mean row 0.900-0.902.
- Burn-off: preview 7 821-9 817, export 0 on all 4 frames; no-cue run 0/0.
- Default style (box 0x99, no outline): ink check does not apply; mean-luma drop of the box band 37.55 / 38.18 (frame 61, preview / export), 37.44 / 38.03 (120), 37.39 / 38.02 (179), 36.79 / 37.37 (238); drift of the band above 0.00-0.02. Thresholds: drop >= 20, drift <= 1.
- Chosen thresholds: present >= 2 000 (about 4x below the lowest 7 812), absent <= 20, all-dark = half the band or more, mean row within 0.005 (measured within 0.002).

## Rulings
1. The default-style case uses a luma delta against a no-cue run, not the dark-pixel check, because the 0x99 box over the gradient has no pixel below luma 32 reliably · measured drop 36.8-38.2 against drift 0.02 · cost if wrong: a fixture with a much brighter bottom would shrink the drop; the threshold is one constant.
2. The edge frames 59/60/239/240 went into the "inside range vs no-text" case, not the 20-frame case, because that case is defined as 20 frames inside the range · cost if wrong: none, both are checked.
3. The permanent control is "no-text exported twice, SSIM >= 0.9999", not the 12-frame GOP series · because it is cheap and stable; the series stays in this report · cost if wrong: a GOP effect on the outside frames would be seen only through the 0.99 limit.
4. The position expectations (0.9, 0.5) are literals in the test file · because importing `SUBTITLE_POSITION` would move the expectation with a shared shift · cost if wrong: an intended change of the position needs a test edit.

## Đã thay đổi
- `tests/golden/text-subtitle-cases.ts` (191 lines): `pngSize`, `inkOf` (count, rows, mean row), `lumaMean`, `inkProblem`, `boxProblem`, `TEXT_INK`, `SUBTITLE_INK`, thresholds, `defaultStyleSubtitleProject`. `darkInkPixels`, `TEXT_BAND`, `SUBTITLE_BAND` were replaced.
- `tests/golden/text-subtitles.spec.ts` (191 lines): 9 tests (was 7): + `test_golden_burnin_cue_oracle_rounds_off_grid_edges_like_adr005`, + `test_golden_burnin_default_subtitle_style_box_ssim_ge_098`; both-sides checks, floor 0.98, vertical size, edge frames, noise-floor control.
- `golden-artifacts/` holds extra case directories from the runs (ctl-*, default-subtitle-*, text-range-without-again); the harness wrote them, I removed nothing (no `rm`).

## Đã kiểm chứng
- All commands and rc in the table above. Full golden: 12 passed twice, identical min SSIM. The two negative controls fail as they must and the files were restored (`cmp` ok).
- First run of the new spec (10 passed) passed with the provisional luma threshold (5), which I then raised to 20 using the measured 37-38.
- Type-safety scan: 1 hit, the same false positive as before (`: {}` as an empty object literal in a spread, cases:42).

## Chưa kiểm chứng
- Cause of the 1.3x higher density of differing pixels in the text rows at 240-250 (encoder detail vs something in the filter graph). The filter output before the encoder was not read.
- The mutants M2 (outline scaling, shared) and M1-type shared edge shifts of text are covered only as far as the ink checks see them; a shared outline-width change still passes golden (unit tests own that).
- Not re-run in this round: unit, integration, e2e, perf (only the golden, typecheck, lint, gate were asked for).
- `default-subtitle-without` min SSIM value (asserted, not printed).
- One machine, H.264 VideoToolbox.

## Còn lại
- PM: re-run `tester` mutants M2/M6 against the new spec (M6 should now fail; M2 stays a unit-test matter).
- Decide on the 2 questions below.

## Unresolved questions
1. Is "encoder state" enough as the frame-250 conclusion, or should a product-side probe read the filter output before encoding?
   - Khuyến nghị: accept it. The control is bit-exact for no-text, the effect stops at a keyframe, the amplitude is 4 luma and spread over the frame. A product probe is a new ticket, not 10c.
   - Hệ quả nếu chọn sai: a hidden 10a blending residual would stay labelled "noise" and could grow with longer text.
   - Độ tin cậy: medium-high.
2. Should `MIN_SIMILAR = 0.99` for outside-range frames stay, given frames 240-250 sit at 0.9937-0.9948?
   - Khuyến nghị: keep 0.99; the GOP explanation says it is stable on the same encoder, and 255+ is exactly 1.0000. If another machine flakes, take the outside frames away from the GOP after the text (use 255+) by a new decision, not a looser number.
   - Hệ quả nếu chọn sai: a flaky gate, or a looser limit that hides a leaked text pixel.
   - Độ tin cậy: medium (one machine, one encoder).
3. Should the position literals (subtitle 0.9, text 0.5) be a documented contract in ADR-005?
   - Khuyến nghị: yes, one line, so a future change of the position is an explicit decision that updates this test.
   - Hệ quả nếu chọn sai: someone "fixes" the test to the new position and the shared-shift guard is lost.
   - Độ tin cậy: high.

---

# Fix round 2 (2026-12-01): R1, R2, R3, R4

## Summary
- Status: completed. No STOP condition: in the vertical frame the ink does not touch the left or right edge and no glyph is clipped (numbers below, picture looked at).
- Files (this round; line counts from `wc -l`): `tests/golden/text-subtitles.spec.ts` 193, `tests/golden/text-subtitle-cases.ts` 98, NEW `tests/golden/text-subtitle-pixels.ts` 150. All under 200. Harness, frames file, golden-codes and the P09 specs are untouched (mtimes Nov 27); src/ untouched.
- Outputs under /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-fix2/:

| Command (in order) | Output file | rc |
|---|---|---|
| `npm run typecheck` | final-1-typecheck.txt | 0 |
| `npm run lint` | final-1-lint.txt | 0 |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts` (9 passed) | final-3-new-spec.txt | 0 |
| full golden run 1 (12 passed) | final-4-golden-full-run1.txt | 0 |
| full golden run 2 (12 passed) | final-4-golden-full-run2.txt | 0 |
| `npm run gate:release` (last) | final-5-gate-release.txt | 0 |
| Earlier in the round, before one small edit (a dead `tolY` option removed, vertical tolerance back to the default): typecheck, lint, spec | step1-typecheck.txt, step2-lint.txt, step3-new-spec.txt | 0, 0, 0 |
| Negative control: `GLYPH_BRIGHT_MIN` temporarily 20 000 (expected to fail) | demo-glyph-floor-20000.txt | 1 |
| Measurements (read-only on `golden-artifacts/`): extent-measured.txt, extent-all-measured.txt, box-measured.txt, box-glyph-measured-in-test.txt | n/a | n/a |

The first spec run and the earlier steps passed on the first try. The negative control file was restored (`cmp` ok) before the final runs.

## Items
| # | Item | Status | Where |
|---|---|---|---|
| R2 | Split | done | `text-subtitle-pixels.ts` holds `Band`, `pngSize`, `lumaMean`, `inkOf`, `InkSpec`, `TEXT_INK`, `TEXT_INK_VERTICAL`, `SUBTITLE_INK`, `inkProblem`, `boxProblem` and all thresholds. `text-subtitle-cases.ts` keeps the builders, styles, frame helpers and the cue oracle. The spec imports from both. |
| R1 | Default style proves glyphs and box position | done | `boxProblem` (pixels:133) in `test_golden_burnin_default_subtitle_style_box_ssim_ge_098`, on preview AND export: glyph pixels (luma > 180) in rows 0.86-0.94 x columns 0.22-0.78 of the with-cue picture >= 11 000; box mask (pixels > 20 luma darker than the no-cue picture) >= 68 000 px; box mean row within 0.005 of `SUBTITLE_Y` (0.9); the earlier drop >= 20 and drift <= 1. Shown: floor temporarily 20 000 fails with the real counts (demo file). |
| R3 | Lower bound on ink extent, both axes | done | `InkSpec.minWidth/minHeight`, ink box centred in x (tol 0.01), no touching of the side edges (margin 0.02), checked in `inkProblem` (pixels:106) for every text and subtitle case, both pictures. Vertical case has its own spec `TEXT_INK_VERTICAL` with a wider scan (see below). |
| R4 | Control comment | done | spec:105-106: premise holds on this machine only (Apple M2, `h264_videotoolbox`, keyframe every 12 frames); a red there means the encoder is not deterministic here, not a product bug. |

## Min SSIM per case: both full runs
Identical in both runs (delta 0, limit 0.002). P09 unchanged. SSIM floors are untouched (`DEFAULT_MIN_SSIM` 0.95 in the harness, `MATCH_MIN_SSIM` 0.98 in the spec).

| Case | Run 1 | Run 2 | Delta |
|---|---|---|---|
| baseline-cuts-1080p (P09) | 0.991551 | 0.991551 | 0 |
| baseline-cuts-1080p-boundaries (P09) | 0.991731 | 0.991731 | 0 |
| self-check-720p (P09) | 0.983918 | 0.983918 | 0 |
| text-vi-1080p | 0.992778 | 0.992778 | 0 |
| text-cut-1080p | 0.992878 | 0.992878 | 0 |
| text-range-with | 0.991830 | 0.991830 | 0 |
| text-range-without | 0.991627 | 0.991627 | 0 |
| text-vertical1080 | 0.996091 | 0.996091 | 0 |
| burnin-on-1080p | 0.990397 | 0.990397 | 0 |
| burnin-off-with-cues (meant to differ) | 0.951486 | 0.951486 | 0 |
| burnin-off-no-cues | 0.991351 | 0.991351 | 0 |
| default-subtitle-with | 0.992774 | 0.992774 | 0 |

## Measured values and floors
Ink = dark pixels (luma < 32). Boxes in fractions of the picture. Both pictures (preview and export) of a sample measure the same within 1 px.

| Case | Measured ink box (x range, width, y range, height) | Mean row / box middle x | Floors chosen | Half-size text would be |
|---|---|---|---|---|
| Text 1080p (text-vi, text-cut, text-range; 40 pictures) | x 0.2323-0.7672, width 0.5349; y 0.4481-0.5491, height 0.1009 | 0.5009-0.5012 / 0.4997 | width >= 0.43, height >= 0.08, rows inside 0.43-0.57, mean row 0.5 +/- 0.005, middle x 0.5 +/- 0.01 | 0.267 x 0.050: fails |
| Text vertical 1080x1920 (20 pictures) | x 0.0565-0.9389 (columns 61-1014), width 0.8824; y 0.3984-0.6000 (rows 765-1152), height 0.2016 | 0.4986-0.4987 / 0.4977 | width >= 0.70, height >= 0.16, rows inside 0.39-0.61, scan rows 0.38-0.65, mean row 0.5 +/- 0.005 | one line, height about 0.05: fails |
| Subtitle burn-in, 3 cues (12 pictures) | width 0.371 / 0.410 / 0.437, x 0.2812-0.7182; y 0.8546-0.9444, height 0.0852-0.0898 | 0.9001-0.9015 / 0.4997-0.5008 | width >= 0.29, height >= 0.068, rows inside 0.84-0.96, mean row 0.9 +/- 0.005 | about 0.19 x 0.043: fails |
| Default subtitle style, with cue, 4 frames x 2 sides | box x 0.2125-0.787 (width 0.5745), rows 0.8556-0.9435 (height 0.088) | box mean row 0.8993 | box mask >= 68 000 px (measured 90 406-90 517); mean row 0.9 +/- 0.005; glyph pixels >= 11 000 (measured 14 652-14 718; 0 in the no-cue picture inside the box); drop >= 20 (36.8-38.2); drift <= 1 (0.00-0.02) | a quarter of the box pixels: fails; glyphs missing: 0 px: fails |

Floors are about 0.75-0.8 of the measured value. Half size halves both sides of the ink box, so it falls far under every floor. This is arithmetic, not a run: no product change was made to produce a half-size text.

## Vertical extent: the numbers asked for
- Left-most ink column 61 of 0..1079 (0.0565) and right-most 1014 (0.9389), so margins 61 px left and 65 px right (about 6%). The ink never touches column 0 or 1079. The text wraps to 2 lines: width 0.8824 is under the 0.9 layout limit.
- Top row 765 and bottom row 1152 of 0..1919 (0.3984 and 0.6000), on a video area of rows 717-1263; the outline is 5.3 px. Same box in all 20 pictures.
- I read the picture (copy: scratchpad `vert-export-100.png`): glyphs are complete, "Ặ Ơ Ư đường / phố Hà Nội", no clipping. So the STOP condition did not apply.
- Round 1 text said the vertical ink was "0.4-0.6". That was wrong: the old scan band was exactly 0.4-0.6 and cut the top (true top 0.3984). The new scan is 0.38-0.65, still inside the video area (bars above and below are black and would count as dark).

## Rulings
1. The vertical case uses its own `TEXT_INK_VERTICAL` · because its text wraps to 2 lines and is taller than the 1080p text; the 0.4-0.6 band clipped it · cost if wrong: none; all floors come from measured values.
2. The default-style glyph check counts bright pixels in the with-cue picture only; the no-cue picture is not required to have 0 · because the moving marker bar (bright) crosses the same rectangle in the no-cue picture (2 304 px at frames 61-179), but a 60% black box darkens it in the with-cue picture · cost if wrong: none.
3. Half-size is covered by floors derived from measurement, not by a mutant run · because the owned files cannot change the product; the PM may ask the tester for a size mutant · cost if wrong: the floors could be lower than needed; 0.75-0.8 of the measured box is in the safe range.

## Đã thay đổi
- NEW `tests/golden/text-subtitle-pixels.ts` (150 lines): picture helpers and thresholds.
- `tests/golden/text-subtitle-cases.ts` (98 lines, was 191): helpers moved out.
- `tests/golden/text-subtitles.spec.ts` (193 lines, was 191): imports, `TEXT_INK_VERTICAL` for the vertical case, R4 comment.

## Đã kiểm chứng
- All commands in the table, rc 0 except the negative control (rc 1 as intended). Full golden twice: 12 passed each, min SSIM identical, P09 unchanged.
- The glyph-floor check reads the real pictures (fails with the counts printed at 20 000).

## Chưa kiểm chứng
- No size mutant on the product (half-size text) was run; only the arithmetic above.
- The vertical case and the default-style case were measured on one machine (M2, VideoToolbox).
- Unit, integration, e2e and perf were not re-run (not asked).
- Type-safety scan was not re-run on the new file.

## Còn lại
- PM: optional tester mutants (half-size text; cue swap at 749/750, R6 of the review; frame-250 control stays as is).
- Nothing else for 10c.

## Unresolved questions
1. The vertical text sits 61-65 px from the side edges (about 6%) and wraps to 2 lines. Is this the look the owner wants, or should a 9:16 frame have a wider margin?
   - Khuyến nghị: accept it; it follows the product's 90% line-break rule and no glyph is clipped. The test pins the measured box, so a change would show up.
   - Hệ quả nếu chọn sai: a product change of the wrap width needs `TEXT_INK_VERTICAL` updated; nothing breaks silently.
   - Độ tin cậy: high (picture read, 20 pictures identical).
2. Are the floors at 0.75-0.8 of the measured values right, or should they be tighter?
   - Khuyến nghị: keep them; measured values are identical across frames and runs, so tighter floors add flake risk on other fonts or machines with no more power against half-size text.
   - Hệ quả nếu chọn sai: too tight, a font rendering change of a few percent turns the gate red; too loose, a text 20% too small passes.
   - Độ tin cậy: medium (one machine, one font set).

---

# Fix round 3 (2026-12-01): pin WHICH cue is shown per frame (R6)

## Summary
- Status: completed. The R6a mutant (shared cue swap at 749/750) is now KILLED in a scratch copy; it survived before.
- Files (`wc -l`): `tests/golden/text-subtitles.spec.ts` 197, `tests/golden/text-subtitle-cases.ts` 110, `tests/golden/text-subtitle-pixels.ts` 153. All under 200. src/, the harness and every other file untouched (mtimes of the other `tests/golden` files still Nov 27; no mutant applied in WS).
- Outputs under /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-fix3/:

| Command (in order) | Output file | rc |
|---|---|---|
| `npm run typecheck` | final-1-typecheck.txt | 0 |
| `npm run lint` | final-1-lint.txt | 0 |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts` (9 passed) | final-3-new-spec.txt | 0 |
| full golden run 1 (12 passed) | final-4-golden-full-run1.txt | 0 |
| full golden run 2 (12 passed) | final-4-golden-full-run2.txt | 0 |
| `npm run gate:release` (last) | final-5-gate-release.txt | 0 |
| R6a self-check in the scratch copy `p10c-fix3/repo` (same spec, exact mutant, through the lock) | selfcheck-r6a-mutant.txt | 1 (expected) |
| Measurement of cue widths (read-only on `golden-artifacts/`) | cue-widths-measured.txt | n/a |

## Cue table (ADR-005 D3)
Rule, read in `overlay-spans.ts` (header, `cueSpans`) and used by the product: a cue shows at frame k when `usToFrame(start) <= k < usToFrame(end)`; of overlapping cues the one that starts latest shows. The three cues here do not overlap (cue 1 [690, 750) and cue 2 [750, 810) only touch at 750; cue 3 is [901, 937)), so the overlap rule is not exercised.

| Frame | Cue that must show (`CUE_AT_FRAME`) | Expected ink-box width |
|---|---|---|
| 689 | none | n/a (ink absent) |
| 690 | cue 1 "Phụ đề trước mối cắt" | 0.4097 |
| 749 | cue 1 | 0.4097 |
| 750 | cue 2 "Phụ đề sau mối cắt" | 0.3708 |
| 809 | cue 2 | 0.3708 |
| 810 | none | n/a |
| 900 | none | n/a |
| 901 | cue 3 "Phụ đề lệch lưới khung" | 0.4370 |
| 936 | cue 3 | 0.4370 |
| 937 | none | n/a |

The table is a literal (cases:`CUE_AT_FRAME`), not derived from `usToFrame`. `test_golden_burnin_cue_oracle_rounds_off_grid_edges_like_adr005` also asserts that the table and `cueActiveAt` agree on every sampled frame, so a width is never skipped silently.

## Measured widths and tolerance
- Ink-box width as a fraction of the frame width, over 16 pictures (the burn-in case and the burn-off previews, both sides): cue 1 0.4094-0.4099 (export 0.4099, preview 0.4094), cue 2 0.3708 (5 pictures, no spread), cue 3 0.4370 (6 pictures, no spread). Stable across frames, sides and runs; no STOP condition.
- Gaps between cues: cue 1 vs cue 3 0.0273, cue 2 vs cue 1 0.0389, cue 2 vs cue 3 0.0662.
- Tolerance `CUE_WIDTH_TOL = 0.008` (15 px of 1920): 16x the largest spread (0.0005) and under a third of the closest gap (0.0273). Each cue's expected value is the middle of its measured range (cue 1 0.4097).
- Adjacent frames 749/750 differ by 0.039 in width, well over the tolerance, so no second signal was needed. Height differs by only 0.004 between cues, so it is not used.
- Check lives in `inkProblem(..., wantWidth)` (pixels:`inkProblem`), wired through `Expect.cueWidth` in the spec (`survey`), and runs on BOTH the preview and export picture of every sample.

## R6a self-check
- Scratch: `p10c-fix3/repo` (copy of src, tests, scripts, vendor, configs, `node_modules` symlink). Mutant exactly as given: `cueSpans` f0 `Math.max(startF, usToFrame(c.startUs, fps) - (c.startUs === 25_000_000 ? 1 : 0))`.
- Result: rc 1, 8 passed, 1 failed: `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095`, failing assertion:
  - `frame 749 preview: ink box width 0.3708, want 0.4097 +/- 0.008: the wrong cue is on screen`
  - `frame 749 export: ink box width 0.3708, want 0.4097 +/- 0.008: the wrong cue is on screen`
  - Only frame 749 fails, on both sides; the other 9 frames pass, as expected.
- Restored: `cmp` of the scratch file against the saved original and against the WS file, equal. WS was never mutated.

## Min SSIM per case: both full runs
Identical in both runs (delta 0, limit 0.002); the 3 P09 cases are unchanged. `DEFAULT_MIN_SSIM` and `MATCH_MIN_SSIM` untouched.

| Case | Run 1 | Run 2 | Delta |
|---|---|---|---|
| baseline-cuts-1080p (P09) | 0.991551 | 0.991551 | 0 |
| baseline-cuts-1080p-boundaries (P09) | 0.991731 | 0.991731 | 0 |
| self-check-720p (P09) | 0.983918 | 0.983918 | 0 |
| text-vi-1080p | 0.992778 | 0.992778 | 0 |
| text-cut-1080p | 0.992878 | 0.992878 | 0 |
| text-range-with | 0.991830 | 0.991830 | 0 |
| text-range-without | 0.991627 | 0.991627 | 0 |
| text-vertical1080 | 0.996091 | 0.996091 | 0 |
| burnin-on-1080p | 0.990397 | 0.990397 | 0 |
| burnin-off-with-cues (meant to differ) | 0.951486 | 0.951486 | 0 |
| burnin-off-no-cues | 0.991351 | 0.991351 | 0 |
| default-subtitle-with | 0.992774 | 0.992774 | 0 |

## Rulings
1. Width of the ink box is the only cue signal · measured gaps 0.027-0.066 against a spread of 0.0005 · cost if wrong: two future cues with equal text width would not be told apart (the three here differ).
2. The table covers only the 10 sampled frames of the burn-in-on case; the burn-off case (frames 700, 760, 901, 930) still checks only that the preview shows some cue · cost if wrong: a wrong cue in the burn-off preview is not seen (its export is checked to have none).

## Đã thay đổi
- `text-subtitle-cases.ts`: `CUE_AT_FRAME`, `CUE_INK_WIDTH`, `cueWidthAt`.
- `text-subtitle-pixels.ts`: `CUE_WIDTH_TOL`; `inkProblem` takes an optional expected width.
- `text-subtitles.spec.ts`: `Expect.cueWidth`, the burn-in-on case passes it, the oracle test checks the table against `cueActiveAt`.

## Đã kiểm chứng
- All commands above rc 0; the self-check run fails exactly as required (rc 1). Full golden twice with identical min SSIM, P09 unchanged.

## Chưa kiểm chứng
- A real rule bug (e.g. the cue stack picking the earliest start) was not run as a mutant; only the hand-targeted R6a. The tester's open question 3 stays open. In this project the cues do not overlap, so the "latest start wins" rule is not tested by any golden.
- F3b (Regular face silently replaced by Bold) is not closed in this round (not asked).
- unit, integration, e2e and perf not re-run (not asked). One machine.

## Còn lại
- PM: optionally ask the tester for a rule-level mutant (stack takes the earliest start) and for F3b.

## Unresolved questions
1. Should a golden project with two overlapping cues exist, so the "latest start wins" rule is pinned by a picture?
   - Khuyến nghị: not in 10c; the unit tests of `overlay-spans` own overlap. Add one overlap case at P14 or when subtitles gain overlapping cues.
   - Hệ quả nếu chọn sai: a shared overlap-rule bug would pass every golden; the unit tests are the only guard.
   - Độ tin cậy: medium (I did not check how many overlap cases the 33 unit tests hold).
2. Is a width tolerance of 0.008 right if the cue texts change?
   - Khuyến nghị: keep it; the widths and the table are literals tied to `BURN_IN_CUES`, so a text change needs a re-measure by the same method.
   - Hệ quả nếu chọn sai: a text edit without re-measure turns the gate red (loud, not silent).
   - Độ tin cậy: high.
