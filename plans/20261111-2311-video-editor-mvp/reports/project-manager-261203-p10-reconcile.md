# project-manager reconcile 2026-12-03: P10 (T-060): 10a, 10b, 10c

Ledger entry: `plans/20261111-2311-video-editor-mvp/progress.md`, section "2026-12-03 22:02". Owner approved 2026-12-03. No git, no `rm`. I ran no suite, Electron, e2e or golden: every count below is quoted from the named report. Drift-flag checklist read (`<WS>/.claude/workflows/documentation-drift-status-flag-checklist.md`; `src/OnADate` has no `.claude`, WS resolved by walking up to `/Users/nguyenvanmanh/AI-Workspace`). The appended ledger text has 0 hits for the 5 literals (`rg` over the whole `progress.md`, no match).

## Đã thay đổi
- `progress.md`: one new entry. 10a, 10b, 10c, the P10 docs merge and AC-017..021 recorded with evidence. Phase status line has every phase on one line.
- `plan.md`: rows 10a, 10b, 10c (lines 22-24), status column only: `pending` to `done 2026-12-03 (progress.md 2026-12-03, reports/project-manager-261203-p10-reconcile.md)`. `diff` against a copy taken before the edit: 3 lines changed, nothing else. No attestation file exists (`<WS>/.claude/state/plan-attestations/` is absent), so nothing to re-attest.
- This report.
- Not touched: `PROJECT_STATUS.md`, phase files, src, tests, docs, requirements, roadmap, changelog (not requested).

## Đã kiểm chứng
Result: phases done 11/15 numbered (was 10/15; P10 added, with 10a, 10b, 10c). AC verified 23/42 (was 18; added AC-017, 018, 019, 020, 021).

| Sub-phase | Status | Evidence |
|---|---|---|
| 10a | done | Tester re-verify after fix round 1 (`tester-261127-t060-phase-10a-verify.md`): typecheck 0, lint 0, unit 1342, integration 150 + 1 skip, e2e 117, golden 3, `gate:release` 0. Re-review (`code-reviewer-261127-t060-phase-10a-review.md`): 0 Critical, risk low. `rg -n "rasters-unsupported" src` empty. `IPC_CONTRACT_VERSION = 4` read by me at `src/shared/ipc-contract.ts:10`. |
| 10b | done | Tester re-verify (`tester-261129-t060-phase-10b-reverify.md`): unit 1477, integration 157 + 1 skip, e2e 143 x2, golden 3, gate 0. Rounds 4-5 (dev report): e2e 3 x 148 rc 0, 0 `test.fail`. Final tree re-run in `tester-261130-t060-phase-10c-verify.md`: unit 1486, integration 160 + 1 skip, e2e 148, gate 0. Code re-review 0 Critical/High (risk medium, M1 = e2e hang, now T-061). UI recheck and confirm: 0 High, 0 Medium. |
| 10c | done | Dev fix rounds 1-3: golden 12 passed x2, identical min SSIM, gate 0. Tester: first run golden 10 x2 rc 0; round-1 re-verify golden 12 rc 0; Final mutation audit and Re-audit after fix round 3 (scratch copy, WS sha256 unchanged). Review: 0 Critical/High (risk medium, R1 closed in dev round 2). |

| AC | Decision | Report and test |
|---|---|---|
| AC-017 | verified | `tester-261130-t060-phase-10c-verify.md`: golden `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095` (20 frames, 0.992778), `test_golden_text_over_cut_boundary_frames_ssim_ge_095` (0.992878), `test_golden_text_only_inside_range_vs_no_text_export` (0.991830), `test_golden_vertical1080_text_ssim_ge_095` (0.996091). Caveat: golden covers white bold text only; colour and outline width rest on unit tests; M2 and F3b below. |
| AC-018 | verified | unit `test_srt_parse_100_cues_2_bad_returns_98_cues_and_2_line_warnings`, `test_srt_ms_to_us_is_exact_times_1000`; e2e `test_srt_import_100_cues_2_bad_shows_98_and_warns_lines`. Unit 1486 and e2e 148 rc 0 in the 10c tester run; 10a tester killed the ms x 100 mutants. |
| AC-019 | verified | e2e `test_cue_edit_text_and_shift_time_preview_shows_new_text_in_new_range_undo_restores`; e2e 148 rc 0; `tester-261129-t060-phase-10b-reverify.md` D5 start-shift mutants 9 of 10 killed (1 equivalent). |
| AC-020 | verified | unit `test_srt_serialize_then_parse_same_cues`; e2e `test_srt_export_then_reimport_same_cue_list`; same runs rc 0. |
| AC-021 | verified | golden `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095` (0.990397, cue width pinned per frame), `test_golden_burnin_plan_cuts_segment_at_frame_750`, `test_golden_burnin_off_export_has_no_subtitles` (export equals no-cue export, 0.991351); integration `cues_on_both_sides_of_a_segment_cut`. Tester re-audit after round 3 killed R6a, RCLOSED, RFLOOR. |

Each "verified" rests on a test that ran rc 0 in a tester report, not on the dev claim alone.

## Chưa kiểm chứng
- AC-030 with text: no measurement in any report; `export-time.spec.ts` has no text overlays. Moves to P14. AC-015 and AC-016 with 3 text layers also stay for P14.
- M2 outline scaling: survives the golden (preview and export share one rasterizer). Guarded by unit tests only (10b audit: 10 of 10 outline-scaling mutants killed; not re-run in 10c).
- Overlap rule ("latest start wins"): no golden has overlapping cues. Guarded by unit tests only: the REARLY mutant is killed by 4 unit tests (full unit run rc 1 on the mutant).
- F3b (Regular face silently replaced by Bold): survived the Final mutation audit; not re-run after fix round 3. Logged in T-059.
- 10c step 5 perf legs: dev single run (AC-030 58.125 s, AC-015 29.936 fps, AC-016 p95 32.0 ms); the tester did not re-run perf.
- Final-tree golden 12 x2 and `gate:release` after round 3 are developer output. The tester's own runs on that tree: scratch baseline 9 passed (re-audit) and the round-1 golden 12 passed.
- No code-reviewer pass on 10b rounds 4-5 or 10c rounds 2-3.
- Golden numbers hold on Apple M2 + VideoToolbox only; frame 250 margin 0.9937 against 0.99.

## Còn lại
- Next by dependency: P11, P12, P13; P14 after 10, 11, 12, 13.
- Tester: `perf:locked` rerun of the two 10c step-5 specs; T-057 (AC-008, AC-040 to 25/42).
- fullstack-developer: F3b upper-bound check; the T-059 additions from the P10 reviews.
- debugger: T-061 e2e hang.
- PM owns `PROJECT_STATUS.md`: T-060 row needs no change from me; its summary matches the reports (I checked golden SSIM values, test counts and the 10c close notes against them).
- Deviations: contract v3 to v4, SRT cap 20000, warnings cut at 200 (owner A); 10b toolbar 2 rows below about 1700 px (owner L8 = A); a third golden file `text-subtitle-pixels.ts`; `export-text-burn.spec.ts` under `tests/e2e/text/`.

## Unresolved questions
1. Should AC-017 and AC-021 count as verified while F3b survives and the golden uses white text only?
   - Khuyến nghị: yes, as recorded. The AC text (text in range, SSIM >= 0.95, burn-in on and off) is covered by named tests that ran rc 0; F3b is a low-priority look-and-feel gap, colour and outline are pinned by unit tests.
   - Hệ quả nếu chọn sai: if the owner reads AC-017 as "any colour and any weight in golden", the count drops to 21 of 42 until a coloured, non-bold golden case exists.
   - Độ tin cậy: trung bình.
2. Should the perf legs of 10c step 5 be rerun by the tester before P11 starts, given the dev run is the only evidence?
   - Khuyến nghị: no, fold them into the P14 text-variant measurement; the legs have no text, so a rerun adds little.
   - Hệ quả nếu chọn sai: if skipped and the numbers moved, a P10 regression of AC-015/016/030 would only show at P14.
   - Độ tin cậy: trung bình.
3. Should 10b rounds 4-5 and 10c rounds 2-3 get a code-reviewer pass before P14?
   - Khuyến nghị: yes, one short pass, optional for P11 and P12. The tester's mutation audits and the UI confirm cover behaviour, not code quality of those diffs.
   - Hệ quả nếu chọn sai: a Medium in `ExportDialog.tsx` or the golden helpers surfaces only later.
   - Độ tin cậy: trung bình.
4. Should phase files 10a, 10b, 10c keep their unticked checkboxes?
   - Khuyến nghị: yes now (progress-only on phase files); tick them in one pass with `PLAN_MD: edit+reattest` when the planners finish P11 and P12, as I proposed for rows 03-08 earlier.
   - Hệ quả nếu chọn sai: a reader of a phase file alone sees open boxes beside a done table row.
   - Độ tin cậy: cao.
