## Summary
- Mode: run + audit (mutation in a scratch copy, Electron through the lock) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all · Range: none (no git, by order)
- Outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-tester/<name>.txt`, each ends `rc=`. sha256 (16): typecheck 5f10ad35f92ff97a · lint fc3c32da741faa3d · unit a64ee2889bd71a33 · integration cd1971b01f9734b9 · e2e-run1 52c6863b9dc819ad · golden-run1 cecc6fce2b828dbd · golden-run2 da71d9e48202b0e9 · gate-release 8f0a03f21fe4131a
- Verdict: **green**. 0 failed, 0 flaky, 1 skipped (integration `BETO_LONG`, known). Every dev claim confirmed. Perf not re-run (by order).

| # | Command | rc | Result |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | clean |
| 2 | `npm run lint` | 0 | clean |
| 3 | `npm run test:unit` | 0 | 184 files, 1486 passed (13.5 s). Dev: 1486 |
| 4 | `npm run test:integration` (full) | 0 | 24 files, 160 passed, 1 skipped (125.6 s). Dev ran only `tests/integration/export` (68+1 skip); full run not comparable, no failure |
| 5 | `npm run e2e:locked` (full) | 0 | 148 passed (3.3 m). No hang, no retry, no flaky. `raster-collection-time` did not hang, so no second run (T-061 not seen) |
| 6 | golden run 1 (`with-out-lock.mjs -- npm run test:golden`) | 0 | 10 passed (1.7 m) |
| 7 | golden run 2 | 0 | 10 passed (1.7 m) |
| 8 | `npm run gate:release` (last) | 0 | `no test hooks in .../OnADate/out` |

Typecheck and lint are configured in package.json; nothing "not run (none configured)". Unit log has `WARN ffprobe exceeded its time limit` and `ensureDerived ... skipped` lines: log output of passing tests, no failure.

## (2) Min SSIM, run 1 vs run 2 vs dev (limit delta <= 0.002)
| Case | Run 1 | Run 2 | Dev | Max delta |
|---|---|---|---|---|
| baseline-cuts-1080p (P09) | 0.991551 | 0.991551 | 0.991551 | 0 |
| baseline-cuts-1080p-boundaries (P09) | 0.991731 | 0.991731 | 0.991731 | 0 |
| self-check-720p (P09) | 0.983918 | 0.983918 | 0.983918 | 0 |
| text-vi-1080p | 0.992778 | 0.992778 | 0.992778 | 0 |
| text-cut-1080p | 0.992878 | 0.992878 | 0.992878 | 0 |
| text-range-with | 0.991830 | 0.991830 | 0.991830 | 0 |
| text-vertical1080 | 0.996091 | 0.996091 | 0.996091 | 0 |
| burnin-on-1080p | 0.990397 | 0.990397 | 0.990397 | 0 |
| burnin-off-with-cues (meant to differ) | 0.951486 | 0.951486 | 0.951486 | 0 |

All 9 equal to 6 decimals. P09 baselines unchanged. Margin note: text-range outside frame 250 scores 0.9937 vs limit 0.99 (both runs, same as dev). Inside frames 0.9663-0.9672. burn-off export vs no-cue export 1.0000 at all 4 frames.

## (3) Mutation audit (scratch copy, Electron through the lock)
Decision: ran Electron on mutants. Safe because `REPO_ROOT` in `tests/e2e/support/launch-app.ts` is `resolve(__dirname, ...)` (the scratch copy), userData dirs are throwaway `mkdtemp`, `out/` and `golden-artifacts/` are per copy, and every run went through `with-out-lock.mjs` (global tmpdir lock). Scratch: `p10c-tester/repo` (copy of src, tests, scripts, vendor, configs; `node_modules` symlink). Script `p10c-tester/mutate.py`; each mutant applied, run on ONLY `tests/golden/text-subtitles.spec.ts`, then restored from the repo file. Outputs `mut-M0..M6.txt`.
- M0 (no mutation, scratch sanity): 7 passed, same SSIM numbers as the repo. Scratch is valid.

| # | Mutant | Result | Killed by |
|---|---|---|---|
| M1 | `overlay-spans.ts` textSpans `f1` end inclusive (`usToFrame(end) + 1`), shared by preview and export | KILLED (6 pass, 1 fail) | `test_golden_text_over_cut_boundary_frames_ssim_ge_095`: `frame 180: 8695 dark px, no text expected`. The dark-pixel check killed it. SSIM did not (preview and export agree) |
| M2 | `text-layout.ts` `outlineWidthPx` returns `outlinePx` (no 1080 scaling), shared | **SURVIVED** (7 pass) | nothing in golden. Both sides use the same rasterizer at the same frame height, so no preview-vs-export difference. Covered by unit tests (10b audit: D2 outline scaling 10 of 10 killed) |
| M3 | `export-flow.ts` `begin`: `burnSubtitles` forced `true` (checkbox ignored) | KILLED | `test_golden_burnin_off_export_has_no_subtitles`: SSIM(export burn-off, export without cues) 0.9545 / 0.9612 / 0.9570 / 0.9546 < 0.99 |
| M4 | `overlay-stage.ts` export-only subtitle position `y: 0.85` instead of 0.9 | KILLED | `test_golden_burnin_on_cue_...`: min SSIM 0.9329 < 0.95 (frames 690-809, 901, 936 drop to 0.93-0.94) |
| M5 | `collect-export-rasters.ts` `frameHeight: 1080` instead of `frame.height` (vertical size mix-up, export only) | KILLED | `test_golden_vertical1080_text_ssim_ge_095`: min SSIM 0.9203 < 0.95 |
| M6 | `export-presets.ts` `vertical1080` width/height swapped to 1920x1080 (aspect still '9:16'), shared table | **SURVIVED** (7 pass) | nothing. Export and preview PNGs of the vertical case are both 1920x1080 (checked in `repo/golden-artifacts/text-vertical1080`). The spec never asserts the export frame size |

Result: 6 valid mutants, 4 killed, 2 survived. 0 NOAPPLY.

Survivors, my reading (suspicion, not proof):
- **M6, gap, medium.** `test_golden_vertical1080_text_ssim_ge_095` has no assertion on the exported width x height and no ink check. A wrong vertical preset size passes. Other suites may pin `EXPORT_PRESETS` (unit/integration); I did not check them. Cheap fix in the spec: `ffprobe` the export (or PNG) size == 1080x1920.
- **M2, expected by design.** Golden compares preview with export through one shared rasterizer. A change inside the rasterizer that moves both sides alike is invisible to it. Do not count golden as the outline-scaling guard; the unit tests are.
- Not run (reasoned from reading): a shared `SUBTITLE_POSITION` shift (both sides move). `SUBTITLE_BAND` is y 0.8-0.98 and the check needs only >= 200 dark px, so a shift like 0.9 -> 0.85 on both sides would probably pass. Only an export-only offset (M4) is pinned. Also no mutation of text start (`f0`) inclusive/exclusive, no burn-in start edge.

Oracle rulings, by reading plus M1:
- **Ruling 1** (`usToFrame(start) <= k < usToFrame(end)`): accepted. It is the documented ADR-005 D3 rule (`overlay-spans.ts:3`) and `usToFrame` is `round(us*fps/1e6)` (`time.ts:21`). Frame 937 is the only sample where it differs from an exact-microsecond rule (cue ends 31.234 s = 937.02; frame 937 starts 31.2333 s). Preview and export agree there (SSIM 0.9972). Caveat: the oracle imports the product's `usToFrame`, so it is a restatement of the rule, not an independent one. If the rule is changed in product, this test must be changed by hand. That is the intent of a contract test. The text cases use a literal exact-microsecond oracle, which is equal on-grid.
- **Ruling 2** (dark-pixel check, luma < 32, present >= 200, absent <= 20): accepted, and it earned its place. M1 was killed only by it (8695 dark px against a limit of 20 when absent). Margin is large on both sides in the real runs. Risks: depends on fixture A having no dark content in the bands (stated in `text-subtitle-cases.ts:1-4`); the vertical case has no ink check; the subtitle band is wide (see above).

Repo untouched: `diff -rq src <scratch>/src` and `diff -rq tests <scratch>/tests` rc 0 after the mutants and again after `gate:release` (scratch was copied before the mutants, so equal means repo src/ and tests/ did not change during this session and the mutated files were restored).

## (4) DEFAULT_MIN_SSIM and changed files
- `tests/golden/golden-harness.ts:20`: `export const DEFAULT_MIN_SSIM = 0.95;`. Unchanged. Specs use it (`text-subtitles.spec.ts:8, 52, 65, 85, 97, 120`) and the local `MIN_SIMILAR = 0.99` is only for with-vs-without comparisons.
- `find . -newer plans/.../reports/ui-ux-designer-261130-t060-phase-10b-confirm.md` (excluding node_modules, out, test-results, golden-artifacts, plans): `tests/golden/text-subtitles.spec.ts`, `tests/golden/text-subtitle-cases.ts`, and `PROJECT_STATUS.md`. `PROJECT_STATUS.md` is a status doc, not code; not touched by me, presumably the PM. Under `plans/`: the dev report and `code-reviewer-261130-t060-phase-10c-review.md`. No src/ file changed. The other `tests/golden` files keep Nov 27 mtimes.
- `golden-artifacts/` and `test-results/` are rewritten by golden runs (harness behaviour, in the repo as before).

## Not run
- Perf (by order; dev's single run accepted: AC-030 58.125 s, AC-015 29.936 fps, AC-016 p95 32.0 ms; not measured by me). Note from the dev: `export-time.spec.ts` has no text overlays, so export time with text is still unmeasured; P14.
- Integration was run in full (160+1 skip), so the dev's 68+1 export-only subset is a subset, not a conflict.
- Coverage: not requested.

## Unresolved questions
1. Should the vertical golden assert the export frame size (1080x1920) before P10 closes?
   - Khuyến nghị: yes, add one size assertion in `test_golden_vertical1080_text_ssim_ge_095` (owner of the spec: developer, small). If a unit test already pins `EXPORT_PRESETS.vertical1080`, record that and close without a change.
   - Hệ quả nếu chọn sai: a wrong vertical size (M6) passes golden; only another suite could catch it, and I did not check that one.
   - Độ tin cậy: high that the golden misses it (mutant survived, PNG size seen); low on whether another suite covers it.
2. Is it acceptable that the golden does not guard outline scaling and a shared subtitle position, relying on unit tests?
   - Khuyến nghị: yes for P10, since preview-vs-export golden cannot see shared changes by design; PM notes it in the P10 close.
   - Hệ quả nếu chọn sai: a regression of the outline ratio or the shared subtitle position ships if the unit tests are later weakened.
   - Độ tin cậy: medium (M2 surviving is proven; the shared-position case is reasoned, not run).
3. Is the outside-range margin (0.9937 vs 0.99 at frame 250) acceptable?
   - Khuyến nghị: yes; identical in 2 runs here and 3 runs by the dev; if it flakes on other hardware, open a ticket rather than lowering the limit.
   - Hệ quả nếu chọn sai: a flaky gate on a different encoder load, or a hidden stray text pixel if loosened.
   - Độ tin cậy: medium (one machine, VideoToolbox).

---

## Re-verify after fix round 1 (2026-12-01)
- Mode: run (golden only) + audit (scratch mutation, Electron through the lock). Outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-tester-r2/<name>.txt`, each ends `rc=`. sha256 (16): golden-full 2b4935f9e3a99c6a · gate-release bdaa8e201424fe90 · mut-M0 6f75013ad82f171d · mut-M6 8e5417d065eabc07 · mut-M1 373e75f7dd9df36b · mut-M7 994d0f52cc7a29eb · mut-M2 83ba9fdc5c095b3b
- Verdict: **green**. Golden 12 passed, 3 of 3 required mutants KILLED, M2 survived as expected. Not run this round (golden only, as asked): typecheck, lint, unit, integration, e2e, perf. The dev ran typecheck and lint; I did not.

### 1. Full golden, once
`with-out-lock.mjs -- npm run test:golden`: rc 0, **12 passed** (2.1 m), no flaky or retry. Both new files are 191 lines.

| Case | Mine | Dev | Delta |
|---|---|---|---|
| baseline-cuts-1080p / -boundaries / self-check-720p (P09) | 0.991551 / 0.991731 / 0.983918 | same | 0 |
| text-vi-1080p | 0.992778 | 0.992778 | 0 |
| text-cut-1080p | 0.992878 | 0.992878 | 0 |
| text-range-with | 0.991830 | 0.991830 | 0 |
| text-range-without | 0.991627 | 0.991627 | 0 |
| text-vertical1080 | 0.996091 | 0.996091 | 0 |
| burnin-on-1080p | 0.990397 | 0.990397 | 0 |
| burnin-off-with-cues (meant to differ) | 0.951486 | 0.951486 | 0 |
| burnin-off-no-cues | 0.991351 | 0.991351 | 0 |
| default-subtitle-with | 0.992774 | 0.992774 | 0 |

All 12 equal to 6 decimals (limit 0.002). `default-subtitle-without` min is not logged by the spec (dev said so too), so not compared. They also equal my earlier two runs for the 9 old cases.

### 2-4. Mutants on the new spec (scratch copy, new golden files copied in, spec run alone)
M0 (no mutation) in scratch: 9 passed, so the scratch copy is valid.

| # | Mutant | Result | Killed by |
|---|---|---|---|
| M6 | `export-presets.ts` vertical1080 swapped to 1920x1080 (shared table) | **KILLED** | `test_golden_vertical1080_text_ssim_ge_095`: `frame 61 preview: 1920x1080, want 1080x1920` and the same for export, every frame. Literal sizes, not read from `EXPORT_PRESETS`. Was a survivor before. |
| M1 | `overlay-spans.ts` text end inclusive (shared) | **KILLED** (2 fail, 7 pass) | `text_over_cut_boundary`: `frame 180 preview: 8769 dark px, none expected` and export 8695; `text_only_inside_range`: same at frame 240. Both sides now checked. |
| M7 (new) | `overlay-pass.ts` `layersAt`: text overlay never pushed (preview only, export unchanged) | **KILLED** (4 fail, 5 pass) | text-vi, text-cut, text-range, vertical: `frame 61 preview: 0 of 414720 px dark, text expected`. The 5 passes are the burn-in and default-style cases, which have no text overlay, as expected. |
| M2 | `text-layout.ts` `outlineWidthPx` unscaled (shared) | **SURVIVED** (9 pass) | expected. Preview and export use the same rasterizer at the same frame height, so golden cannot see it. Guarded by unit tests: the 10b audit killed 10 of 10 outline-scaling mutants (`tester-261129-t060-phase-10b-reverify.md`, section 3, D2). I did not re-run unit mutants this round. |

### 5. Repo unchanged, gate last
- `diff -rq src <scratch>/src` and `diff -rq tests <scratch>/tests`: rc 0 before the mutants (after syncing the 2 new golden files from the repo into scratch) and again after `gate:release`. Mutated scratch files were restored from the repo.
- `find src tests -newer fullstack-developer-261130-t060-phase-10c.md`: no hit. Only the 2 golden files carry a Dec 1 mtime; the other `tests/golden` files keep Nov 27. `DEFAULT_MIN_SSIM = 0.95` unchanged (`golden-harness.ts:20`).
- `npm run gate:release` (last): rc 0, `no test hooks in .../OnADate/out`.

### Remaining limits (suspicion, not proof)
- Shared SUBTITLE_POSITION shift and shared outline scaling are now pinned by literals in the spec (dev showed a y 0.85 demo failing); I did not run a shared-position mutant myself.
- Frame-250 conclusion ("encoder state") is the dev's reading; I re-measured only that outside-range SSIM is unchanged (same numbers as before). Not proven.

### Unresolved questions
1. Should a shared-position mutant (SUBTITLE_POSITION y 0.9 -> 0.85 in `overlay-geometry.ts`) be run once to confirm the new literals catch it?
   - Khuyến nghị: yes, one run (about 2 min) before P10 closes if the PM wants proof; the dev's own demo changed the test literal, not the product.
   - Hệ quả nếu chọn sai: the claim "shared shift is caught" stays at dev-evidence level.
   - Độ tin cậy: medium-high that it is caught (the narrowed band and mean-row check by reading); not run.
2. Accept M2 as unit-test territory only?
   - Khuyến nghị: yes; record it in the P10 close note.
   - Hệ quả nếu chọn sai: if the outline unit tests are weakened later, nothing else would fail.
   - Độ tin cậy: medium (unit kills from the previous audit, not re-run).
3. Accept the frame-250 "encoder state" conclusion?
   - Khuyến nghị: accept; outside-range limit 0.99 unchanged, P14 or a new ticket if it flakes on other hardware.
   - Hệ quả nếu chọn sai: a hidden blending residual may be labelled noise.
   - Độ tin cậy: medium (one machine, VideoToolbox).

---

## Final mutation audit (after dev fix round 2, 2026-12-01)
- Mode: audit with Electron (scratch copy only). Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-mut2/repo` (copy of src, tests, scripts, vendor, configs, `node_modules` symlink; own `out/`). Each mutant applied by `p10c-mut2/mutate3.py`, run through the lock (`node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts`, cwd = scratch), then restored from the WS file and proved with `cmp` (rc 0 every time). Outputs `p10c-mut2/mut-<id>.txt`, each ends `rc=`. sha256 (16): M0 02ea02b14be62699 · R6a 96ba9e3895726559 · R6b 0c91d8e64a1ecd8c · P2 77c474260172ad87 · F3a 22b3819c14486b35 · F3b 5a2a9449aea3bfd6 · S4 d87d4118cb8548c4 · R6a-verify-effect dbb6838cf4265e19
- Golden files read: spec 193 lines, cases 98, pixels 150 (`wc -l`). Dev numbers (12 passed twice, gate rc 0) not re-run: not asked.
- **WS unchanged:** sha256 of every file in `src/**` and `tests/golden/**` (321 files), before and after: `cmp` equal, list hash 2854a716822f3153 both times (`p10c-mut2/ws-hash-before.txt`, `ws-hash-after.txt`). `diff -rq` WS vs scratch for src/ and tests/: rc 0 after all restores. No mutant touched WS; Electron ran only in the scratch copy through the lock.
- Verdict: **3 of 4 required mutants killed; 1 required item (R6, shared cue swap) SURVIVED; 1 extra variant of item 3 (F3b) SURVIVED.** Details below. M0 (no mutation, scratch sanity): 9 passed, same burn-in SSIM as WS.

| # | Mutant (diff) | Path | Result | Failed test and measured value |
|---|---|---|---|---|
| R6b | `overlay-pass.ts` `layersAt`: `const frame = usToFrame(tUs, fps) + (usToFrame(tUs, fps) === 749 ? 1 : 0);` | preview only | **KILLED** (1 failed, 8 passed), rc 1 | `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095`: frame 749 SSIM 0.9670 (others 0.990-0.997; floor 0.98) |
| **R6a** | `overlay-spans.ts` `cueSpans` f0: `usToFrame(c.startUs, fps) - (c.startUs === 25_000_000 ? 1 : 0)`, so the cue that starts at frame 750 starts at 749 and covers the earlier cue at 749 | shared, so BOTH preview and export | **SURVIVED** (9 passed), rc 0 | none. Burn-in min SSIM unchanged 0.990397 |
| P2 | `overlay-geometry.ts:7` `y: 0.9` to `y: 0.85` | shared | **KILLED** (3 failed, 6 passed), rc 1 | `burnin_on_cue_frames`: `frame 690 preview: ink rows 0.805-0.894 mean 0.8509, want inside 0.84-0.96 around 0.9` (same for export and every cue frame). `burnin_off`: failed too. `default_subtitle_style_box`: `box-band drop 18.75, above-band drift 6.48, box mean row 0.8493` (needs drop >= 20, drift <= 1, mean row 0.9 +/- 0.005). SSIM preview vs export did not move (shared), the absolute checks killed it |
| F3a | `font-registry.ts`: Be Vietnam Pro Regular url gets `-missing` appended, so the face fails to load | shared | **KILLED** (7 failed, 2 passed), rc 1 | every text, burn-in and default-style test: `page.evaluate: NetworkError: A network error occurred.` thrown in the capture step (1.6-2.1 s each). Killed by the load error itself, not by R1 or the ink checks |
| **F3b** | `font-registry.ts`: Regular face of Be Vietnam Pro loaded but NOT added to `document.fonts` (`if (!(face.weight === '400' && face.family.includes('Be Vietnam'))) document.fonts.add(face)`), so weight 400 silently resolves to the Bold face of the same family | shared | **SURVIVED** (9 passed), rc 0 | none. Mutant did take effect: default-style export frame 61 vs WS artifact SSIM 0.9767 (picture differs) |
| S4 | `rasterize-text.ts`: `const px = Math.max(1, style.sizeRel * i.frameHeight * 0.5);` | shared | **KILLED** (7 failed, 2 passed), rc 1 | text cases: `frame 61 preview: ink box 0.269 x 0.052, want at least 0.43 x 0.08` (export same). Subtitle cases and default style: failed too, e.g. `box-band drop 10.53, box mask 22281 px` vs floors drop >= 20, mask >= 68 000 |

### Findings (suspicion where labelled; numbers are measured)
1. **R6a: a shared cue swap at 749/750 is NOT caught.** The mutant took effect: I re-ran the burn-in test under R6a and compared pictures: frame 749 differs from the unmutated picture (SSIM 0.9734 preview, 0.9736 export), frame 750 identical (1.0000). Preview and export both show the wrong cue, so preview-vs-export SSIM cannot see it. The ink oracle only asks "is there text in the subtitle band and where", and the two cue texts ("Phụ đề trước mối cắt" and "Phụ đề sau mối cắt") give an ink box inside the same floors. So a shared-code error that picks the wrong cue at the touch point passes. Only the preview-only or export-only version (R6b) is caught, by SSIM. Mutant R6a is hand-targeted at `startUs === 25_000_000`; the unit tests of `overlay-spans` (33 tests) also pass under it, because they use other times. A real rule bug (swap of "latest start wins" in the stack) is a different mutant; I did not run it.
   - Fix idea, small (spec owner): per cue frame assert WHICH cue is shown, for example the ink-box width at 749 equals the width at 689+ of cue 1 and differs from cue 2 (measured widths of the three cues: 0.371, 0.410, 0.437), or compare the export picture at 749 with a stored cue-1-only render.
2. **F3b: a Regular face that is silently missing is NOT caught.** The default-style case uses bold:false, so it should use Regular; with Regular missing the browser takes the Bold face of the same family and the glyph-pixel floor (>= 11 000) and box checks still pass (more bold pixels, not fewer). A real failed load (F3a) is loud and is caught. The R1 glyph floor therefore proves "glyphs exist", not "Regular is the face drawn". Suspicion: a floor on the glyph count UPPER bound (Regular has fewer bright pixels than Bold) or an SSIM against a stored Regular render would close it.
3. **P2, S4, R6b:** killed by the absolute checks (ink rows and mean row, box mean row, ink-box width, glyph and box counts), as the dev designed. P2 also confirms the narrowed band: the mean row 0.8509 against 0.9 +/- 0.005 fails with a wide margin.
4. F3a is killed by an exception, so the fix of a future "load fails but is swallowed" bug would again depend on the ink floors; F3b shows the floors alone do not tell Regular from Bold.

### Unresolved questions
1. Close the R6a gap (which cue is on screen at the 749/750 touch point) before P10 closes?
   - Khuyến nghị: yes; add one assertion on the shown cue at frames 749 and 750 (ink-box width per cue, or the picture vs a stored reference), then re-run R6a to see it killed. It is the AC-021 touch-point rule, the main claim of the burn-in case.
   - Hệ quả nếu chọn sai: a shared rule error that shows the wrong cue at the cut ships green; only unit tests (which pass the targeted R6a) stand between it and release.
   - Độ tin cậy: high that it is a gap (mutant took effect and passed); medium on the best fix.
2. Close the F3b gap (Regular silently replaced by Bold)?
   - Khuyến nghị: low priority; accept with a note, or add an upper bound on glyph pixels in the default-style case. The load-failure case (F3a) is already caught.
   - Hệ quả nếu chọn sai: a bundling or registration slip that drops only the Regular weight changes the look of every default subtitle (bold instead of regular) without a red test.
   - Độ tin cậy: medium (mutant is artificial; the bundle build already lists all six font files, `font-registry.ts:4-9`).
3. Is a hand-targeted R6a a fair stand-in for a rule bug?
   - Khuyến nghị: run one more mutant that breaks the real rule (for example the cue stack takes the earliest start instead of the latest) after the fix in question 1.
   - Hệ quả nếu chọn sai: the fix may be tuned to my exact mutant (frame 749) and miss a similar bug at other touch points.
   - Độ tin cậy: medium.

---

## Re-audit after fix round 3 (2026-12-02)
- Mode: audit with Electron (fresh scratch copy only). Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10c-mut3/repo` (copy of current src, tests, scripts, vendor, configs; `node_modules` symlink; `diff -rq` equal at copy). Not reused from p10c-mut2. Script `p10c-mut3/mutate4.py`; each mutant applied, run, restored from the WS file, `cmp` rc 0 every time. Golden command in the copy: `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/text-subtitles.spec.ts`. Outputs `p10c-mut3/mut-<id>-<mode>.txt`, each ends `rc=`. sha256 (16): M0-golden 2f60e696a2ece72a · R6a e4a9546dbe312af2 · RCLOSED c1301be1de852b75 · RFLOOR 2c0cadb0e5b67e83 · REARLY-golden e67c4d0419704b60 · REARLY-unit f3a84c89f7d4c3a1 · REARLY-unitscoped 70eaa751cb7512f6 · M0-unit 430da2900bfee0b6
- Golden files now: spec 197 lines, cases 110, pixels 153.
- **WS unchanged:** sha256 of the 321 files in `src/**` and `tests/golden/**` before and after are `cmp` equal (list hash a7b59c6d6697c0fd). `diff -rq` WS vs scratch for src/ and tests/: rc 0 after all restores.
- Verdict: **R6a, closed-end and floor-start mutants all KILLED by the golden; the overlap-rule mutant survives the golden as expected and is KILLED by the unit tests (4 tests).** The R6 gap from the previous audit is closed.
- Baseline in scratch (no mutation): golden **9 passed**, rc 0, burn-in SSIM unchanged.

| # | Mutant (diff, all in `src/shared/text-overlay/overlay-spans.ts` `cueSpans`) | Run | Result and failing assertion |
|---|---|---|---|
| R6a | f0: `usToFrame(c.startUs, fps) - (c.startUs === 25_000_000 ? 1 : 0)` | golden, rc 1 | **KILLED** (1 failed, 8 passed): `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095`: `frame 749 preview: ink box width 0.3708, want 0.4097 +/- 0.008: the wrong cue is on screen`, export identical. Only frame 749 fails. Was a survivor before |
| RCLOSED | f1: `usToFrame(c.endUs, fps) + 1` (half-open `k < end` becomes `k <= end`) | golden, rc 1 | **KILLED** (1 failed, 8 passed): same test: `frame 810 preview: 7868 dark px, none expected` (export 7890) and `frame 937 preview: 9815 dark px, none expected` (export 9853). Frame 810 shows cue 2 as predicted, 937 shows cue 3 |
| RFLOOR | f0: `Math.floor((c.startUs * fps) / 1_000_000)` instead of rounding | golden, rc 1 | **KILLED** (1 failed, 8 passed): same test: `frame 900 preview: 9819 dark px, none expected` (export 9791). The off-grid cue at 30.017 s (900.51) now shows at frame 900 |
| REARLY | `cueSpans` stack: ended cues dropped from the whole stack, `const top = stack[0]` (earliest start wins on overlap) | golden, rc 0 | **SURVIVED** the golden (9 passed), as expected: no overlapping cues in the golden |
| REARLY | same | `npm run test:unit -- tests/unit/shared/text-overlay tests/unit/renderer/text`, rc 1 | **KILLED** by unit: 4 failed tests, 91 passed |
| REARLY | same | `npm run test:unit -- tests/unit` (full unit), rc 1 | **KILLED** by unit: 4 failed tests (1463 passed + 4 failed) |

REARLY unit kills (same 4 in both runs):
- `overlay-spans.test.ts > test_overlaySpans_overlapping_cues_latest_start_wins_every_frame`: expected `...008` received `...007` (the earlier cue).
- `overlay-spans.test.ts > test_overlaySpans_a_cue_shown_again_after_a_later_one_ends_gives_two_spans`: expected `[['A', 0, 20], ...]` received `[['A', 0, 100]]`.
- `overlay-spans.test.ts > requiredRasterIds > test_requiredRasterIds_cue_fully_covered_by_a_later_cue_is_not_required`.
- `collect-export-rasters.test.ts > test_collectExportRasters_a_cue_that_never_shows_is_not_drawn`: expected `['shown']` received `['hidden']`.

Scratch artefact, not the mutant: in the scratch copy 2 unit FILES fail to load even without mutation (`M0-unit`: 2 files failed, 1467 tests passed): `ipc-contract.test.ts` needs `docs/API_CONTRACT.md` and `font-registry.test.ts` needs `licenses/fonts/SOURCES.md`, neither of which I copied. The same 2 files appear in the mutant runs and are not counted as kills. In WS the unit suite is green (earlier run: 184 files, 1486 passed).

Limits (suspicion, not proof): the closed-end and floor-start mutants are killed by the ink-presence oracle at frames 810, 937 and 900, not by the per-cue width check; the width check kills only a swap. The overlap rule (REARLY) is guarded by unit tests only. Mutants were chosen by me; no other rule mutants were tried (for example a cue shifted by one frame at its end only, which the sampled frames 749/750/809/810 would catch).

### Unresolved questions
1. Is it acceptable that the overlap rule ("latest start wins") is guarded by unit tests only?
   - Khuyến nghị: yes. Golden compares one project and has no overlapping cues; the 4 unit tests above kill the mutant. Note it in the P10 close.
   - Hệ quả nếu chọn sai: if those unit tests are weakened later, an overlap bug ships green through golden.
   - Độ tin cậy: high (killed by 4 tests in a measured run).
2. Close P10c now?
   - Khuyến nghị: yes from the mutation side. The earlier survivors R6a is closed; remaining known gap is F3b (Regular silently replaced by Bold, from the previous audit), which I rated low priority.
   - Hệ quả nếu chọn sai: a bundling slip that drops only the Regular weight changes default subtitles without a red test.
   - Độ tin cậy: medium (F3b not re-run this round; the golden files changed since, so it may or may not still survive).
