## Summary
- Mode: run + audit (scratch mutation) · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · Scope: all · Range: none (no git by order; compared with `tester-261128-t060-phase-10b-verify.md`)
- Outputs: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/p10b-retest/<name>.txt`, each ends `rc=`. sha256 (16): typecheck 5f10ad35f92ff97a · lint fc3c32da741faa3d · unit 8ce77aa0f8ac4009 · integration c2e337368038c79f · e2e-run1 ac1acb3557b92608 · e2e-run2 4c214875a678e500 · golden 621dcaacc5fbbc5f · gate-release a00a57ad9c5654ff
- Verdict: **green**. 0 failed, 0 flaky, 0 skipped except the known integration `BETO_LONG` skip. Every dev claim confirmed.

| # | Command | rc | Result |
|---|---|---|---|
| 1 | `npm run typecheck` | 0 | clean |
| 2 | `npm run lint` | 0 | clean |
| 3 | `npm run test:unit` (+ json) | 0 | 183 files, 1477 passed, 0 failed (17 s) |
| 4 | `npm run test:integration` (+ json) | 0 | 24 files, 157 passed, 1 skipped (126 s) |
| 5 | `npm run e2e:locked` full, run 1 (+ json) | 0 | 143 passed, 0 flaky, 0 skipped (3.3 m) |
| 6 | `npm run e2e:locked` full, run 2 (+ json) | 0 | 143 passed, 0 flaky, 0 skipped (3.3 m) |
| 7 | `with-out-lock.mjs -- npm run test:golden` | 0 | 3 passed (32.2 s). Min SSIM 0.991551 / 0.991731 / 0.983918, identical to baseline and to the dev's numbers |
| 8 | `npm run gate:release` (last) | 0 | `no test hooks in .../OnADate/out` |

Dev claims vs measured: unit 1477 = 1477, integration 157+1 = 157+1, e2e 143 = 143 (twice), golden 3 and the 3 SSIM minimums equal, gate rc 0. Typecheck and lint are configured; nothing was "not run".

## (1) Names vs baseline (1440 / 151 / 134)
Baseline lists: my own `p10b-tester/{unit,int,e2e}-names.txt`; new lists from the JSON reporters of this run.
- **Unit** 1440 -> 1477. Removed 4 by exact name:
  - 1 rename (declared): `test_subtitleMessages_exactly_200_warnings_adds_the_more_lines_hint_199_does_not` -> `test_subtitleMessages_200_warnings_say_at_least_200_and_199_give_the_exact_count`.
  - 3 moves (declared): the three `captureOverlayBitmapsAt` tests left `overlay-pass.test.ts` for `overlay-pass-capture.test.ts`. Same describe and test names, all 3 present and passing.
  - Added 41 (40 net of the 1 rename target, plus the 3 moved; 1440 - 4 + 41 = 1477). All 1477 `passed`.
  - Nothing else removed.
- **Integration** 151 names -> 158 (157 passed + 1 skipped). Removed 0. Added 7: `export-ui-flow-guards` 6 (L4 x3, L5 x3), `export-ui-model` 1 (D1).
- **E2E** 134 -> 143. Removed 1 = the declared rename `test_srt_import_300_bad_blocks_lists_200_lines_and_says_the_list_is_cut` -> `..._says_at_least_200`. Added 10 (that rename target + 9 new): 4 `test_cue_*` (delete/add focus, end-before-start moves the cue, inline timecode, unique row names), the H1 notice-scope test, `all_bad_file_shows_the_parse_message`, toolbar-busy 2, toolbar-layout 1. Both full runs list the same 143 names, all `passed / expected`.
- **Assertion changes (R11), checked against the pre-fix tree** `p10b-tester/repo/tests` (the previous scratch copy, taken before the fix rounds):
  - `subtitles.spec.ts:39`: the "truncated hint count 0" line became `toContainText('Đã nhập 98 câu phụ đề, bỏ qua 2 câu lỗi')`. Declared.
  - `subtitles.spec.ts:94-95`: `data-key ZERO_LENGTH` on the panel became `row.getByRole('alert')).toHaveText('Thời điểm kết thúc phải sau thời điểm bắt đầu.')`. Declared.
  - The renamed 300-block test lost `expectNoticeKey(...doneWithSkipped)` and the truncated-hint assertion (D6 removed that hint). Declared via the rename.
  - Not declared in the "two assertion changes" line, but not weakening: `subtitle-flow-export` params now `{max, count: 20001}` (stricter); `subtitle-messages` key set 6 -> 7 (L5 split); `raster-refusal` `size == 3` replaced by an exact reason -> key table (stricter); `truncatedKey` assertions replaced by `listKey`.
  - Other 20 diffs in modified test files are additions or moved helpers. No `.skip`, `.only` or removed `expect` that is not replaced by a stricter one.

## (2) Flakiness
- Neither full run shows a hang, retry or flaky mark (JSON status `passed`/`expected` for all 143 in both runs; `rg "flaky|retry|timeout"` over both outputs has no hit except the test name `...sigkill...`).
- `raster-collection-time` (right after `toolbar-busy`): 790 ms in run 1, 744 ms in run 2 (limit 5 s). `toolbar-busy`: 464 / 586 ms and 464 / 590 ms.
- Limit: 2 clean full runs do not prove the dev's SIGKILL mechanism is gone, only that the current test order (held job cancelled before dispose) does not trigger it.

## (3) Mutation audit (scratch copy `p10b-retest/repo`, symlinked node_modules; vitest `--project unit --project integration --bail 1` on `tests/unit/renderer`, `tests/unit/main/subtitle`, and the 3 `export-ui-*` integration files; no Electron)
Script `p10b-retest/mutate.py`, log `p10b-retest/mutants.txt`. 105 run, 0 NOAPPLY. One (D2i) was equivalent by construction (a x1 factor) and is dropped: **104 valid, 83 killed, 21 survived.** The baseline of the scratch run was green (82 files, 574 tests).

| Area | Valid | Killed | Survived |
|---|---|---|---|
| Cache key: fontId, sizeRel, color, background, align, outlinePx, + bold, size, text, whole style | 10 | 10 | 0 |
| FR5 (capture overlays sized by canvas) | 1 | 1 | 0 |
| D2 outline scaling (text-layout, rasterize-text) | 10 | 10 | 0 |
| D5 start shift (`updateCueCommand`) | 10 | 9 | 1 (D5g, equivalent) |
| H1 notice scope (`subtitle-notice-scope.ts`, flow, actions) | 16 | 13 | 3 (H1f, H1l, H1p) |
| D7 COUNT_PARAMS / formatter (`i18n.ts`) | 16 | 10 | 6 (D7a, c, d, e, f, g) |
| L4 `startFailureReason` | 9 | 7 | 2 (L4e, L4i) |
| L5 raster reuse | 13 | 5 | 8 (L5a, d, h, i, j, k, l, m) |
| D8 details.warnings (main + renderer list) | 13 | 12 | 1 (D8f) |
| D1 `exportErrorKey` | 6 | 6 | 0 |

The 6 cache-key survivors and FR5 from the last report are now killed (7 of 7). The 4 low survivors I advised closing (M7, RR2, TL5, SC16) were not re-run here; they are outside this round's list.

Survivors, with my reading (suspicion, not proof):
- **Gap, medium: D7a** `'count'` removed from COUNT_PARAMS. `i18n.test.ts` pins only `max` (20.000/20,000). `count` is reachable at 1000+ (import and export allow 20,000 cues), so "Đã nhập 1234 câu" instead of "1.234" would pass. e2e uses 98 cues, so it cannot see it.
- **Gap, low: D7c-g** `skipped`, `found`, `unresolved`, `rest`, `page`: each dropped alone, tests stay green. Values are usually under 1000, so impact is small. One parametrised test over the 7 names would kill all 6.
- **Gap, low-medium: L4e** regex without `^`. A message such as `"... /Users/x/file RASTER_ABC"` would be kept whole as the reason, which defeats the "never copy message text (can hold a path)" rule. The free-text test uses a message that does not end in a `RASTER_` token. L4d (no `$`) is killed, so one more case kills this.
- **Gap, low-medium: L5d** reuse key without `presetId`. The guard tests change the burn setting (L5e killed) but not the preset. In the product, a stale picture set at another preset size would be refused by main as `raster-size-mismatch`, which D1 now words, so the effect is an error message, not a wrong video.
- **Gap, low: H1p** `addCue` refusal notice without `scope`. No unit test reads the scope on that path; an unscoped notice reads as stale at the next store change.
- **Gap, low: H1f** `inspectedSubtitleTrackId` accepts a selected non-subtitle track.
- **Gap, low: H1l** `subtitle-actions.ts` store subscription that clears a stale notice. No unit test (wiring of real stores). Only e2e `test_subtitle_notice_stays_with_its_track_and_is_cleared_on_another_track` covers it, and `SubtitleNoticeView` also filters by scope; e2e was not run on mutants.
- **Gap, low: D8f** `line > 0` check dropped; a list item with line 0 or negative from main would show. Main is trusted, so low.
- **Equivalent or hygiene, 9:** D5g (the shifted end is start + duration of two safe integers, so `assertTimeUs` cannot fail). L5h-m (six `drawn = null` clears on close, decline, failed start, refused start, started, and before collecting): memory only, because every non-overwrite `begin` redraws and replaces `drawn`. The dev disclosed the close one; the other five behave the same. L5a (`overwrite` flag ignored): same project object and key give the same pictures. L4i (non-Error rejection read through `.message`): same result for strings.
- UI-only code (`SubtitleNoticeView.tsx`, `Toolbar.tsx` `ToolbarButton`, `CueRow`/`fields.tsx`) is covered by e2e only; not mutation-checked (Electron on mutants not allowed).

## (4) Hygiene
- Repo unchanged: `diff -rq repo/src` and `repo/tests` against the scratch copy after all mutants: no output (each mutant was restored in a `finally`). `find src tests package.json package-lock.json vitest.config.mts -newer typecheck.txt` (the first output of this run): no hit, so nothing in the repo changed during the run.
- No git, no `rm`, no edit of `src/` or `tests/`. Electron only through `e2e:locked`, `with-out-lock`, and `gate:release` (last). `out/` is a release build now.
- Pids 90723 90737 90738 90739 90741 90745 90746: all 7 alive after gate. `pgrep -f vendor/ffmpeg`: empty. `$TMPDIR` `beto-*` dirs: 91.
- `TESTS` used `tests/integration/export/export-ui-*` only; the other 21 integration files were not mutation-run.

## Unresolved questions
1. Pin all 7 COUNT_PARAMS in `i18n.test.ts` (one parametrised case with a value over 1000)?
   - Khuyến nghị: yes, in the next small fix; at least `count`. About 10 lines, kills 6 survivors.
   - Hệ quả nếu chọn sai: removing a name from the list shows "1234" in vi for a 1,234-cue import and every test stays green.
   - Độ tin cậy: cao (6 of 6 mutants reproduced).
2. Add two cases to the export-flow tests: a message ending in a `RASTER_` token with a path before it (L4e), and a preset change behind the "replace it?" prompt (L5d)?
   - Khuyến nghị: yes; the first protects the no-path rule, the second completes the guard the dev already wrote for burn.
   - Hệ quả nếu chọn sai: a future regex edit can leak a path into `run.reason`; a preset switch behind the prompt ends in a `raster-size-mismatch` refusal.
   - Độ tin cậy: trung bình-cao (mutants reproduced; product impact is my reading).
3. Is the `addCue` refusal notice meant to carry a scope (H1p) and a track-kind check (H1f)?
   - Khuyến nghị: add one assertion on the scope in `subtitle-flow` addCue refusal; skip H1f unless a non-subtitle track can reach that function.
   - Hệ quả nếu chọn sai: low; a refusal message vanishes at the next store change.
   - Độ tin cậy: trung bình.
4. Keep the dev's SIGKILL/hang ticket (round 3, Q1) open?
   - Khuyến nghị: yes at low priority. Two clean full runs here match the dev's two; the mechanism is still unproven.
   - Hệ quả nếu chọn sai: an intermittent CI hang with no known cause.
   - Độ tin cậy: trung bình.
