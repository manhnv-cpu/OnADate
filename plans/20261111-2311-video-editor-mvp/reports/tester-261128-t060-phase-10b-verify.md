## Summary
- Mode: run + audit (scratch mutation) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all · Range: none (no git by order; classified against the "Re-verify after fix round 1" block of `tester-261127-t060-phase-10a-verify.md`)
- Outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-tester/<name>.txt`, each ends `rc=`. sha256 (16): typecheck 5f10ad35f92ff97a · lint fc3c32da741faa3d · unit 0fdfd47401118dbb · integration 22011008d284dc74 · e2e fb021848680d26d5 · golden 00bd253fdcdafe34 · gate-release dd7a3b5e95f15f40 · e2e-new-second a1fd661e9880be68
- Verdict: **green** (0 failed, 0 flaky, 0 skipped except the known integration skip). Mutation audit found real test gaps, none a product bug today (see Audit).

| # | Command | rc | Result |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | clean |
| 2 | `npm run lint` | 0 | clean |
| 3 | `npm run test:unit` (+ json) | 0 | 174 files, 1440 passed, 0 failed |
| 4 | `npm run test:integration` (+ json) | 0 | 24 files, 150 passed, 1 skipped (the `BETO_LONG` test, same as baseline) |
| 5 | `npm run e2e:locked` (full, + json) | 0 | 134 passed, 0 flaky, 0 skipped (3.2 m) |
| 6 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` x1 | 0 | 3 passed (32.0 s); min SSIM 0.991551 / 0.991731 / 0.983918 (identical to baseline) |
| 7 | e2e `tests/e2e/text tests/e2e/subtitles` second run (flake check) | 0 | 17 passed, 0 flaky (13.1 s); same 17 also passed inside run 5 |
| 8 | `npm run gate:release` (last) | 0 | `no test hooks in .../OnADate/out` |

Dev claims confirmed: unit 1440 / 174 files, integration 150 + 1 skip, e2e 134, golden 3, gate rc 0 all match. Typecheck/lint/not-run: nothing skipped (all configured).

## (1) Names vs baseline
- Unit 1342 -> 1440 (+98): **removed 0**, renamed 0, added 98 in 14 files (subtitle-commands 13, overlay-pass 11, text-layout 11, text-commands 10, subtitle-messages 9, collect-export-rasters 8, subtitle-flow 7, subtitle-flow-export 7, text-actions 5, font-registry 4, timecode 4, capture-overlay-hold 4, raster-refusal 3, subtitle-service-nofollow 2). All 1440 `passed` in the JSON. The modified `frame-renderer-capture-overlap.test.ts` kept every test name.
- Integration: 151 names identical to baseline (150 passed + 1 skipped).
- E2E 117 -> 134 (+17): removed 0, added 17 (rasterizer 6, text-inspector 1, raster-collection-time 1, export-text-burn 1, subtitles 3 + subtitle-errors 4 + ...). The 16 phase-named unit tests (fonts sha256 + Vietnamese cmap, overlayPass x3, capture hold x2, collectExportRasters x3, text commands x2, subtitle commands x4) all exist and pass. AC-018, AC-019, AC-020 e2e names present and passed.

## (2) Mutation audit (scratch copy `.../p10b-tester/repo`, never the repo; `diff -rq src tests` repo vs scratch = identical after the runs, so each mutant was restored)
157 mutants run on 10b-owned files (unit tests `tests/unit/renderer` + `tests/unit/main/subtitle`, `--bail 1`; log `.../p10b-tester/mutants.txt`). **125 killed, 32 survived, 0 NOAPPLY** (the 6 cache-key survivors count once each). Electron e2e was not run on mutants (lock-only rule), so UI-only code (`SubtitleNoticeView.tsx` rendering of the 200-line list and the truncated hint) is covered only by the e2e test `test_srt_import_300_bad_blocks_lists_200_lines_and_says_the_list_is_cut`, not mutation-checked.

Areas you listed:
- **overlay-pass capture path**: killed capture-uses-shared-cache (OP1), made bitmaps not closed on failure (OP2), failed layer swallowed (OP3), preview failure not reported (OP4), cue style/position (OP5, OP12), cues never shown (OP6), layer order (OP13), size read after close (OP14), and in frame-renderer: no `PREVIEW_OVERLAY_LOST` (FR1), height-only check (FR3), bitmaps not closed in `finally` (FR4), preview bitmaps used in capture (FR6), wrong error code (FR7). Survivors: FR2 (width-only check: equivalent, a closed bitmap has both 0), **FR5** (capture overlays sized by the canvas instead of the preset `width,height`: no test sees it; gap, medium).
- **collect-export-rasters**: 8 of 11 killed (burn forced true/false, blank skipped, cue style, swapped frame, reported size, overlay style, refId). Survivors: CE7 (unknown item skipped: unreachable, ids come from the same project), CE9 (overlay vs cue text order: ids are disjoint, equivalent), CE10 (PNG -> JPEG: unit test fakes `convertToBlob`; only e2e `export-text-burn` would catch it through main's signature check; not run on mutants).
- **reason -> message mapping** (subtitle-messages, flow, raster-refusal): 31 of 34 killed. Survivors: M2 (reason honoured for any error code, low), **M7** (`empty-text` warning shown as `subtitles.warning.unknown`, low), RR2 (`raster-missing` key swapped to the `invalid` text, low).
- **200-warnings notice**: M8 (cap compare), M9 (never truncated), M10 (hint dropped), M11, M12 (line number +1), M13, M16 all killed. F4 (export cap `>=` vs `>` at 20000) and F7 (flow reports cue count +1; only the e2e `shows 98` would see it) survived, low.
- **text-actions.test.ts (no RED-first run)**: it can fail. 10 of 12 `TA` mutants killed (target-track sort, selected track/overlay, locked guard and its notice key, no-track notice, selection after add, patch notice, patch return, playhead). Survivors: TA6 (add returns true after a rejected apply), TA10 (stale notice not cleared after a successful add). Both low. Verdict on the honest gap: not a test that cannot fail.
- Text commands, subtitle commands, timecode, raster cache, text layout: 94 mutants, 77 killed. Survivors: TC8, SC17 (unknown track accepted by the command; the store would refuse), TC9, SC12 (shared object instead of copy), SC2 (import time guard off), SC16 (cue start not put on frame grid; the text twin TC2 is killed), T2/T3 (minute/second 60 accepted at the boundary), T9 (equivalent: regex excludes negatives), RC4 (`clear()` does not close), RC7 (cap constant 33: value 32 not pinned), TL5 (picture width not clamped to the frame; the height twin TL6 is killed), TL11 (tabs), TL19 (ink width ceil -> floor).

**Main finding, gap, medium: preview cache key fields.** The key is `frame size | fontId, sizeRel, color, background, align, bold, outlinePx | text`. Dropping any one of `fontId`, `sizeRel`, `color`, `background`, `outlinePx`, `align` from `styleKey` (OP11, OP15, OP10, OP16, OP17, OP18) leaves all 1440 unit tests green; only `bold` and the whole-style removal are pinned. A future edit that drops one field would make the preview show a stale picture after the user changes that field. The code is correct today. The e2e `text-inspector` test edits content and position only, so no e2e covers it either.

Survivor total by weight: medium 7 (6 cache-key fields, FR5), low 25 (the rest above, including 4 equivalents; F7 below).

## (3) Fonts / licenses
`shasum -a 256 src/renderer/assets/fonts/*.ttf`: all 6 sha256 equal the rows in `licenses/fonts/SOURCES.md` (BeVietnamPro Regular cd1ef6e9..., Bold 7f738fe5..., NotoSans Regular f3961a9c..., Bold 87cb2d84..., NotoSerif Regular a15cfbbc..., Bold 24ad531e...). Directory holds exactly the 6 files; total `wc -c` 2,101,420 bytes = the "Tổng" line in SOURCES.md (under 3.5 MB; OQ-014 has no ceiling yet).

## (4) Contract / deps
- `rg -n "IPC_CONTRACT_VERSION = 4" src/shared/ipc-contract.ts` = 1 hit (line 10).
- `package.json` deps 6 + dev 14, equal to the `package-lock.json` root entry (dependencies and devDependencies objects identical); `package.json` mtime Nov 24, `package-lock.json` Nov 13, both before 10b. No new dependency.

## Hygiene
No git command, no `rm`, no edit of `src/` or `tests/` (scratch diff identical). Electron only through `with-out-lock`/`e2e:locked`/`gate:release`. `out/` is a release build (gate last). `pgrep -fl vendor/ffmpeg` empty. Pids 90723 90737 90738 90739 90741 90745 90746 all still alive, untouched. `$TMPDIR` `beto-*` count 90 (88 before this run, +2 from e2e runs). Nothing read from real-clips, `.claude/pack`, secrets/.env.

## Unresolved questions
1. Pin the cache-key fields in `overlay-pass.test.ts` (one parametrised test: change each of fontId, sizeRel, color, background, align, outlinePx, expect a second `rasterizeText` call)?
   - Khuyến nghị: yes, in this phase's fix round or 10c; it is ~15 lines and kills 6 survivors.
   - Hệ quả nếu chọn sai: a later refactor of `styleKey` can drop a field and the preview shows an outdated colour/font/size with every test green.
   - Độ tin cậy: cao (mutants reproduced, 6 of 6).
2. Add one capture test where the canvas size differs from the preset size (FR5)?
   - Khuyến nghị: yes, in `frame-renderer-capture-overlay-hold.test.ts` or the overlap test: capture at a size other than `canvas`, assert `overlayWidths` come from the preset size.
   - Hệ quả nếu chọn sai: captures (used by 10c golden) could size text for the on-screen canvas and the golden SSIM would be the first signal.
   - Độ tin cậy: trung bình (mutant survives; whether the e2e `rasterizer`/golden catches it was not run on mutants).
3. Close the low survivors (M7, F4, RR2, TA6, TA10, SC16, TL5, TL19, RC7)?
   - Khuyến nghị: close M7, RR2, TL5, SC16 (cheap, user-visible text or size); leave the equivalents (FR2, CE7, CE9, T9) and defence-in-depth ones (TC8/SC17, SC2) as they are.
   - Hệ quả nếu chọn sai: low; each is a single-line behaviour with no red test.
   - Độ tin cậy: trung bình-cao.
4. Still open from the developer's report: who applies the `export-model.ts` diff for `raster-*` messages (not applied, not tested end to end; I did not verify the export dialog path).
   - Khuyến nghị: owner of `src/renderer/features/export/**` in the next ticket, with the one-line unit test.
   - Hệ quả nếu chọn sai: a refused text picture shows the generic export error.
   - Độ tin cậy: cao (taken from the developer's report, not re-run).
