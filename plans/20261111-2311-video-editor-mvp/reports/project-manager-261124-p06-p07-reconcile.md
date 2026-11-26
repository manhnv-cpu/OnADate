# project-manager: reconcile P06 (T-030) and P07 (T-031), 2026-11-24

Ledger entry: `progress.md`, "## 2026-11-24 · reconcile P06 (T-030) and P07 (T-031)" (appended, lines after 170). Owner decision B (`PROJECT_STATUS.md`, "Owner decisions (2026-11-24)") sets the outcome.

## Result
- P07 → `partial`. All tasks and criteria evidenced on M2 16 GB. Missing: the M1 8 GB run of AC-015/016 (T-025, before P09). Same treatment as P04, P05.
- P06 → `in_review`. All 6 todos and tests green; T-038 (hang at `tests/integration/media/media-harness.ts:60`) hit its AC-005 test twice and has no root cause yet.
- Phase line: `00 done · 01 done · 02 done · 03 done · 04 partial · 05 partial · 06 in_review · 07 partial · 08..14 pending`. Phases done 4/15.
- AC verified 7/42, unchanged. IDs added: none.

## Evidence mapping

### Final run: `reports/tester-261120-final-p06-p07-t032.md`
| Command | rc | Result |
|---|---|---|
| `npm run lint`, `npm run typecheck` | 0, 0 | clean |
| `npm run test:unit` | 0 | 915 passed |
| `npm run test:integration` run 1 | 1 | 79 passed, 2 failed `jobs did not finish in time` (relink 5-assets, import 4K HEVC VFR), 490 s each |
| same 2 tests alone | 0 | 4.4 s and 5.1 s |
| `npm run test:integration` re-run | 0 | 81 passed, 40.3 s |
| `npm run test:scripts` | 0 | 121 passed |
| `e2e:locked` (healthy env) x2 | 0, 0 | 107 passed each, names identical |
| relink + preview `--repeat-each=5` | 0 | 90 passed |
| `perf:locked` preview x3 | 0, 0, 0 | AC-015 and AC-016 thresholds met |
| `npm run gate:release` | 0 | "no test hooks" |
Tester verdict: `red` by its rule (2 flaky integration tests in run 1, unclassified, no git). 6 earlier red e2e/perf runs came from a machine fault (frozen audio clock, no camera) that cleared with no code change.

### P06 todos (phase-06 Todo List) vs reports
| Todo | Delivered | Evidence |
|---|---|---|
| relink-service (test first) | yes | dev report Summary; unit 16 tests RED (module missing) then green; `relink-service.test.ts` in unit 915 |
| IPC | yes | `relink-ipc.test.ts` (integration) in 81/81 |
| integration AC-005 | yes | `relink.test.ts:73` in 81/81; hung twice (T-038) |
| command + undo | yes | `relink-commands.test.ts` 9 tests, RED then green |
| dialog UI | yes | e2e RED on placeholder (4 failed), green with dialog |
| e2e AC-005/006 | yes | `relink.spec.ts` 4 tests, x5 = 20 passed |
Not delivered / different from the phase text: progress spinner (text "Đang tìm…" only); `match:false` never returned (error `FINGERPRINT_MISMATCH`); Undo does not re-flag missing (M6, owner Q1 → T-018); symlinks all skipped (owner Q2); picked folder single-use root (S-01); extra caps 50,000 folders / depth 32 / 120 s. No todo is undelivered.

### P07 todos vs reports
| Todo | Delivered | Evidence |
|---|---|---|
| clock | yes | `clock.test.ts`, RED (module missing) then green; unit 915 |
| video pool | yes | `video-pool.test.ts` |
| pass stubs | yes | exact signatures per dev report "Contract"; `passes-stub` tests |
| compositor + audio engine + engine | yes | 21 files in `src/renderer/preview-engine/` plus later modules; e2e 14/14 |
| preview panel + transport + hooks | yes | `transport.spec.ts` 6 tests; hooks `capturePreviewFrame`, `getPreviewStats`, `seekAndWait` |
| e2e frame code | yes | `test_preview_seek_shows_frame_code_of_target_frame` (150 ± 0), `upper_track_covers_lower`, `hidden_track_not_drawn` in `playback.spec.ts` |
| perf AC-015/016 | delivered for M2 only | spec exists, `perf:locked` exit 0 x3; Success Criterion needs M1 8 GB: not measured |

### AC
| AC | Status | Basis |
|---|---|---|
| AC-005 | test passes, not counted | integration + e2e pass in the final run; P06 not closed; T-038 |
| AC-006 | test passes, not counted | `test_relinkDialog_mismatch_requires_second_confirmation`, passes x5; P06 not closed |
| AC-015 (fps >= 28.5, dropped <= 5%) | met on M2, not verified | fps 29.972 / 29.969 / 29.953; drop 0.056 / 0.056 / 0.111%; decoder dropped 0 / 1 / 3 |
| AC-016 (seek p95 <= 200 ms) | met on M2, not verified | p95 32.1 / 31.9 / 32.7 ms; paused seeks only |
| AC-001 preview-canvas leg | open | no test asserts a vertical preview canvas for 9:16 (rg in `tests/e2e/preview`, `tests/unit/renderer/preview`, 2026-11-24); carried from the 2026-11-15 entry |

Count: previous 7 = AC-002, 003, 004, 009, 041, 007, 011. After P06 closes: +AC-005, AC-006 = 9. After the M1 run: +AC-015, AC-016 = 11. AC-039 and AC-034 still not reconciled.

### Review gaps (stated, not hidden)
- P07 fix rounds 2 (R-1 Medium, R-2, R-5) and 3 (frame counter) have no code-reviewer confirmation. R-1 is closed only by dev mutation logs and the tester e2e `test_preview_engine_recreated_on_the_same_canvas_after_dispose_gets_a_working_context` (107/107).
- P06 fix round 2 has no security-auditor pass; code-reviewer Re-review 1 mutated its items (queued cap, depth cap, device check, cache guard, backstop race).
- Closed this run: "P05 fix round 2 confirm" (Re-review 1 section, R1-1..R1-4) and "ruler scrub still depends on pointer capture" (scrub on window listeners, `transport.spec.ts:121`).

### T-038
`PROJECT_STATUS.md` row: IN_PROGRESS, debugger 2026-11-23. `reports/` holds no debugger report on it (only `debugger-261118-p07-ac015-frame-drops.md`). Hang data: 943 s (reviewer, 2026-11-17) and 490 s x2 (tester, 2026-11-20); tester suspects host sleep, not proven, real job-runner hang not excluded. 9 orphan `fake-ffmpeg --mode=hang-silent` processes still alive on the host.

## Not touched
`PROJECT_STATUS.md` (PM owns it), code, tests, docs, `plan.md`, phase files. Not a git repo; no git run. No roadmap or changelog: none requested. `docs/project-changelog.md` does not exist (docs-manager report says so). Plan files still read `pending` and unticked; no attestation directory exists.

## Unresolved questions
1. Should `PROJECT_STATUS.md` T-031 row keep the wording "DONE 2026-11-24, partial" while the ledger says phase `partial`?
   - Khuyến nghị: keep it (task-level DONE, phase-level partial, as for T-028 and P05), and add one line pointing at T-025 as the closing item.
   - Hệ quả nếu chọn sai: a reader sees DONE and assumes AC-015/016 are verified on M1 8 GB, then P09 starts without the perf run.
   - Độ tin cậy: cao.
2. Should P07 fix rounds 2 and 3 get a short code-reviewer confirm before P07 is called done?
   - Khuyến nghị: yes, one confirm-only pass (R-1, R-2, R-5, frame-counter semantics, the removed test `test_frameStats_a_slot_without_new_content_counts_as_dropped`), run with the T-025 M1 session.
   - Hệ quả nếu chọn sai: a Medium (R-1) and a stats rewrite stay closed on dev evidence only; a counter regression could again pass or fail by luck.
   - Độ tin cậy: trung bình.
3. Should the AC-001 preview-canvas leg get its own test (vertical canvas for a 9:16 project)?
   - Khuyến nghị: yes, small e2e or unit on the canvas size, assigned to fullstack-developer with T-033 or T-035 (P07 area); no phase file lists it.
   - Hệ quả nếu chọn sai: AC-001 stays "partly verified" to the end and may surface as a gap at P14.
   - Độ tin cậy: trung bình (I found no such test with rg; a test under another name is possible).
4. Is a security-auditor re-check of P06 fix round 2 needed before P06 closes?
   - Khuyến nghị: no new audit if the T-038 fix does not touch `relink-service.ts` or `relink-walk.ts`; if it does, one confirm-only pass.
   - Hệ quả nếu chọn sai: the hung-call backstop (a timer that frees the single-flight flag while a libuv thread may stay pinned) is unaudited; low impact (each search needs a fresh folder pick).
   - Độ tin cậy: trung bình.
5. Where should the tester's e2e test-name baseline live, since the scratchpad copy is temporary?
   - Khuyến nghị: tester copies `healthy/names-e2e-run1.txt` and `names-unit-final.txt` into `reports/test-name-baselines/` (the folder exists) at the next run.
   - Hệ quả nếu chọn sai: the next run again cannot diff e2e names.
   - Độ tin cậy: cao.
