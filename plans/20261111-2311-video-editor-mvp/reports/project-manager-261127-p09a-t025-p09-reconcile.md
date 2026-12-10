# project-manager reconcile 2026-11-27: 09a (T-055), T-025, P09 (T-058)

Ledger entry: `plans/20261111-2311-video-editor-mvp/progress.md`, section "2026-11-27 14:30". Mode: progress-only. `plan.md`, phase files, `PROJECT_STATUS.md`, roadmap, changelog not touched (none requested). No suite, Electron, e2e or golden run by me. No git. `<WS>/.claude/state/plan-attestations/` does not exist (checked), so no hash to refresh. Drift-flag checklist read; the appended text has 0 hits for the 5 literals and no strikethrough or comment.

## Result
- Phases done 10/15 numbered (was 6/15). Added: 04, 05, 07, 09. 09a (extra sub-phase) done.
- AC verified 18/42 (was 17/42). Added: AC-010.
- Baseline note: the brief says 7/42 from the earlier P06/P07 reconcile; the latest ledger entry (P08, 2026-11-26 00:21) already stood at 17/42, so I counted from 17.

## Evidence mapping
### 09a (T-055) -> done
| Criterion | Evidence |
|---|---|
| S-1 graph unchanged | pin test green before and after refactor (dev report step 1); unit 1231 rc 0 in `tester-261126-t055-final-verify.md` |
| S-2 frame codes 20/20 | integration 139 + 1 skip rc 0 (same report), e2e 115 rc 0 |
| S-3 SSIM >= 0.95 | `still-frame.test.ts` 3/3 rc 0; min 0.99147 (1080p), 0.988917 (4K HEVC VFR); re-run 3x in `tester-261127-t025-m2-perf.md` |
| NFR-004 base case 1080p | closed by P09 step 7: min 0.991551 / 0.991731 |
| AC-015/016 no regression | 29.97 fps, seek p95 32.1 ms (final-verify); 29.95 / 32.2 ms (T-025) |
| No hook in release, children die on quit | `gate:release` rc 0; mutant (delete `installCancelOnQuit`) -> `still-quit-kills-decode.spec.ts` rc 1, repo rc 0 |
| Reviews | code-reviewer rounds 0, 1, 2 (round 2: risk low, 14/14 mutants red); security-auditor first audit + round-1 re-audit CLEAN. Round 2 (owner decision B) has no auditor pass; PM ruled none needed |

### T-025 (M2 16 GB, `perf:locked`, 3 runs per spec, all rc 0)
AC-008 proxy 8.98 s median (<= 30 s). AC-010 derived 1.07 s (<= 5 s). AC-040 drag p95 <= 18.3 ms (<= 100 ms). AC-015 29.95 fps median, 29.89 worst (floor 28.5, owner Q3). AC-016 p95 32.2 ms (<= 200 ms). AC-030 57.62 s median (<= 150 s).

### P09 (T-058) -> done, all 8 Success Criteria lines
`tester-261127-t058-verify.md` (full run) + `tester-261127-t058-fix1-verify.md` (after fix round 1): typecheck 0, lint 0, unit 1238, integration golden 8, golden 3 passed x2 (min SSIM 0.991551, 0.991731, 0.983918), e2e integration 2, gate rc 0, durations 14.0 / 11.4 / 6.3 s (<= 3 min), no `beto-golden-*` left. Reviews: `code-reviewer-261127-t058-phase-09-review.md` (M1-M3 + Lows), `code-reviewer-261127-t058-fix1-review.md` (closed, risk low, new Low N1-N3).

### P04 / P05 / P07 -> done
Each phase file's own criterion now names M2 16 GB (planner pass 2026-11-27). Only the perf leg kept them partial; T-025 measured it. T-045 was done 2026-11-24.

## AC decisions
| AC | Decision | Reason |
|---|---|---|
| AC-010 | verified | display + cache (P09 e2e rc 0), time 1.07 s (T-025), cache (integration). Per asset kind: PM ruled acceptable |
| AC-008 | partly met | proxy and CFR met; bin <= 2 s on the 60 s 4K clip not measured; source is a re-encode, not native iPhone HEVC (T-057) |
| AC-040 | partly met | drag met; open <= 3 s rests on a main-process unit test (23 ms), not first paint (T-057) |
| AC-015, AC-016 | partly met | no-text variant only; PM ruling 2026-11-27 keeps them open until 3-text at P14 |
| AC-030 | partly met | no 10 text / 50 cues (P14) |
| AC-031 | partly met | QuickTime by hand (P14) |
| AC-001 | partly met | vertical canvas test T-040 |
| AC-039, AC-034 | not reconciled | outside this run |

## Deviations
See ledger. Main points: contract v2 -> v3 (`media:stillFrame`); owner decision B (path bound only on stillFrame); P09 extra files `integration-helpers.ts`, `golden-codes.ts`; AC-010 per asset kind; `plan.md` rows 09/09a already read "done" before the ledger (PM edit), rows 03-08 still "pending".

## Blockers
None for any phase. Next by dependency: P10, P12 (P09 done), P11 (P07, P08 done), P13 (P02, P04 done).

## Open (none blocks a phase)
T-057, T-049 (before first user build), T-040, T-056, T-059, P10 brief items from 09a review, P14 measurements (3-text AC-015/016, AC-030 text/cues, AC-031 QuickTime, native HEVC clip), earlier P06/P08 items unchanged.

## Unresolved questions
1. Should AC-040 "open <= 3 s" count as verified on the main-process unit test (`test_projectService_open_200clips_le_1000ms`, 23 ms), as the 2026-11-15 entry read it?
   - Khuyến nghị: no, keep it open until T-057 measures open to first timeline paint (matches the PM's T-057 wording and the tester's Q3).
   - Hệ quả nếu chọn sai: if counted now, the end-to-end open (renderer load) has no evidence and could regress unseen; if held, the count stays 18 instead of 19 for a few days.
   - Độ tin cậy: trung bình.
2. Should AC-010 stay "verified" when a video clip's own audio draws no waveform (waveform only on audio assets, `TimelineItemView.tsx:63-67`)?
   - Khuyến nghị: yes, as PM ruled (medium); revisit only if the owner wants video-clip waveforms (a P05 change).
   - Hệ quả nếu chọn sai: if the owner reads AC-010 as "every imported video shows a waveform", AC-010 drops back to partly met and the count to 17.
   - Độ tin cậy: trung bình.
3. Should AC-008 be counted verified before T-057 and the native iPhone HEVC clip, given the 3.3x margin (8.98 s vs 30 s)?
   - Khuyến nghị: no; the bin <= 2 s leg on the 60 s 4K clip is unmeasured. Count it when T-057 passes; the native clip stays a P14 re-measure note.
   - Hệ quả nếu chọn sai: if counted now, one AC leg has no measurement; if held, 2 ACs (AC-008, AC-040) wait on one small P3 ticket.
   - Độ tin cậy: trung bình.
4. Should `plan.md` phase rows 03-08 and the checkboxes be updated (edit + re-attest), since rows 09 and 09a already read "done"?
   - Khuyến nghị: yes, in one pass with `PLAN_MD: edit+reattest` at the next reconcile; no attestation file exists, so there is no hash to refresh.
   - Hệ quả nếu chọn sai: `plan.md` shows 03-08 as pending beside P09 done; a reader of the table alone gets the wrong order.
   - Độ tin cậy: cao.
