## Verdict
- Critical issues: 0 (High 0, Medium 4, Low 4)
- Risk: medium
- Secret scan: clean (pack scanner 0 findings on both files; `rg` for paths/secrets: no match)
- Typecheck: pass (`npm run typecheck`, rc 0, output in scratchpad p10c-review/typecheck.txt)
- Lint: pass (`npm run lint`, rc 0, p10c-review/lint.txt)
- Build: not run (Electron/`out/` lock held by tester; test files only)
- Tests: not run (Electron golden needs the `out/` lock; the dev report's "7 new pass, golden 10 pass x2" is not evidence from this session)
- Handoffs: none
- Plan tasks: 5/5 claimed by the dev report; steps 4-5 (two golden runs, regression gate) not re-run by me; missing: none

## Scope
- Files reviewed: `tests/golden/text-subtitles.spec.ts` (141 lines), `tests/golden/text-subtitle-cases.ts` (110 lines). Read-only context: `golden-harness.ts`, `golden-frames.ts`, `src/shared/text-overlay/overlay-spans.ts`, `src/shared/export-compiler/segment-plan.ts`, `src/renderer/text-rasterizer/default-styles.ts`, ADR-005 in `docs/ARCHITECTURE_DECISIONS.md:97`, phase 10c file, dev report.
- Base..Head: not a git repo; the two new files are the scope.
- Type-safety scan: 1 hit (`text-subtitle-cases.ts:40`, `...(settings ? { settings } : {})`). False positive: an empty object literal in a spread, not a type.

## Critical
None.

## High
None.

## Medium

**M1. SSIM >= 0.95 cannot see text that is missing on one side; the preview picture is never checked for text (T1, T2).**
- `text-subtitles.spec.ts:27-33` `inkMismatches` reads only `exportPng(r, tUs)`. Nothing looks at the preview PNG.
- The dev's own numbers show why that matters. SSIM of a frame with the text vs the same frame without it is 0.966-0.967 (text, range case) and 0.9515-0.9569 (subtitle, burn-off case). Both are >= 0.95. So "preview has no text, export has text" scores about 0.966 and passes `expect(r.min).toBeGreaterThanOrEqual(DEFAULT_MIN_SSIM)` (lines 52, 65, 85, 97, 120). The export-side dark-pixel check only catches the opposite direction.
- `spec:139` `expect(s.ssim ...).toBeLessThan(MIN_SIMILAR)` ("preview with the cue differs from burn-off export") is also satisfied by a blank preview, so it does not prove the preview shows the cue.
- The same SSIM blind spot hides a wrong cue at the 749/750 switch. The two texts differ by one word ("trước" / "sau"), so a swapped cue likely scores above 0.95. Measured correct values are 0.990-0.996, so there is room.
- Fix, either or both:
  - (a) run `darkInkPixels` on `r.artifactsDir/frame-NNNNN-preview.png` too (the harness already keeps both pictures with `keepArtifacts: true`; add a preview path helper beside `exportPng`, which uses `goldenArtifactPaths(...).preview`);
  - (b) add a second, stricter floor for these cases, for example `min >= 0.98`. It is a raise, not a lowering of the AC threshold. Correct pairs measured >= 0.9904; a missing text scores <= 0.9669.

**M2. `test_golden_vertical1080_text_ssim_ge_095` has no oracle besides SSIM (T2).**
- `text-subtitles.spec.ts:88-98`: asserts frame list, duration and min SSIM only. Text missing on both sides scores about 1.0 and passes. The measured min is 0.996, far above what a missing text scores, so the threshold is vacuous for presence.
- The comment claims "outline is 5.3 px here (owner Q5)" but nothing asserts it.
- Fix: add `expect(inkMismatches(r, TEXT_BAND, () => true)).toEqual([])` as in the other text cases. TEXT_BAND (y 0.4-0.6) is fractions, so it works at 1920 high.

**M3. The product default subtitle style is not exercised by any golden, and Ruling 3's "cost if wrong: none" is not right.**
- `text-subtitle-cases.ts:16` `GOLDEN_SUBTITLE_STYLE`: sizeRel 0.07, bold true, outlinePx 3, background `#000000B2`.
- `src/renderer/text-rasterizer/default-styles.ts:7` `DEFAULT_SUBTITLE_STYLE`: sizeRel 0.05, `bold: false`, `outlinePx: 0`, background `#00000099`. A track without a style, or one created by the timeline, uses this default (`default-styles.ts:2-3`, `timeline-commands.ts:148`).
- So what users get by default is: the Regular weight (every golden case uses Bold), no outline, a smaller size and a more transparent box. The Regular font face and the `outlinePx 0` branch (`rasterize-text.ts:53`) have no preview-vs-export golden.
- `GOLDEN_TEXT_STYLE` (line 15) does equal `DEFAULT_TEXT_STYLE` (`default-styles.ts:6`), so the default text style is covered.
- Caveat for the fix: the oracle (luma < 32) may not work with a 0x99 box (60% black) over the gradient. A default-style case needs its own presence check, for example a luma delta between the band and a reference band, or SSIM of cue vs no-cue exports like the range case.
- Fix: add one case, `burnin` with `subtitleStyle` left at the default, at a few of the BURN_IN_FRAMES. Or have the owner accept the gap in writing.

**M4. Outside-range margin is 0.0037 and its cause is asserted, not shown.**
- `text-subtitles.spec.ts:82`, limit `MIN_SIMILAR = 0.99`; frame 250 measures 0.9937 (dev report). Frames 20, 45, 280 measure exactly 1.0000, so two encodes of identical input are bit-identical there. Frame 250 differs although it is 10 frames after the text ends.
- "Encoder noise" is plausible (rate control after a different GOP/segment input set), but the alternative is a faint residual of the transparent overlay input. Nothing here separates the two. The gap is 0.0037 on one side against 0.023 on the other.
- Fix: a control run (same no-text project twice, compare frame 250), or sample 241/242/250 with-vs-without once and record them. If the residual is real, it is a 10a bug (`yuva420p` blending), not noise.

## Low

- **L1. Text edges of the 2-8 s range are not sampled.** `framesInRange` (`text-subtitle-cases.ts:25-29`) skips the first and last frame by the harness convention, and case 3 has no frame 59/60/239/240. The edge rule is covered only for 3-6 s by `[89, 90, 179, 180]` (`spec:57`, ink oracle at `spec:64`). Acceptable; say so in the phase notes.
- **L2. The cue oracle shares `usToFrame` with the product** (`text-subtitle-cases.ts:74-77`, `usToFrame` from `src/shared/time`). The rounding mode of an off-grid edge is therefore pinned by no independent literal in this file. If `usToFrame` changed to floor or ceil, both the oracle and the product would move together. The cue 30.017-31.234 s discriminates round vs floor at the start (900.51) and round vs ceil at the end (937.02), but only if someone pins it. Cheap fix: `expect([900, 901, 936, 937].map(f => cueActiveAt(frameToUs(f, 30)))).toEqual([false, true, true, false])`. `tests/unit/shared/time.test.ts` only has roundtrip tests (`:16`, `:27`); I did not search the overlay-spans unit tests for an off-grid case.
- **L3. The `planSegments(...)[1].startF === 750` assertion is a precondition, not proof of the link to the cue edges.** By reading `segment-plan.ts` (not run), the default target is 25 s = frame 750 and a cut on a zone edge is legal, so the cut is probably 750 even without cues. It is still worth keeping (it checks that the plan does not move the cut off 750). It is asserted in three places (`spec:106`, `:112`, `:126`); once in the dedicated test would do.
- **L4. Ink thresholds `INK_PRESENT_MIN = 200` / `INK_ABSENT_MAX = 20` (`text-subtitle-cases.ts:109-110`) have no recorded measured values.** The dev report says "checked on the real exports" but gives no counts. An all-black export frame also satisfies "ink present" (every pixel is luma < 32); SSIM catches that case in the preview-vs-export tests, but not in the burn-off preview assertion at `spec:139`. Record the measured counts in the file comment.

## Tech debt
- `text-subtitle-cases.ts` mixes builders, styles, the oracle and a ffmpeg pixel reader in one file (110 lines). Fine today; the pixel reader belongs next to `golden-frames.ts` if a third spec uses it. None to log.

## Declined to judge
- Perf of export with text (`-loop 1` PNG cost): out of scope for 10c, the dev notes it for P14 (AC-015 / AC-030). I did not judge the perf table.
- That the regression gate (lint, unit, integration, e2e 148, perf, `gate:release`) and the two full golden runs passed: I ran only typecheck and lint, so the rest is the dev's claim.

## Positive observations
- All requested cases exist with exact names, frames and timings (checklist item 1, below). The extra `test_golden_vertical1080_text_ssim_ge_095` is present.
- Ruling 1 matches ADR-005 D3 and the product code. ADR-005 (`ARCHITECTURE_DECISIONS.md:97`): "Item hiện ở khung k khi `usToFrame(start) ≤ k < usToFrame(end)`". `overlay-spans.ts:3-4` and `:34`/`:55` implement `f0 = usToFrame(start)`, `f1 = usToFrame(end)`, half-open. `time.ts:15` `round = Math.round(n) + 0`, so 31.234 s -> 937.02 -> 937: the cue does not show on frame 937. The oracle at `text-subtitle-cases.ts:74-77` is the same rule. The dev's first RED run (`frame 937: 0 dark px, text expected`) was an oracle bug, correctly fixed, not a product bug.
- The off-grid cue is a good design: its start and end each discriminate a different rounding mode.
- BURN_IN_FRAMES sample both sides of every cue edge and of the 750 cut: 689/690, 749/750, 809/810, 900/901, 936/937.
- Defaults `?? 0` for "outside" and `?? 1` for "inside" (`spec:82-83`) fail in the safe direction.
- Harness untouched (mtimes Nov 27), no hard-coded absolute paths (`__dirname`-relative ffmpeg), `golden-artifacts/` is in `.gitignore:11`, no secrets, no TODO/FIXME.

## Checklist walk
1. Correctness: Ruling 1 verified. No off-by-one in `framesInRange` (`first = startF + 1`, `last = endF - 2`, count >= 2 so no divide by zero). Clean.
2. Atomicity: n/a (test files). Clean.
3. Error handling: `execFileSync` throws with ffmpeg stderr; `exportPng` throws if `artifactsDir` is null. Clean.
4. Data and side effects: artifacts go to the ignored `golden-artifacts/` (harness-owned). Clean.
5. Type safety and lint: lint and typecheck pass; one false-positive scan hit.
6. Tests: M1-M4, L2-L4. Names follow `test_golden_<situation>_<expected>`. Negative control not constructed (no Electron allowed); the dev's RED run exists only for the oracle bug.
7. Integration: consumers of `runGoldenCase` untouched. Clean.
8. Observability: GOLDEN_JSON line with per-frame SSIM and artifacts dir on every case. Clean.
9. Code quality: both files under 200 lines (141, 110); the one-case-per-test layout is readable.
10. Task completeness: phase steps 1-3 delivered (7 tests); 4-5 claimed only.
11. Security: scanner clean; `execFileSync` with an argument array and a path from the harness (no shell).
12. Performance: `execFileSync` is blocking and runs per sample (at most 20); acceptable in a golden.
- review-lessons: T1 (M1: every sample shape is "text on both sides" or "text off on both"), T2 (M1, M2), T4 (no loop over a possibly-empty collection: frame lists are literals, `expect(times.length > 0)` is in the harness), T3 (`playwright.config.ts:12` golden project `testDir: 'tests/golden'` includes the files; whether the CI job runs the golden project was not checked). No match on S/G/C/V items. V3: no git here; both files must be added before any clean-clone build.

### Item 1: cases vs phase file
- `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095`: text 2-8 s, 1080p, 20 frames in 61-238 (`spec:42-53`). OK.
- `test_golden_text_over_cut_boundary_frames_ssim_ge_095`: clips 0-4 s + 6-10 s at 4 s, text 3-6 s, frames 89/90/119/120/179/180 (`spec:55-66`, `cases:49-62`). OK.
- `test_golden_text_only_inside_range_vs_no_text_export`: outside >= 0.99, inside < 0.99, `keepArtifacts` via `preset()` (`spec:68-86`). OK.
- `test_golden_burnin_plan_cuts_segment_at_frame_750` plus `expect(planCutFrames()[1]).toBe(750)` in both burn-in tests. OK.
- `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095`: 5 x A = 50 s, cues 23-25, 25-27, 30.017-31.234, `burnSubtitles: true`, the 10 frames. OK.
- `test_golden_burnin_off_export_has_no_subtitles`: export burn-off vs export without cues >= 0.99; preview vs burn-off export < 0.99. OK (see M1 for the weak half).
- `test_golden_vertical1080_text_ssim_ge_095`: 9:16 1080x1920 project, `vertical1080` preset. Present (see M2).

## Recommended actions
1. M1: check text/cue ink on the preview PNG as well, and/or add a stricter floor (>= 0.98) next to the 0.95 one.
2. M2: add the ink check to the vertical case.
3. M3: add a default-subtitle-style burn-in case, or get a written owner acceptance of the gap.
4. M4: one control run that explains frame 250 (0.9937) before a flaky gate is blamed on noise.
5. L2: pin literal cue-on/off expectations for frames 900/901/936/937.

## Questions for the user
1. Should the default subtitle style (Regular, outlinePx 0, box `#00000099`) get its own golden case in 10c?
   - Khuyến nghị: yes, one case with 3-4 frames; it is the style a user gets without touching anything.
   - Hệ quả nếu chọn sai: a regression in the Regular face or in the no-outline branch ships with all goldens green.
   - Độ tin cậy: cao (`default-styles.ts:7` vs `text-subtitle-cases.ts:16`, cited above).
2. Should the preview-side check go in as part of 10c (M1), given the AC wording "preview vs export"?
   - Khuyến nghị: yes, the cheapest form is a second floor of 0.98 on the same cases plus the preview ink check; both are new asserts in the OWNED files, no product change.
   - Hệ quả nếu chọn sai: a preview that loses its text or shows the wrong cue still passes AC-017/AC-021; that is the exact WYSIWYG failure the gate exists for.
   - Độ tin cậy: cao (the dev report's own SSIM numbers: missing text 0.9515-0.9669, limit 0.95).
3. Is frame 250's 0.9937 noise or a residual of the overlay input?
   - Khuyến nghị: run the no-text project twice and compare frame 250, once, before the gate is called stable.
   - Hệ quả nếu chọn sai: if it is a residual, it is a 10a blending bug hidden under a "noise" label; if it is noise, a looser outside limit may be needed on other machines.
   - Độ tin cậy: thấp (one machine, 3 runs, no control; I did not run Electron).
4. Ruling 1 (cue ending at 31.234 s does not show on frame 937): keep?
   - Khuyến nghị: keep; it matches ADR-005 D3 and `overlay-spans.ts` exactly.
   - Hệ quả nếu chọn sai: if the owner wants exact-microsecond edges, 10a/10b change by one frame at the end of off-grid cues (about 0.7 ms of cue at frame 937, 33 ms of frame time); this test follows the rule.
   - Độ tin cậy: cao.

---

# Re-review after fix round 1 (2026-12-01)

## Verdict
- Critical issues: 0 (High 0, Medium 1, Low 5)
- Risk: medium
- Secret scan: clean (changed files contain no paths, tokens or credentials; first-round scanner result is unchanged in kind, not re-run on the new text)
- Typecheck: pass (`npm run typecheck`, rc 0, scratchpad p10c-review-r2/typecheck.txt)
- Lint: pass (`npm run lint`, rc 0, p10c-review-r2/lint.txt)
- Build: not run (tester holds the `out/` lock)
- Tests: not run (golden needs Electron). The dev's "9 passed; full golden 12 passed x2, delta 0" and the two shift demos are their claims, not evidence from this session.
- Handoffs: none
- Plan tasks: 5/5 as before; missing: none

## Scope
- Files: `tests/golden/text-subtitles.spec.ts` (191 lines), `tests/golden/text-subtitle-cases.ts` (191 lines). Harness, frames file and P09 specs: mtimes still Nov 27 (`ls -la tests/golden`), so untouched.
- Read: the "Fix round 1" section of the dev report, both files in full, `overlay-geometry.ts:7` (from round 1).

## Status of round-1 findings
| Finding | Status | Evidence |
|---|---|---|
| M1 preview ink + stricter floor | Closed | `survey()` (spec:40-55) runs `pngSize` and `inkOf` on BOTH the preview and the export PNG of every sample. `MATCH_MIN_SSIM = 0.98` (spec:16) is applied in text, cut, range (both projects), vertical, burn-in-on and default-style. `DEFAULT_MIN_SSIM` untouched. Burn-off now asserts the preview shows the cue and the export does not (spec:170). A preview without text now fails the ink check even though SSIM would be 0.966. |
| M2 vertical | Closed | spec:122 ink on both sides, size read from the PNG header against literals 1080x1920. `pngSize` (cases:111-114) is correct: IHDR width at bytes 16-19, height at 20-23 of a 24-byte read; a truncated or non-PNG file throws a RangeError (loud, not a false pass). |
| M3 default subtitle style | Partly closed, see R1 | Case exists with the product's `DEFAULT_SUBTITLE_STYLE` imported (cases:99); presence is a box luma drop, not the glyphs. |
| M4 frame 250 | Closed, with a caveat (below) | Permanent control at spec:99-105; verdict is sound enough. |
| L1 range edges | Closed | 59/60/239/240 are in the range test (spec:92-93); ink present on 60 and 239, absent on 59 and 240, on both sides. |
| L2 literal pin | Closed | `test_golden_burnin_cue_oracle_rounds_off_grid_edges_like_adr005` (spec:137-144): `[900,901,936,937] -> [false,true,true,false]`. |
| L3 one 750 assertion | Closed | only spec:134 asserts `cuts[1] === 750`. |
| L4 counts and all-black | Closed | `inkProblem` (cases:173-179) fails "present" when dark < 2000 or dark >= half the band; counts are in the dev report (7 812-9 853 shown, 0 not shown). |
| Narrow subtitle band | Closed | `SUBTITLE_Y = 0.9` literal (cases:165) equals `SUBTITLE_POSITION.y = 0.9` in `src/shared/text-overlay/overlay-geometry.ts:7` and ADR-005 ("y 0,9"). Ink must lie in 0.84-0.96 with the mean row within 0.005 (5.4 px at 1080); the dev showed a shift to 0.85 fails on every cue frame. The text literal 0.5 equals the default position of `makeTextOverlay` in the test support file (`project-builder.ts:84`), which is a test builder, not product code: no product drift possible there. |

### M4 verdict: close it
- The dev's evidence is strong where it matters. The no-text project exported twice is bit-identical. Frames 255-290 are exactly 1.0000 against the no-text export, so the overlay path with a transparent input is lossless once the text is over. A residual of the overlay input would not stop at a keyframe. The difference stops exactly where the GOP that starts at keyframe 240 ends (240-251), has max 4 luma, and no dark pixels (ink 0 at 240, 250, 280 on both sides).
- Not proven: the 1.3x higher density in the text rows. It is compatible with an encoder carrying the previous text's detail, but I cannot rule out something in the filter graph, since the filter output before the encoder was not read. This does not change the test's meaning: a drawn text at 240+ is caught by the ink check (both sides) independently of the 0.99 rule.
- Residual risk is a flaky gate, not a missed bug: outside frames 240 and 250 sit at 0.9937-0.9948 against 0.99 (margin 0.004). If another machine flakes, move 240/250 out of the SSIM(with, without) rule and keep them in the ink check. That loses little coverage.

## New findings

### Medium
**R1. The default-style case proves a dark box, not that the Regular-weight text is drawn, nor where the box is** (`text-subtitle-cases.ts:181-191`, `spec:177-191`).
- The M3 reason for the case was the Regular face and the no-outline branch. `boxProblem` passes whenever the box band is darker by >= 20 luma and the band above moves <= 1. A box with no glyphs in it (font not loaded and the text silently dropped, an empty string drawn, or a plain dark bar) scores the same drop (about 37). White Regular glyphs on a 60% black box raise the band mean by a few luma only. SSIM preview vs export >= 0.98 cannot tell either, since a text-less box is identical on both sides.
- Position is only loosely pinned. The box is about 0.065 high inside the 0.08 band (0.86-0.94); a shift of about 0.03 still leaves a drop near 20. Compare the 0.005 tolerance used for the other subtitle case.
- Fix: also count bright pixels (luma > 180) inside the box band. Over a box at 40% of the gradient there should be none except glyphs. Require >= a measured fraction of the with-cue count and 0 in the no-cue picture, on both sides. Add the mean-row check of the dark box (not the band) against 0.9.

### Low
- **R2. Both files are at 191 of the 200-line cap** (V2). The next edit breaks the rule. Move `pngSize`, `bandGray`, `lumaMean`, `inkOf`, `inkProblem`, `boxProblem` and their constants (about 80 lines) into a `text-subtitle-picture-checks.ts` before the next change.
- **R3. Ink extent is only bounded from above.** `inkProblem` (cases:176-177) requires the ink inside `within` and the mean row near the centre, but never a minimum extent. Text at about half size (about 2 000 dark px, the 2 000 floor) or half as wide still passes, and a shared size error (preview and export both wrong) passes SSIM. Also, the dev report lists vertical ink rows as "0.4-0.6", which is exactly the scan band (`TEXT_INK.scan` and `.within` are both 0.4-0.6, cases:163). If that is the measured extent, the vertical text is clipped by the band and the upper bound is vacuous there. Please confirm the vertical extent (1080p measured 0.448-0.549, so it should be about 0.45-0.55). Fix: add `maxY - minY >= 0.8 x measured` per case, or measure on a wider scan band.
- **R4. The determinism control ties the gate to hardware encoder determinism** (`spec:105`, `noise >= 0.9999`). On a loaded or different machine a non-deterministic VideoToolbox could turn this red with no product change. It is the right premise for reading with/without differences, and costs about 6 s. Keep, but say in the comment that a red here means "the encoder is not deterministic on this machine", not a product bug.
- **R5. No content sanity on the video layer.** Absent-frame checks pass on any non-dark picture, and present-frame checks pass on text drawn over any background. If the video layer rendered a uniform grey on both sides, every check here would still pass; P09 owns that (frame codes), so this is a Low. Fix, optional: assert the frame-code strip row equals the P09 code, or the mean luma of an untouched band.
- **R6. The 749/750 cue swap is still not shown to be caught.** Ink counts of "trước" vs "sau" cues are close and the 0.98 floor is unproven against a swapped cue (no mutation was run for it). Ask the tester to run it as a mutant (export cue 2 text on frame 749), or pin per-cue ink counts within a tolerance.

## Helper correctness
- `pngSize`: correct (see M2). No PNG signature check, but a wrong file fails loudly.
- `bandGray`: `rows = round(toY*h) - y0`, crop `iw:rows:0:y0`; for scan 0.2-1.0 at 1080, 216 + 864 = 1080 fits; for vertical 0.4-0.6, 768 + 384 fits. `maxBuffer` 64 MiB is enough (largest scan is under 2.1 MB gray).
- `lumaMean`: `Buffer.reduce` sums as numbers, no overflow; fine.
- `inkOf`: row = floor(i / width) with the cropped width = iw; `at()` guards the no-ink case with NaN; the mean row is the row's top edge (error under 0.0005, far below the 0.005 tolerance). Comparing NaN is only reached when `shouldShow` is true and dark >= 2000, so never.
- `inkProblem`: "absent" fails an all-black frame (dark > 20); "present" fails dark >= half the band; a blank non-dark frame fails "present" (below 2000). An all-black or blank frame cannot satisfy any assertion by itself. A blank-but-not-dark frame can satisfy "absent" (R5).
- `boxProblem`: argument order (with, no-cue) correct; a black with-cue picture fails the drift test, a bottom-only dark bar passes (R1).
- Literals: `SUBTITLE_Y` 0.9 matches product; text 0.5 matches the builder; sizes 1920x1080 / 1080x1920 are literal and checked on the real PNG headers on both sides.

## Positive observations
- The shift demos (subtitle y 0.85, vertical size literal swapped) are real negative controls, with the file restored byte for byte.
- Literals deliberately not imported from `src` (SUBTITLE_Y, sizes) so that a shared shift is seen.
- Both pictures of every sample are now checked for size and ink; SSIM is no longer the only oracle.

## Recommended actions
1. R1: add a glyph-presence count (bright pixels in the box band) and the box mean-row to the default-style case.
2. R3: confirm the vertical ink extent; add a minimum extent.
3. R2: split the picture helpers out before the next edit.
4. R6: have the tester run the cue-swap mutant at 749/750.
5. M4: close; document the fallback (outside frames 255+ for the SSIM rule) in the report only, no code now.

## Declined to judge
- Whether the dev's full-run numbers (9 passed spec, 12 passed golden x2, delta 0, gate:release) hold: I ran only typecheck and lint.
- The cause of the 1.3x denser differences in the text rows at frames 240-250: it needs a product-side read of the filter output.

## Questions for the user
1. Is a box-luma-drop enough for the default-style case, or should it also prove the Regular glyphs are drawn?
   - Khuyến nghị: add a bright-pixel count in the box band; it is a few lines in the owned files.
   - Hệ quả nếu chọn sai: a broken Regular font load, which draws the box and no text, ships with every golden green; that was the reason for the case.
   - Độ tin cậy: cao (cases:186-191: nothing there looks at glyph pixels).
2. Is the vertical text ink really 0.4-0.6, the width of the scan band?
   - Khuyến nghị: read the dev's `darkprofile` output, or widen the vertical scan band to 0.3-0.7 and re-measure once.
   - Hệ quả nếu chọn sai: if the text is clipped by the band, a text that is too large still passes, and the 5.3 px outline claim stays unchecked in position.
   - Độ tin cậy: thấp (the report line is ambiguous; I did not run Electron and have not seen the pictures).
3. Close M4 on the "encoder state" verdict?
   - Khuyến nghị: close. Bit-identical no-text control, the effect ending at the keyframe, 4 luma at most, no ink; the open 1.3x density point is a product-probe ticket, not 10c.
   - Hệ quả nếu chọn sai: a hidden 10a blending residual stays labelled "encoder". It would grow with longer text, and the 0.99 rule would show it first on frames 240-250.
   - Độ tin cậy: trung bình-cao (one machine, one encoder).
4. Split the helpers now or at the next edit?
   - Khuyến nghị: at the next edit, as part of R1; both files are 191 lines and R1 adds lines.
   - Hệ quả nếu chọn sai: the next fix pushes a file past 200 lines and the split happens under time pressure with no re-run.
   - Độ tin cậy: cao.
