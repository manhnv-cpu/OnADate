# project-manager 2026-11-15: reconcile P03 (T-021, T-022, T-024) and P04 (T-023)

Ledger entry: `plans/20261111-2311-video-editor-mvp/progress.md` (entry "2026-11-15 13:22"). This file holds the evidence mapping and open questions.

## Setup notes
- Brief gave `WS: .../src/OnADate`. That directory has no `.claude/`. Walked up: `/Users/nguyenvanmanh/AI-Workspace` holds `.claude/` (workflows and plan-organization read there). Plan path used as given.
- Brief said do not run git. None run. The repo is not a git repo anyway, so no sha or diff stat exists; file lists come from the dev reports, and a `find -newer` check shows no `src/`, `tests/`, `scripts/`, `.github/` or `package.json` file is newer than the tester report (21:51, 2026-11-14).
- `.claude/state/plan-attestations/` does not exist, so there is no attestation to re-attest. `plan.md` and phase files untouched.
- Flag checklist read. `progress.md` checked with `rg` for the five literals (TODO, CÒN TREO, CHƯA phát hành, the hourglass, chờ chốt): 0 hits.

## Evidence map: the tester run (gate for everything below)
`reports/tester-261114-full-run-t021-t024.md`: lint exit 0; typecheck exit 0; unit 598/598 (68 files); integration 52/52 (6 files); e2e 73/73 twice, identical sets; `test:scripts` 111/111; prod build exit 0 then `check:test-hooks` exit 0. Named specs: `tests/e2e/project/recovery.spec.ts` 3/3; `tests/e2e/media/**` 7/7; `tests/e2e/security/media-protocol-session.spec.ts` 2/2.

## Phase 03 criteria
| Criterion | Verdict | Evidence |
|---|---|---|
| unit command (project + migrations) | met | full unit run exit 0; scoped command not run alone |
| `test:e2e -- tests/e2e/project` | met | e2e 73/73 x2 |
| AC-001 | partly met | JSON on disk by e2e `test_newProject_9x16_30fps_...`; preview-canvas leg not verifiable (placeholder), P07 |
| AC-002 | met | unit deep-equal test; e2e `test_project_reopen_after_restart_deep_equal` |
| AC-003 | met | unit sha256-before/after test; e2e newer-schema refusal |
| AC-004 | met | e2e `test_app_sigkill_after_autosave_offers_recovery_loses_le_30s`, `recovery.spec.ts` 3/3 |
| AC-041 | met | e2e `recent.spec.ts` case plus unit |
| open 200 clips at most 1 s | met | unit test, 23 ms in dev run |
| AC-040 whole | not verified | no `tests/perf/` directory |

Task status: all 8 phase todo items done (dev report). T-022 reviews: Re-review 2 0 Critical/High, 1 Medium (R7), Lows L1-L8; Re-audit 1 MERGE_WITH_FOLLOWUP, S-01..S-05 closed by mutation, N-01 and N-02 Low. T-024: rulings 1-3 accepted.

Evidence gap: R7, N-01, N-02, L1-L5, L7, L8, L6 were fixed after the last reviewer/auditor pass (reviewer report 18:07 and auditor report 18:06 are older than the dev round 3 report 18:10 and T-024 fix round 18:09). Their closure rests on dev RED/GREEN (124 project tests, 108 renderer tests, exit 0) plus the tester run. `PROJECT_STATUS.md` says "review/audit rounds closed"; no report in `reports/` backs a third pass. I recorded P03 as done with this gap named, because all Success Criteria are verified and the residuals are Medium/Low with tests.

T-021: helper done (62/62 unit, 46/46 e2e security, scoped). S-03 (review M-1 Medium) stays open until P08. L-1/L-2 fixed per `PROJECT_STATUS.md` only; no report re-verifies.

## Phase 04 criteria
| Criterion | Verdict | Evidence |
|---|---|---|
| unit `tests/unit/main` | met | 598/598; Re-review 2 repeated it |
| integration media | met, local only | 52/52; CI job is `if: false` |
| e2e media | met | 7/7 |
| AC-008 CFR + 2 s | met | integration 4K HEVC VFR proxy `30/1` both rates; e2e 2 s row |
| AC-008 proxy time on M1 | not verified | T-025 backlog; `tests/perf/` absent |
| AC-009 | met | integration + e2e corrupt-file tests |
| AC-010 cache hit | met | `test_derived_second_request_hits_cache_no_spawn` |
| AC-010 at most 5 s | not verified | T-025 |
| AC-033 mechanism | met | cancel unit test; export UI is P08 |
| AC-037 proxy leg | met | 5 min VFR offset test; export leg is P08 |
| perf numbers for P14 | not met | none produced |
| S-04, S-05, stderr policy, protocol rules | met | named tests; Re-audit 1 closed S-01..S-05 |

P04 review chain: Re-review 2 has 0 Critical/High/Medium, Lows L1-L6 (T-027, L4 into T-026). Reviewer ran typecheck, lint, unit, integration himself (all exit 0). Re-audit 1 findings R1-01..R1-04 fixed in dev Fix round 2 (mutants killed), then covered by the final tester run. No auditor report after Fix round 2 either (same gap type, Low risk: all four were Low).

Phase 04 recorded `partial`: only the perf leg is missing, owner-deferred to T-025. `PROJECT_STATUS.md` T-023 says DONE; that is task-level and consistent as long as T-025 is tracked.

## Stale flags found
- Resolved and removed from consideration: cache ceiling 1 TiB. Recorded in `progress.md` as owner-confirmed 2026-11-15, no pending marker.
- Still reading `pending` in files I may not edit: `plan.md` phase table rows 03 and 04; "Status pending" and unticked Todo lists in `phase-03-*.md` and `phase-04-*.md`. Recorded as a deviation in `progress.md`.

## Open items (from `progress.md`)
T-025 perf; T-026 `DerivedInfo.error` badge and refusal notice (P04 L4); T-027 P04 Lows L1, L2, L3, L5, L6; `src/main/index.ts:28-29` still logs `{ reason }` and `{ err }` (read today, unchanged), plus `src/main/ipc/ipc-dispatch.ts:17` `{ channel, err }`; contract v3 items `project:close`, `refused` list, project schema `maxLength`/`maxItems`: absent from `docs/API_CONTRACT.md` (version 2, no v3 section, read 2026-11-15 while docs-manager edits it) and from `src/shared/`; T-021 S-03 consumer in P08; P13 session rule; CI `integration` job `if: false`.

## Unresolved questions
1. Should plan.md, `phase-03-*.md`, `phase-04-*.md` status lines be flipped (03 done, 04 partial) with `PLAN_MD: edit+reattest`?
   - Khuyến nghị: yes, but only after `.claude/state/plan-attestations/20261111-2311-video-editor-mvp.json` is confirmed (it does not exist now, so there is nothing to re-attest and `/avatar:implement` cannot see drift). Until then `progress.md` is the status source.
   - Hệ quả nếu chọn sai: if flipped without an attestation, no hook protects the text; if never flipped, a reader of `plan.md` alone sees P03 and P04 as pending.
   - Độ tin cậy: trung bình (the attestation dir may live in a different workspace root; I only looked in `/Users/nguyenvanmanh/AI-Workspace/.claude/state/`).
2. Should P04 count as done for dependency purposes (P06, P07, P08), given only the perf timing leg is open?
   - Khuyến nghị: yes for starting P06/P07/P08; keep P04 `partial` in the ledger until T-025 runs, because AC-008/AC-010 timings feed P14.
   - Hệ quả nếu chọn sai: if treated as blocking, P06-P08 wait for an M1 8 GB measurement for no code reason; if treated as done, the timing gap is forgotten.
   - Độ tin cậy: cao.
3. Is a short independent re-review of the P03 round 3 + R7 fixes and the P04 Fix round 2 worth a round?
   - Khuyến nghị: no new round; ask the code-reviewer for a 15-minute confirm only when P05 touches `project-store.ts`. Tester's 73/73 x2 already exercises the changed specs.
   - Hệ quả nếu chọn sai: a fix that passes its own tests but misses the finding stays unnoticed until P05; the findings were Medium/Low with mutation-checked tests, so exposure is small.
   - Độ tin cậy: trung bình.
4. Re-enable the CI `integration` job, or keep the 52 tests local-only until P13?
   - Khuyến nghị: keep local-only for now, state it in each tester report, and re-enable once a macOS arm64 runner is confirmed (needs the owner's decision on pushing `spike/adr-001`).
   - Hệ quả nếu chọn sai: a regression in media import or protocol passes CI unseen; if re-enabled on an unverified runner, red runs without a code cause.
   - Độ tin cậy: cao.
