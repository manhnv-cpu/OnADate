# project-manager 2026-11-15: reconcile P05 (T-028) and T-027

Ledger entry: `plans/20261111-2311-video-editor-mvp/progress.md`, entry "2026-11-15 22:59". This file holds the evidence map and open questions.

## Setup notes
- `WS` is `/Users/nguyenvanmanh/AI-Workspace` (holds `.claude/`). Checklist `documentation-drift-status-flag-checklist.md` and `plan-organization.md` read before editing.
- Brief: edit only `progress.md`. Not touched: `plan.md`, phase files, `PROJECT_STATUS.md`, `docs/`, code, tests. No git (not a git repo; no sha or diff stat exists).
- `progress.md` checked with `rg` for the five pending-marker literals of the drift checklist: 0 hits.
- No `src/`, `tests/`, `scripts/`, `.github/` or `package.json` file is newer than `tester-261115-full-run-p05-t027-final.md` (22:53). The green run covers the tree as it is.

## Đã thay đổi
- `progress.md`: appended one entry (Tasks, phase-05 Success criteria, P05 AC table, Phase status line, Deviations, Known limitations, Open follow-ups).
- Phase status line: `... 04 partial · 05 partial · 06 pending ...`. P05 is `partial`, not `done`: its own Success Criterion "p95 at most 100 ms on M1 8 GB" has no measurement on that machine. Same logic as P04. `PROJECT_STATUS.md` T-028 DONE stays valid at task level while T-025 tracks the perf leg.
- Superseded rows of the 13:22 follow-up table (T-027, `index.ts` / `ipc-dispatch.ts` logs, "no independent re-review of P03 round 3 and R7") are restated as closed inside the new entry. The older entry itself is untouched (append-only).

## Đã kiểm chứng
Tester final (`reports/tester-261115-full-run-p05-t027-final.md`): lint 0, typecheck 0, unit 773/773 (90 files), integration 52/52 (local-only, CI `if: false`), `test:scripts` 111/111, e2e 89/89 twice (0 flaky), timeline + `recent.spec.ts` `--repeat-each=20` 320/320, perf 2/2, prod build + `check:test-hooks` 0. The previous run (`-fix1`) was red for the `recent.spec.ts` locator flake; fixed with a forced-TMPDIR regression test (dev report: old locators fail it with `Expected: 0, Received: 1`).

Review: Re-review 1 has 0 Critical, 0 High, 1 Medium (R1-1), Lows R1-2..R1-7. H1, M1-M4, M5, L-a, L-d, `errorCode()` closed by mutation (reviewer ran typecheck, lint, unit 755, integration 52 himself). Confirm-only table: all P03 round 3, R7, T-024 L6 and P04 R1-01..R1-04 fixes turned red under a one-line mutation. This closes the evidence gap I recorded in the P03/P04 reconcile.

I read in the tree: `src/main/index.ts:29-30` and `src/main/ipc/ipc-dispatch.ts:18` now log `{ code: errorCode(...) }`; `rg 'Known places' docs/DEVELOPMENT_GUIDELINES.md` returns nothing; `IPC_CONTRACT_VERSION = 2` unchanged; test files named below exist.

### P05 AC to evidence
| AC | Status | Evidence |
|---|---|---|
| AC-007 | met for state; real-app key leg open | unit `test_timeline_50_edits_undo50_equals_initial_redo50_equals_final` (not red-first, dev says so); e2e Cmd+Z test uses CDP keys, bypasses native menu |
| AC-011 | met, edge-stick deviation | unit snap tests (1000 seeded), `snap-then-command-flush.test.ts` (300 seeded pairs, 2 mutants red), 3 e2e tests |
| AC-012 state | partly met | unit trim 15/10 frames + clamp; e2e trim handle. Export leg: P08 |
| AC-013 state | partly met | unit split `out1 == in2`, edge refusal; e2e key S. Export leg: P08 |
| AC-014 state | partly met | unit ripple A-B-C, no-ripple gap; e2e Delete. Export leg: P08 |
| AC-040 open at most 3 s | met | P03 unit open 200 clips, 23 ms |
| AC-040 drag at most 100 ms, M1 8 GB | not verified | perf spec exit 0, 2 passed; p95 on M2 16 GB: 0.3 / 1.6 / 13.9 ms (50 px/s), 0.3 / 2.2 / 16.4 ms (2 px/s) |

### T-027
L1, L2, L3, L5, L6, L7, L7b, M5, L-a, L-d, `errorCode()`, `recent.spec` flake: all done, evidence in the ledger. L6 revert-check red is in `tester-261115-full-run-p05-t027.md` step 4 (sha256 before and after equal).

## Chưa kiểm chứng
- AC-040 drag on M1 8 GB. M2 numbers are a hint (about 6x margin), not a result. "After frame" is rAF + `setTimeout 0`, not a compositor timestamp.
- Cmd+Z and Cmd+Shift+Z through the native macOS menu on the production build. Reviewer: about 50/50, dispatch order not verifiable from the package.
- Fix round 2 (`drag-session.ts`, rewritten `use-timeline-drag.ts`, trim lock): no reviewer or tester pass of its own. Evidence: dev revert-checks, `drag-session.test.ts` (12 tests), tester final (`drag-cancel.spec.ts`, timeline x20). Owner ruled no separate round.
- `job-runner.test.ts` flake: 20/20 idle runs pass; never run under CPU load, root cause unconfirmed.
- Why Chromium lost pointer capture mid-drag (about 2 of 120 dev runs). The clip drag no longer depends on it; ruler scrub still does.
- Thumbnail and waveform pixels with real derived files (P09). Drag from the real media bin `dragstart`.
- Scoped commands `test:unit -- tests/unit/renderer/timeline` and `test:e2e -- tests/e2e/timeline` were run alone by the dev, not by the tester; the tester ran the full suites.

## Còn lại
| Item | Owner | Closes with |
|---|---|---|
| AC-040 drag + T-025 media perf on M1 8 GB | tester | `npm run test:perf` exit 0 on that machine, numbers in a report |
| Manual Cmd+Z / Cmd+Shift+Z on production build | owner, then fullstack-developer (T-029) if it fails | owner's result note; if failed, app menu with custom Undo/Redo plus a test |
| T-029 `DEFAULT_SUBTITLE_STYLE` into `src/shared/project/` | fullstack-developer | one shared constant |
| R1-5, R1-6, R1-7 to T-018 | main session | T-018 row in `PROJECT_STATUS.md` does not list them (rg 2026-11-15); owner ruled them into T-018 |
| P08 rounds 1 us edges to a frame at export | planner / P08 developer | `phase-08-export-pipeline-core.md` has no such line (rg 2026-11-15); the todo lives only in `PROJECT_STATUS.md` |
| Split refusal returns INTERNAL until a typed edit-rejected throw | fullstack-developer (next store change) | `apply` returns `VALIDATION_ERROR`; pin test updated |
| Code-reviewer confirms fix round 2 at P07 | code-reviewer | short confirm in the P07 review |
| `job-runner.test.ts` flake under load | tester | run under CPU load; widen the `vi.waitFor` bound if red |
| Transition clean-up on delete (REF_MISSING today) | P12 | `deleteItemsCommand` wrapper, one undo step |
| Not done in P05: edge auto-scroll while dragging, multi-select, keyboard nudge | planner | scope decision |

Next phases: P06 (relink) and P07 (preview) are not started: no report for either in `reports/`. Neither depends on the M1 measurement.

Deviations (full list in the ledger): AC-011 edge-stick may be 1 us off grid; split sliver refusal is INTERNAL; whole-frame place and 1-frame trim floor; snap/ripple/zoom as panel controls; locks enforced in UI actions, not commands; `DEFAULT_SUBTITLE_STYLE` copy; `plan.md` and `phase-05-*.md` still read `pending`.

## Unresolved questions
1. Should P05 stay `partial` until the M1 8 GB run, given `PROJECT_STATUS.md` shows T-028 DONE?
   - Khuyến nghị: yes, keep `partial` in the ledger; treat P05 as done for dependency purposes (P06, P07) exactly as P04. Both flip together when T-025 runs.
   - Hệ quả nếu chọn sai: if flipped to done now, AC-040 reads as met on hardware that was never measured; if treated as blocking, P06/P07 wait for a device run with no code reason.
   - Độ tin cậy: cao.
2. Should the owner do the manual Cmd+Z check before P06/P07 start, or only before P13?
   - Khuyến nghị: now, it takes 30 seconds on a production build and decides whether T-029 needs the app menu; P07 adds playback keys that may share the same menu path.
   - Hệ quả nếu chọn sai: keyboard undo may do nothing in the real app while every automated test is green; discovering it at P13 packaging costs a menu plus rework of key handling.
   - Độ tin cậy: trung bình (reviewer put it at about 50/50).
3. Is a short code-reviewer confirm of fix round 2 worth a round before P07, instead of waiting for P07?
   - Khuyến nghị: no separate round; the owner already ruled so. The code is covered by 12 node tests, 16 mutants and 320 e2e repeats. Ask for the confirm when P07 reuses the pattern.
   - Hệ quả nếu chọn sai: a defect in the new drag session surfaces inside P07 scrub work and is harder to attribute.
   - Độ tin cậy: trung bình.
4. Who adds the P08 "round edge-stuck 1 us positions to a frame at export" line to the phase file, and the R1-5..R1-7 line to T-018?
   - Khuyến nghị: main session writes T-018 now (it owns `PROJECT_STATUS.md`); planner adds the P08 line with `PLAN_MD: edit+reattest` when P08 is briefed. Until then the ledger carries both.
   - Hệ quả nếu chọn sai: P08 developer never sees the rule and exports touching clips one frame apart; the Lows get lost.
   - Độ tin cậy: cao.
5. Is the `job-runner.test.ts` flake worth a loaded-machine probe before more phases add CPU-heavy tests?
   - Khuyến nghị: yes, one tester run with the full unit suite and a build in parallel; widen the `vi.waitFor` bound only if it reproduces.
   - Hệ quả nếu chọn sai: intermittent red in a gating CI job (unit and e2e gate; integration does not run).
   - Độ tin cậy: trung bình (1 failure seen, root cause not investigated).
