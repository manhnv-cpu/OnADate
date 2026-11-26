# P08 reconcile (T-046) · project-manager · 2026-11-26

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/` · ledger entry appended to `progress.md` ("2026-11-26 00:21 · close P08").
WS: `/Users/nguyenvanmanh/AI-Workspace` (the brief named OnADate, which has no `.claude/`; walked up). No git used, as briefed. `plan.md` and phase files untouched (progress-only); no `plan-attestations` directory exists.

## Result
- Phase 08: partial/pending → done. Phases done 6/15 (was 5/15).
- AC verified 17/42 (was 9): added AC-012, 013, 014, 029, 032, 033, 036, 037.
- Held, not counted (differs from the brief's list): AC-030 and AC-031.

## Evidence mapping
All run evidence is in `reports/tester-261124-t046-p08-verify.md`: typecheck, lint, test:scripts (130), integration and gate:release all rc 0; unit x3 1144/1144; e2e:locked 112; perf export-time 58.011 s, export-100-clips 62.143 s / 361 MB, preview-playback no regression. AC-036 re-run on final code (section "AC-036 re-run (2026-11-25)"): `BETO_LONG=1 ... av-sync.test.ts` rc 0, 2 passed, 0 skipped, 667.5 s; `find src -newermt "2026-11-25 18:58"` empty; gate:release rc 0 after.
Review: code-reviewer Re-review, 0 Critical, risk low, H-1/M-1/M-2/L-1..L-6 closed. Security: Re-audit MERGE_WITH_FOLLOWUP, S-01..S-04 closed, 0 Critical/High/Medium. Docs: `reports/docs-manager-261125-post-p08-docs.md`.

| AC | Test (tester AC map) | Counted |
|---|---|---|
| AC-012 | `test_export_trim_head15_tail10_first_last_frame_codes_exact` | yes |
| AC-013 | `test_export_split_at_playhead_codes_strictly_consecutive_no_dup_no_gap` | yes |
| AC-014 | `test_export_ripple_delete_B_no_black_frame_between_A_and_C` | yes |
| AC-029 | `test_export_three_presets_ffprobe_h264_aac_size_fps_cfr_mp4` x3 | yes |
| AC-030 | `test_perf_export_5min_1080p30_2tracks_le_150s`, 58.011 s on M2 | no: M1 8 GB run open (plan: T-025/P14); AC text has 10 text layers and 50 cues, P10 not built, project is 30+10 coded clips |
| AC-031 | `test_export_quality_high_avg_bitrate_gt_low` | no: AC also requires QuickTime playback, manual check kept in P14 |
| AC-032 | e2e `test_export_progress_ge_1_per_s_cancel_at_50pct_stops_le_2s_no_part_no_segment_files` + integration cancel test | yes |
| AC-033 | e2e `test_export_ffmpeg_sigkill_shows_FFMPEG_CRASHED_ui_responsive_project_unchanged_can_reexport` + integration sigkill test | yes |
| AC-036 | `test_export_60min_beepflash_av_offset_le_1_frame`, run with `BETO_LONG=1`, rc 0 | yes |
| AC-037 | `test_export_vfr_5min_av_offset_le_1_frame_output_cfr` (synthetic VFR, 11 seams) | yes; real phone clip is a P14 extra by PM ruling Q3 |

Reason for holding AC-030/031: this ledger already held AC-015/016 as "not verified" while only the M2 leg passed. Same rule applied. The P08 phase Success Criteria say "AC-030 (M2; M1 in T-025/P14)", so the phase is done either way.

## Deviations
Recorded in the ledger entry: segment frame-count check added; `cache:clear` no longer touches export-tmp; `startup-sweep.spec.ts` outside OWNED; caps only in `compileExport`; `QUALITY_MAP` provisional; AC-030 measured on the coded fixture; additive `logCode()`. Plan files still read `pending`, not edited.

## Open follow-ups (full table in progress.md)
T-047 (quadratic overlap check), T-048 (P04 log codes), T-049 (single-instance lock, before the first user build), T-050 (test titles + baselines), T-051 (API_CONTRACT reason list, before P09). P14: 200 clips, real phone VFR clip, 64 x 4K inputs, QuickTime, quit-cancel manual, M1 for AC-030, `QUALITY_MAP`. Also: `measureAvOffsetFrames` move, auditor hardening note (symlink at export-tmp, no ticket), no auditor re-check of fix round 3, no reviewer pass on fix round 2 (dev report only).

Not done by me: `PROJECT_STATUS.md`, roadmap, changelog (not requested; docs-manager flagged a changelog row gap for the PM to handle).

## Unresolved questions
1. Count AC-030 as verified on M2 alone (plan Success Criteria wording) or hold until M1 and P10?
   - Khuyến nghị: hold (as recorded); it flips to 18/42 the moment the owner accepts the M2 reading.
   - Hệ quả nếu chọn sai: counting early hides the M1 run and the text/cue legs; holding too long only understates progress by one AC.
   - Độ tin cậy: medium-high.
2. Should fix round 3 (`cache-manager.ts`, R-02) get a security-auditor re-check?
   - Khuyến nghị: no separate pass; the change deletes code and a RED-then-green test plus the full tester run cover it. Re-check only if `cache-manager.ts` changes again.
   - Hệ quả nếu chọn sai: a missed regression in `cache:clear` vs a starting export (Low severity).
   - Độ tin cậy: medium-high.
3. Is a ticket wanted for the auditor's symlink hardening note (`lstat` on `export-tmp`)?
   - Khuyến nghị: fold into T-049.
   - Hệ quả nếu chọn sai: needs same-uid write access to the cache dir, so impact is low; unticketed it can be forgotten.
   - Độ tin cậy: medium.
4. `reports/test-name-baselines/unit-names-261126.txt` (1144 lines) and `e2e-names-261126.txt` exist, but no tester report for the refresh was read. Treat T-050's baseline refresh as done?
   - Khuyến nghị: no, until the tester report is in `reports/`.
   - Hệ quả nếu chọn sai: P09 would compare against an unverified baseline.
   - Độ tin cậy: high.
