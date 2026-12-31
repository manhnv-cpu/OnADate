# project-manager report: FR batch 1 reconcile (2026-12-27)

Plan: `plans/20261215-0735-beto-studio-fr-batch-1/` · repo worktree `fr1-delivery` at origin/main `ba118cd` · ledger entry appended to `progress.md`.

## Evidence map (per phase, short; full rows in progress.md)
| Phase | Merge | Tester evidence | Review / security |
|---|---|---|---|
| 01 | #10 `85d2540` | none for P01 alone; covered by tester 261220 + 261225 (`tests/integration/cli` 57 passed, unit, `beto-cli.test.mjs` 7; exit 0) | code-reviewer 0 Critical |
| 02 | #12 `5f71881` | 261220 (85d2540+tree) and 261225 (6f34afd): every suite exit 0; golden CLI spec 5 passed | code-reviewer 0 Critical; security MERGE_WITH_FOLLOWUP, S-01/S-03 fixed, S-02 to T-124 |
| 03 | #9 `a28172d` | none for P03 alone; dev quotes exit 0 for each suite; P04 tester full e2e 272 / golden 22 / integration 232 re-verify (exit 0) | code-reviewer 0 Critical |
| 04 | #11 `3866eb5` | 261217: all suites exit 0; perf image 6.152 s, 509 MB | code-reviewer 0 Critical; security MERGE_WITH_FOLLOWUP, only R-01 Low open |
| 05 | #15 `ba118cd` | 261222 (aa54da8+tree): all suites exit 0; golden min SSIM 0.983208 | code-reviewer 0 Critical, M1/M2 fixed |

All five phases `done`. AC: 17/19 as written, 2 under rulings.

## Recommended PROJECT_STATUS.md row changes (PM owns the file; I did not edit it)
- T-109: `IN_PROGRESS` to `DONE 2026-12-27` (P01 #10 `85d2540`, P02 #12 `5f71881`). Evidence: tester 261220 and 261225 full suites exit 0, golden CLI spec 5 passed, security-auditor MERGE_WITH_FOLLOWUP with S-01/S-03 closed. Follow-ups listed: T-122..T-126, T-130, T-123.
- T-110: `IN_PROGRESS` to `DONE 2026-12-17` (P03 #9 `a28172d`). Schema 1 to 2, IPC v4 to v5. Evidence: dev exit codes + tester 261217 full runs.
- T-111: `PLANNED` to `DONE 2026-12-27` (P04 #11 `3866eb5`, P05 #15 `ba118cd`). Note in the row: HEIC off (owner), A5-5 bound `dropped <= 4` on video-image-video, golden frames 84/85 unsampled, R-01 accepted; follow-ups T-120, T-121, T-127, T-128, T-129. Keep "main e2e on ba118cd: rerun pending" in the row until the rerun is green.
- Because T-112 depends on T-110 and T-111, its `READY` note may now be updated by the PM.

## Not done (by brief)
- `plan.md`: untouched. Its phase table still says `pending` for all five phases (stale). No attestation file exists (`<WS>/.claude/state/plan-attestations/` absent), so a status-column edit would not cause drift. Brief did not say `PLAN_MD: edit+reattest`; say so if you want the column set to `done`.
- Roadmap / changelog: not present (`docs/` holds API_CONTRACT, ARCHITECTURE_DECISIONS, DEVELOPMENT_GUIDELINES, SYSTEM_ARCHITECTURE, TECHNICAL_DESIGN, design-guidelines; no `CHANGELOG.md` or roadmap at root). Not created. The changelog table inside `docs/API_CONTRACT.md` belongs to docs-manager.
- Did not run tests. Did not touch src, tests, docs, database, PROJECT_STATUS.md. No commit.

## Unresolved questions
1. Is the e2e flake on `ba118cd` (toast hover, self-hosted runner) the only red? Khuyến nghị: rerun the CI job; if it fails again, run tester on `ba118cd` and classify new vs pre-existing before flipping T-111 to DONE. Hệ quả nếu chọn sai: a real P05 + CLI merge interaction (main merge `9b5d7c5` was not retested by tester) is marked done unverified. Độ tin cậy: trung bình.
2. P01 and P03 have no tester report of their own. Is the indirect coverage enough for the record? Khuyến nghị: accept (both are re-exercised in later full green tester runs). Hệ quả nếu chọn sai: an auditor finds no independent run at the P01/P03 tips; fixing means a retroactive run on old commits with little value. Độ tin cậy: trung bình-cao.
3. A5-5 asked `dropped === 0`; accepted bound is `<= 4` for video-image-video. Should the plan AC text be amended? Khuyến nghị: no, keep the AC and the deviation line (plan files are hashed and SU rules forbid silent re-plan); T-128 closes the gap. Hệ quả nếu chọn sai: if the AC is loosened, the T-128 fix loses its target. Độ tin cậy: cao.
4. Set `plan.md` status column to `done`? Khuyến nghị: yes, with `PLAN_MD: edit+reattest` (no attestation file exists, so only the column changes). Hệ quả nếu chọn sai: `/avatar:implement` reads `progress.md` anyway, but a reader of plan.md sees `pending` for shipped phases. Độ tin cậy: cao.
