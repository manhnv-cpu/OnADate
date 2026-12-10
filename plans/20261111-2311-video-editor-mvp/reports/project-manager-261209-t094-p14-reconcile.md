# T-094 reconcile phase 14 (14a-14h), 2026-12-09

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/` · no git, no test run by me. Counts are the testers' and developers' own. Ledger entry: `progress.md` (last entry, "T-094 reconcile").

## Verdict per sub-phase
| Sub | Verdict | Evidence (report: command, rc) | Missing |
|---|---|---|---|
| 14a | done | `fullstack-developer-261209-t077-phase-14a.md` (101 to 0 literals, RED shown); `code-reviewer-261209-t077-phase-14a-review.md` + fix round 1; `tester-261209-full-run-8-p14-final.md`: unit 1976 rc 0, e2e:locked 262 rc 0, golden 18 rc 0 | none |
| 14b | partial | `fullstack-developer-261209-t078-phase-14b.md`; UI-05 PASS run 7 and 8 | step 6 (transport `title` + shortcut) never done; `features/preview/locales/*` owned by no sub-phase; owner decision |
| 14c | done | `fullstack-developer-261209-t081-phase-14c.md`; `code-reviewer-261209-t081-t082-14c-14d-review.md`; UI-04 PASS (`toolbar-layout.spec.ts`, vi + en) | EN timeline bar at 1100 px not measured, T-093 running (not a UI-04 clause) |
| 14d | done | `fullstack-developer-261209-t082-phase-14d.md`; `ui-ux-designer-261209-t087-p14-ui-review.md`; fixes in T-089, re-review 0 Critical/High/Medium (`code-reviewer-261209-t089-ux-fix-round-review.md`); UI-06 PASS | none |
| 14e | done | `fullstack-developer-261209-t079-phase-14e.md`; `code-reviewer-261209-t078-t079-t080-14b-14e-14g-review.md`; UI-07/08 PASS | none |
| 14f | done | `fullstack-developer-261209-t083-phase-14f.md`; `code-reviewer-261209-t083-14f-rereview.md`; fix round 2; run 6 e2e 217/217, run 8 PASS (UI-09) | none |
| 14g | done | `fullstack-developer-261209-t080-phase-14g.md` + fix round 1; UI-10 PASS | StrictMode dev double effect untested (production e2e only, accepted) |
| 14h | partial | steps 1, 2, 3, 4, 5, 9 evidenced (below); step 8 code only; steps 6, 7 not started | see below |

14h steps:
- 1, 3: `fullstack-developer-261209-t085-phase-14h-steps1-3-settings-i18n.md`; review 0 Critical/High; T-089 re-review 0 Critical/High/Medium.
- 2: no `cache-manager.ts` edit. I read `src/main/media/media-ipc.ts:21-22`: `limitBytes: () => getSettingsSnapshot().cacheLimitBytes` and `wireCacheLimit(...onSettingsChanged...)`. Review M3 agrees. Test green on arrival; sensitivity from the dev's mutants on scratch copies (dev claim, not re-run by me).
- 4: run 8 `npm run perf:locked` rc 0, 11 passed. AC-015 29.90 fps (3 text overlays, `preview-playback.spec.ts:31`); AC-030 58.8 s vs 150 s (10 texts + 50 cues, `export-time.spec.ts:15-16`); AC-016 p95 31.8 ms; AC-040 p95 14.8-22.7 ms, open 200 clips 52.4 ms; AC-010 1.15 s; AC-008 9.41 s. Machine load 4-6.
- 5: AC-036 `fullstack-developer-261209-t090-ac036-export-wait.md`: long run rc 0, 2 passed, 710.6 s, export_wall_s 568.0, maxAbsOffsetFrames 0.90 (margin 0.1 frame). Golden 18/18 rc 0, min 0.951486 (limit 0.95). ipc-contract 14 pass, v4 (`tester-261209-t088-14h-step5-long-verification.md`).
- 9: run 8 all rc 0, `gate:release` rc 0, 0 hook hits, real-clips sha unchanged.
- 6 QuickTime: no report, no TEST_REPORT line.
- 7 usability: `ls testing/usability` rc 1 (directory absent). Kit not written.
- 8: `src/main/security/startup-switch-guard.ts`, `tests/unit/main/startup-switch-guard.test.ts` present; `code-reviewer-261209-t084-switch-guard-review.md` 0 Critical/High; M1/M2: S-02 not closed until the packaged check on a NEW build with marker files for `--gpu-launcher` / `--utility-cmd-prefix`.

AC: verified 35/42 (+AC-015, 016, 030, 039, 040). Partial: AC-008 (near-CFR source, owner Q9), AC-031 (QuickTime), AC-034, AC-035. Open: AC-038, AC-042. AC-039: `tests/e2e/security/web-preferences.spec.ts` exists and the whole e2e:locked is rc 0, but run 8 does not name it (run 7 does).
Known not-done, as briefed: owner drill (13b manual check, packaged switch check, S-02), Low 13 (toast overlap, Cmd+, shortcut; dev report "not started"), AC-008 on a VFR source, T-093.

## Đã thay đổi
- `progress.md`: appended entry (table, Phase status line with 14a-14h split, deviations, blockers, next). No pending-flag literals (`rg` rc 1 on the five literals).
- `phase-14-i18n-ux-polish-usability-perf.md` (the 14h file; name has no "14h"): step 2 rewritten (no `cache-manager.ts` edit, `media-ipc.ts:21-22`); removed `cache-manager.ts` from the Modify list (reviewer M3 asked for both); Requirements line re-pointed; Overview status "pending" to "partial" with reason; Todo list ticked per evidence, step 8 item added.
- `plan.md`: only the status cell of row 14 ("ready" to "partial", with sub-phase verdicts). No attestation directory/file exists under `.claude/state/`, so no re-attest.

## Đã kiểm chứng
- Read: checklist, plan-organization, plan.md, 14 index, 14h file, progress.md tail, PROJECT_STATUS rows 156, 235-255, tester runs 7 and 8, T-088, T-090, T-084 review, T-085 and T-089 reports, TEST_REPORT.md, `media-ipc.ts:19-23`.
- `ls testing/usability` rc 1; perf specs hold the 3-text and 10-text + 50-cue constants.
- Flag check: `rg` for the five checklist literals on progress.md and the 14h file after edit: 0 hits. No line was copied from a status row with a pending marker.

## Chưa kiểm chứng
- Any rc or count above beyond the reports (I ran nothing). Mutant claims are the developers'.
- Whether 14b step 6 was settled after T-078 (searched PROJECT_STATUS and the T-087/T-089 reports: no hit).
- `phase-14a..14g` files and `phase-14-ui-redesign-index.md` were not edited (not owned) and still say pending/ready; the index file-ownership table still lists `cache-manager.ts` under 14h.

## Còn lại
- T-093 spec (EN timeline bar). Owner: drill on a new build, 13b manual check, QuickTime, usability run, Q9.
- PM: refresh stale status lines in 14a-14g/index and plan.md rows 11a-13 (needs ownership), `PROJECT_STATUS.md` rows (PM owns).

## Unresolved questions
1. 14b step 6 (transport `title` with shortcut): add `features/preview/locales/*` to 14b/14h OWNED, or drop the step? Khuyến nghị: drop it from P14 and put it in backlog (T-087 and T-089 did not raise it as a problem). Hệ quả nếu chọn sai: 14b stays partial forever, or a late edit touches a file no phase owns. Độ tin cậy: 65%.
2. AC-008: accept the 9.41 s on the near-CFR source with a note, or require a genuinely VFR clip? Khuyến nghị: accept with the note now, and re-measure when the owner adds a VFR clip (Q8 GOP clip request already open). Hệ quả nếu chọn sai: a VFR import slower than 30 s goes unseen. Độ tin cậy: 70%.
3. Mark 14c done though the EN timeline bar is unmeasured? Khuyến nghị: yes, UI-04 text covers the toolbar; if T-093 fails, reopen 14c. Hệ quả nếu chọn sai: an EN wrap at 1100 px ships under a "done" label. Độ tin cậy: 75%.
4. Should I (or the planner) refresh "Status pending" in 14a-14g and the index, and plan.md rows 11a-13? Khuyến nghị: yes, one pass with a brief naming those files as owned; no attestation file exists, so no hash risk. Hệ quả nếu chọn sai: `rg "Status pending"` misleads the next reader (as the T-085 reviewer already noted for step 2). Độ tin cậy: 85%.
5. AC-039 count: accept run 8 full e2e rc 0 as covering `web-preferences.spec.ts`? Khuyến nghị: yes, run 7 named it; ask the tester to name it on the next run. Hệ quả nếu chọn sai: AC-039 reads verified without a named line (35 becomes 34). Độ tin cậy: 85%.

## Follow-up (PM rulings, 2026-12-09 14:50)
- Q3: `reports/fullstack-developer-261209-t093-en-timeline-controls-spec.md` (read): e2e:locked on `timeline-controls-layout.spec.ts` exit 0, 8 passed; EN one row at 1100/1280/1440 px. 14c done stands; T-093 removed from open items.
- Q5: AC-039 counted verified (35/42) from run 8 full e2e rc 0; note: spec not named, tester to name it next run.
- Q1: 14b step 6 marked "owner decision pending" (A/B on shortcut hints), not dropped. Q2: AC-008 stays owner Q9.
- Q4 done. Edited: `phase-14a..14g-*.md` (Status line + Todo ticks; 14b gets an unticked step-6 item; 14g keeps the T-071 `PROJECT_STATUS.md` item unticked, PM-owned), `phase-14-ui-redesign-index.md` (Overview status, new Status column, Todo ticks, `cache-manager.ts` removed from the 14h ownership row), `plan.md` rows 11a, 11b, 12a, 12b (done) and 13 ("13a done, 13b partial") from `reports/project-manager-261209-p11-p13-t065-reconcile.md` plus tester reports (counts read, not re-run); row 13c left pending (files absent per that report). `progress.md` follow-up entry appended.
- Check: `rg` for the five checklist literals on plan.md, progress.md, phase-14*.md: rc 1, 0 hits. Phase files stay under 15 KB (largest 14.4 KB index, 13.2 KB 14a). No attestation file exists, no re-attest.
- Not verified: Todo ticks in 14a-14g rest on each sub-phase dev report and run 8, not on per-item evidence; 14d/14e/14f items such as "hồi quy" are covered by run 8 full suite rc 0 only.
