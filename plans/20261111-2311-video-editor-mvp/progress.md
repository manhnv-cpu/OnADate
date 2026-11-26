# Progress ledger — plan 20261111-2311-video-editor-mvp

Append-only, newest entry last. Not hashed by the plan hooks. Evidence rule: a status changes only with a report path plus a command and exit code (or a named test). Paths below are relative to `plans/20261111-2311-video-editor-mvp/` unless they start with `src/`, `docs/`, `tests/` or `.github/`.

## 2026-11-15 13:22 · reconcile P03 (T-021, T-022, T-024) and P04 (T-023)

Evidence base. `reports/tester-261114-full-run-t021-t024.md` (21:51, 2026-11-14), full run on the current tree: `npm run lint` exit 0; `npm run typecheck` exit 0; `npm run test:unit` exit 0, 68 files, 598 passed; `npm run test:integration` exit 0, 6 files, 52 passed; e2e (`playwright test tests/e2e --project=e2e`) exit 0, 73 passed, run twice with the same 73 passing; `npm run test:scripts` exit 0, 111 passed; `rm -rf out && npm run build` exit 0, then `npm run check:test-hooks` exit 0. No file under `src/`, `tests/`, `scripts/`, `.github/` or `package.json` is newer than that report (checked with `find -newer` on 2026-11-15), so the run covers the tree as it is now.

### Tasks
| Phase | Task | Status | Evidence |
|---|---|---|---|
| 03 | atomic write, migrations, open/save + asset resolve, autosave/recovery, settings/recent, IPC, UI (start/new/recovery/close guard), e2e (8 phase todo items) | done | `reports/fullstack-developer-261114-p03-project-persistence.md` (Summary: all 8 done; RED then GREEN per file); tester run above covers the unit and e2e specs |
| 03 | T-022 review and audit rounds | done | `reports/code-reviewer-261114-p03-project-persistence.md` Re-review 2: 0 Critical, 0 High, 1 Medium (R7), Lows L1-L8; `reports/security-auditor-261114-p03-project-persistence.md` Re-audit 1: MERGE_WITH_FOLLOWUP, S-01..S-05 closed by mutation, 2 new Lows (N-01, N-02) |
| 03 | R7 (Medium) plus N-01, N-02, L1-L5, L7, L8 fixes | done, with a gap in review | fix round 3 in the P03 dev report: `npx vitest run tests/unit/main/project` exit 0, 124 passed; `reports/fullstack-developer-261114-t024-store-cursor-derived-store.md` Fix round 1: `npx vitest run tests/unit/renderer` exit 0, 108 passed. Tester run covers both (`recent-round3.test.ts` 5 passed; `tests/e2e/project/recovery.spec.ts` 3/3 both runs). No reviewer or auditor report after these fixes exists in `reports/` (last P03 review/audit report is older than the dev round 3 report). Closure rests on dev RED/GREEN plus the tester run |
| 03 | T-024 store cursor, `markSaved(path, cursor)`, derived-store M8 | done | T-024 dev report; Re-review 2 "T-024 judged": rulings 1-3 accepted; unit 108 renderer tests exit 0; tester run above |
| 03 | T-021 path-guard identity (`dev:ino`) | done for the helper; S-03 consumer open | `reports/code-reviewer-261114-t021-path-guard-identity.md`: 0 Critical, unit 62/62 and e2e security 46/46 (scoped), M-1 Medium kept open until P08 calls `isInputIdentity` at `export:start` and before the `.part` rename (`phase-08-security-requirements.md:20,65`). L-1, L-2 reported fixed in `PROJECT_STATUS.md` T-021 row; no report re-verifies them |
| 04 | progress parser, job runner, fingerprint/probe, derived args, cache LRU, import service + IPC + protocol, integration, media bin UI, e2e | done | `reports/fullstack-developer-261114-p04-media-jobs-cache.md` (Summary and Fix round 2: 598 unit, 52 integration, 73 e2e, all exit 0); `reports/code-reviewer-261114-p04-media-jobs-cache.md` Re-review 2: 0 Critical, 0 High, 0 Medium, Lows L1-L6, ran `npm run typecheck`, `npm run lint` (exit 0), unit 598/598 and integration 52/52 himself; `reports/security-auditor-261114-p04-media-jobs-cache.md` Re-audit 1: MERGE_WITH_FOLLOWUP, S-01..S-05 closed, S-06 partly (R1-01..R1-04 then fixed in dev Fix round 2 with mutation checks); tester run above |
| 04 | perf step 11 `tests/perf/media-derived.spec.ts` | not started | `tests/perf/` does not exist (checked 2026-11-15). Owner moved it to T-025 (`PROJECT_STATUS.md`, decisions 2026-11-14) |

### Success criteria
| Phase | Criterion | Status | Evidence |
|---|---|---|---|
| 03 | `test:unit -- tests/unit/main/project tests/unit/shared/project-migrations.test.ts` PASS | met | covered by full `npm run test:unit` exit 0, 598 passed (tester); scoped command not run alone by the tester |
| 03 | `test:e2e -- tests/e2e/project` PASS | met | e2e 73/73 twice, exit 0 (tester); `recovery.spec.ts` 3/3 listed by name |
| 03 | AC-001 new 9:16 30 fps project saved with the right shape | partly met | e2e `test_newProject_9x16_30fps_saved_json_has_schemaVersion1_1080x1920_fps30` reads the JSON on disk (P03 dev report). The preview-canvas check (`width < height`) is not verifiable: `features/preview` is a placeholder. Open until P07 |
| 03 | AC-002 save then open deep-equal | met | unit `test_projectService_save_then_open_10clips_3text_20cues_2transitions_deep_equal`; e2e `test_project_reopen_after_restart_deep_equal` |
| 03 | AC-003 newer schema never written | met | unit `..._file_bytes_unchanged` (sha256 before and after) and `..._save_over_a_newer_schema_file_is_refused_bytes_unchanged`; e2e `test_project_open_newer_schema_is_refused_and_gets_no_write_grant` |
| 03 | AC-004 SIGKILL after autosave offers recovery, loses at most 30 s | met | e2e `test_app_sigkill_after_autosave_offers_recovery_loses_le_30s` (tester: `recovery.spec.ts` 3/3, both runs) |
| 03 | AC-041 deleted recent entry marked and removable | met | e2e `test_recentScreen_3_projects_one_deleted_marked_not_found_and_removable`; unit `test_recent_list_marks_deleted_file_exists_false` |
| 03 | open 200 clips in main at most 1 s (AC-040, open part) | met | unit `test_projectService_open_200clips_le_1000ms`, 23 ms in the dev run; passes in the tester's unit run |
| 03 | AC-040 as a whole (`tests/perf/project-scale.spec.ts`) | not verified | no perf spec exists; owned by P05 and P14 |
| 04 | `test:unit -- tests/unit/main` PASS | met | unit 598/598 exit 0 (tester; Re-review 2 repeated it) |
| 04 | `test:integration -- tests/integration/media` PASS | met, local only | 52/52 exit 0 (tester; Re-review 2). Known limitation below: CI does not run it |
| 04 | `test:e2e -- tests/e2e/media` PASS | met | tester: `tests/e2e/media/**` 7/7 (cache-limit-setting, import x4, quit-kills-children, quit-with-jobs), both runs |
| 04 | AC-008 proxy is CFR at project fps and the asset shows in the bin within 2 s | met for CFR and 2 s | integration `test_mediaImport_4k_hevc_vfr_proxy_is_cfr_at_project_fps` (`r_frame_rate == avg_frame_rate == 30/1`, h264); e2e `test_mediaBin_import_shows_asset_le_2s_with_progress` |
| 04 | AC-008 proxy time on M1 8 GB (`test:perf`) | not verified | not measured (T-025). Spike threshold quoted by the dev: 4K 60 s proxy at most 21 s; that is a target, not a result |
| 04 | AC-009 corrupt or non-media files fail individually | met | integration `test_mediaImport_corrupt_and_not_media_fail_individually_others_succeed`; e2e `test_mediaBin_import_corrupt_file_shows_error_app_responsive` |
| 04 | AC-010 second open reads the cache, no spawn | met for the cache part | integration `test_derived_second_request_hits_cache_no_spawn` |
| 04 | AC-010 thumbnails and waveform ready within 5 s | not verified | not measured (T-025) |
| 04 | AC-033 cancel mechanism (SIGTERM, 2 s, SIGKILL, `.part` deleted) | met for the mechanism | unit `test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted`; export UI part belongs to P08 |
| 04 | AC-037 proxy leg (A/V offset at most 1 frame, 5 min VFR) | met for the proxy leg | integration `test_proxy_vfr_5min_av_offset_le_1_frame` (about 10 ms on a sample run); export leg belongs to P08 |
| 04 | perf numbers recorded for P14 | not met | none produced; T-025 |
| 04 | S-04 timeout, S-05 ffconcat-as-mp4, stderr policy, beto-media rules | met | named tests in the P04 dev report "Phase-04 success criteria -> evidence"; Re-audit 1 closed S-01..S-05 by mutation |

AC coverage in this scope (42 AC in the plan): verified AC-002, AC-003, AC-004, AC-009, AC-041 (5). Partly verified, a named leg still open: AC-001, AC-008, AC-010, AC-033, AC-037, AC-040. AC-039 (P01) and AC-034 (P02) were not reconciled in this run.

Phase status: 00 done · 01 done · 02 done · 03 done · 04 partial · 05 pending · 06 pending · 07 pending · 08 pending · 09 pending · 10 pending · 11 pending · 12 pending · 13 pending · 14 pending

Phase 04 stays `partial` for one reason only: the phase's own criterion "perf numbers recorded" and the AC-008 and AC-010 timing legs have no measurement. The owner deferred the perf spec to T-025 (`PROJECT_STATUS.md`, 2026-11-14), so nothing else blocks P06, P07, P08.

Deviations:
- P03 AC-001: the preview-canvas assertion is replaced by an assertion on `getProject().settings.width < height` plus the JSON on disk (P03 dev report, "Deferred / known gaps" 1). Cause: preview is still the P01 placeholder.
- P03: IPC contract v2 has no `project:close`, so grants of an abandoned project last until the next `project:open` or `project:recover` (P03 dev report gap 2). Owner deferred to contract v3.
- P04: `media:ensureDerived` returns `ok` with the refs it queued and fails only when nothing was queued and something was refused (PM ruling 2026-11-14; P04 dev Fix round 2). The renderer cannot see which asset was refused until contract v3 adds `refused: [{assetId, code}]`.
- P04: perf step 11 not delivered (see above).
- Plan files: `plan.md` phase table and the "Status" and Todo lines in `phase-03-*.md` and `phase-04-*.md` still read `pending` and unticked. They were not edited (progress-only mode, and no attestation file exists under `.claude/state/plan-attestations/` for this plan).

Untracked / unreported: the repo is not a git repo, so no `git status` was possible; file lists come from the dev reports. Test-only files over 200 lines are noted by the devs: `tests/unit/main/project/project-file-service.test.ts` (229), `tests/unit/renderer/state/derived-store.test.ts` (220). No file mentioned as missing from the reports.

Blockers: none.

Known limitations (state them as they are):
- CI job `integration` in `.github/workflows/ci-verify.yml` is `if: false` (VideoToolbox on `macos-15` unverified; spike branch push not allowed). The 52 integration tests are gated by local runs only. The tester also ran them without `fixtures:gen`, assuming the fixtures and `vendor/ffmpeg` already exist (not verified by the tester).
- Tester evidence that the e2e suite is not flaky is two runs with the same result; N-02 (`recent-round3.test.ts`, 50 ms bound) was sampled twice in isolation (12 ms and 16 ms) and passed in the full unit run.
- The P04 dev saw one environmental timeout each in `web-preferences.spec.ts` and the 5-min VFR integration test before the final runs; both passed in the final full runs.
- mp3 demuxing has no real fixture (LGPL build cannot encode mp3): treated as unchecked.
- Cache limit: the ceiling for `cacheLimitBytes` is 1 TiB (`MAX_CACHE_LIMIT_BYTES`, clamped in main), confirmed by the owner on 2026-11-15.

Next: tester runs the perf spec on the M1 8 GB machine with `BETO_REAL_MEDIA_DIR` (T-025) to close AC-008 and AC-010 timing and flip P04 to done; owner decides whether to start it before P05 ends.

### Open follow-ups (each with the evidence that closes it)
| Item | Owner | What closes it |
|---|---|---|
| T-025 perf spec `tests/perf/media/**` (AC-008 proxy time, AC-010 thumbs/waveform at most 5 s, numbers for P14) | tester | spec in repo, `npm run test:perf` exit 0, numbers on the M1 8 GB machine in a report |
| T-026 show `DerivedInfo.error` as a badge in the media bin, and show refusals (P04 L4: `import-flow.ts` reads only `r.ok`, a refusal never reaches the user) | fullstack-developer | UI test: error state visible and last good URLs kept; refusal notice test |
| T-027 P04 Lows L1 (source-scan test banning `{ err }` log meta; 8 sites plus `ipc-dispatch.ts:17`), L2 (`derived-plan.ts:126` refused follow-up must not fail a finished proxy; test the keep-refs branch at `:106`), L3 (`job-runner.ts:92` fail-open room check pinned), L5 (`cache-sweep.ts:16-18` re-check busy before `rm`), L6 (e2e for `setPermissionRequestHandler`) | fullstack-developer | each L has a test that fails on revert; planned with P05 (P3) |
| `src/main/index.ts:28-29` still logs `{ reason }` (unhandledRejection) and `{ err }` (uncaughtException); `src/main/ipc/ipc-dispatch.ts:17` logs `{ channel, err }`. Read on 2026-11-15; unchanged. Outside P03/P04 OWNED; the auditor noted that `{ reason }` can carry a path | fullstack-developer (with T-027 L1) | log meta reduced to an errno or code, with a source-scan test |
| IPC contract v3 items, none present in `docs/API_CONTRACT.md` (`IPC_CONTRACT_VERSION = 2`, no `project:close`, no `refused`, no v3 section; checked 2026-11-15 while docs-manager edits that file) and none in code (`rg` finds no `project:close` or `refused` under `src/shared/`): `project:close`, `refused: [{assetId, code}]` on `media:ensureDerived`, schema `maxLength` and `maxItems` for the project document (`src/shared/project/` has none; `ipc-schemas.ts` bounds only paths, file names, assets 5000, cues 20000) | planner then fullstack-developer; owner approves the bump | contract doc v3 row, `IPC_CONTRACT_VERSION === 3`, tests for each |
| T-021 S-03 consumer: `export:start` and pre-rename identity check | fullstack-developer (P08) | P08 test named in `phase-08-security-requirements.md`, then re-audit |
| P03 round 3 and R7 fixes have no independent re-review | code-reviewer, security-auditor | short re-review/re-audit report, or the PM records acceptance with the tester run as the only evidence |
| AC-001 preview-canvas leg | P07 owner | e2e asserting a vertical preview canvas for a 9:16 project |
| P13 must keep `app` and `beto-media` on session `persist:beto` only; no second window in `defaultSession` (owner decision 2026-11-14) | P13 | `media-protocol-session.spec.ts` stays in the release suite |
| Re-enable the CI `integration` job once a macOS arm64 runner is confirmed | devops-engineer, owner (spike push) | job runs green in CI without `if: false` |

## 2026-11-15 22:59 · reconcile P05 (T-028) and T-027 (P04 Low follow-ups)

Evidence base. `reports/tester-261115-full-run-p05-t027-final.md` (22:53, 2026-11-15), full run on the current tree: `npm run lint` exit 0; `npm run typecheck` exit 0; `npm run test:unit` exit 0, 90 files, 773 passed; `npm run test:integration` exit 0, 6 files, 52 passed (local only); `npm run test:scripts` exit 0, 111 passed; `npm run test:e2e` run twice, exit 0 both, 89 passed each, 0 flaky (retries 0, workers 1); `playwright test --project=e2e tests/e2e/timeline tests/e2e/project/recent.spec.ts --repeat-each=20` exit 0, 320 passed (16 tests x 20); `npm run test:perf -- tests/perf/project-scale.spec.ts` exit 0, 2 passed; `rm -rf out && npm run build` exit 0, then `npm run check:test-hooks` exit 0. No file under `src/`, `tests/`, `scripts/`, `.github/` or `package.json` is newer than that report (`find -newer`, 2026-11-15 22:59), so the run covers the tree as it is now. The earlier run `reports/tester-261115-full-run-p05-t027-fix1.md` was red (one flaky `recent.spec.ts` test, unit 755, e2e 87 then 86+1); the final run follows the locator fix and the fix-round-2 code, and is green.

Review chain. `reports/code-reviewer-261115-p05-t027-review.md` first pass: 0 Critical, 1 High (H1), 5 Medium (M1-M5), 5 Low. Re-review 1: 0 Critical, 0 High, 1 Medium (R1-1, unpinned drop-path rule), Lows R1-2..R1-7; reviewer ran typecheck, lint, unit 755/755 and integration 52/52 himself and 20 mutations. H1, M1-M4, M5, L-a, L-d and `errorCode()` closed in Re-review 1 by mutation. Fix round 2 (R1-1..R1-4) has no reviewer or tester pass of its own; its closure rests on dev revert-checks plus the final tester run (see Deviations).

### Tasks
| Phase | Task | Status | Evidence |
|---|---|---|---|
| 05 | snap, geometry, commands, undo/redo, timeline UI + drag + keys + toolbar, e2e (6 of the 7 phase todo items) | done | `reports/fullstack-developer-261115-p05-timeline-editing.md` (Summary; RED/GREEN section; Fix rounds 1 and 2: lint 0, typecheck 0, unit 773 passed on the last run); files exist: `tests/unit/renderer/timeline/` 16 test files, `tests/e2e/timeline/{edit,drag-cancel}.spec.ts`; tester final run above covers all of them |
| 05 | perf spec `tests/perf/project-scale.spec.ts`, 200 clips drag (7th todo item) | partial | spec exists, 2 tests, `npm run test:perf` exit 0, 2 passed (tester final). p95 measured on Apple M2 16 GB only, not the M1 8 GB target; numbers in the AC table. Moved to T-025 |
| 05 | T-028 H1 (end-edge snap refused by the command), M1-M4 (split sliver, locked track, fade clamp + notice keys, drop length) | done | Re-review 1 closure table: each closed by a one-line mutation going red (H1 2 red, M4 1, M1 2, M2 2, M3 2); fix-round-1 tests RED first (13 failed on old code, then 101 passed) |
| 05 | Re-review 1 R1-1..R1-4 (drop-path pin, lock pins, trim lock, split 1 us tolerance, drag session guard, Esc/pointercancel restore) | done, with a gap in review | dev Fix round 2: lint 0, typecheck 0, `npm run test:unit` exit 0, 773 passed (timeline folder 119); mutants named per item. New file `src/renderer/features/timeline/drag-session.ts` and a rewritten `use-timeline-drag.ts` (119 lines) were written after the last reviewer pass. Rests on dev revert-checks, `drag-session.test.ts` (12 tests) and tester final (`drag-cancel.spec.ts` pass in both e2e runs, timeline+recent x20 320/320). No re-review report exists |
| 05 | Drag flake: Chromium drops pointer capture mid-drag (about 2 of 120 dev runs) | done for the effect, cause unknown | dev Fix round 1 section Q4: probe reproduced 1 of 60; RED `test_timeline_drag_survives_lost_pointer_capture_mid_drag` (`Expected: 4000000, Received: 10000000`) then green; window-level listeners. Tester: timeline x20 260/260 (fix1 report) and 320/320 (final). Root cause of the capture loss is not found |
| 04 | T-027 L1 source-scan test over log meta, with the 3 call sites fixed (`src/main/index.ts:28-29`, `src/main/ipc/ipc-dispatch.ts:17`, `ipc-router.ts`) | done | T-027 dev report "Per item" L1, L7, L7b; I read `index.ts:29-30` and `ipc-dispatch.ts:18`: both now log `{ code: errorCode(...) }`; Re-review 1: `tests/unit/main` mutations red; final unit 773 includes `tests/unit/main/logging/` |
| 04 | T-027 L2 (follow-up refusal must not fail a finished proxy), L3 (fail-open room check pinned), L5 (busy re-check before `rm`) | done | T-027 dev report: RED before fix for L2 (`job:failed` kind proxy `INTERNAL`) and L5 (asked 2 times not 3); L3 is a pin test (green on old code, revert-check red); first review "T-027 checks": L5, derived-plan guard re-mutated red; L3 not re-run by the reviewer |
| 04 | T-027 L6 e2e for `setPermissionRequestHandler` | done | `test_permissions_main_window_session_denies_every_permission_request`: `reports/tester-261115-full-run-p05-t027.md` step 4: green before edit (rc 0, 2/2), handler removed gives rc 1 (`Received: { media: "granted", notification: "granted" }`), file restored with sha256 equal before and after; passes in e2e 89/89 x2 (final) |
| 04 | T-027 extras from review: M5 logger drops message and stack, detector rules, L-a `errnoCode`, L-d host cap, `errorCode()` errno-only | done | Re-review 1 closure table (M5 logger 3+1 red, `errnoCode` 7 red, `errorCode` 2 red, host cap 1 red); dev report "Fix round 1 (review 261115)" and addendum: `npm run test:unit -- tests/unit/main` exit 0, 467 passed; final unit 773 |
| 04 | T-027 `recent.spec.ts` locator flake | done | dev report "Flake fix recent.spec": old locators put back fail the new TMPDIR test (`Expected: 0, Received: 1`); `--repeat-each=50` exit 0, 100 passed; tester final: `recent.spec.ts` 2 tests x 40 of the 320 pass |
| 04 | T-027 docs line: "Known places" removed from `docs/DEVELOPMENT_GUIDELINES.md` | done | `rg 'Known places' docs/DEVELOPMENT_GUIDELINES.md` returns no line (2026-11-15). docs-manager owns that file; not edited by me |

### Success criteria (phase-05)
| Criterion | Status | Evidence |
|---|---|---|
| `npm run test:unit -- tests/unit/renderer/timeline` PASS | met | timeline folder 119 tests exit 0 in dev Fix round 2; also inside tester final unit 773/773 exit 0. The scoped command was not run alone by the tester |
| `npm run test:e2e -- tests/e2e/timeline` PASS | met | dev Fix round 1: 13 passed exit 0; tester final: full e2e 89/89 x2 exit 0 and the timeline specs x20 320/320 (16 tests include `drag-cancel.spec.ts`) |
| AC-007 and AC-011 PASS | met at the level the criterion names | see AC table; AC-007 real-app key leg open |
| p95 drag with 200 clips at most 100 ms on M1 8 GB | not verified | measured on M2 16 GB, p95 at most 16.4 ms; the target machine was not used. T-025 |

### P05 acceptance criteria -> evidence
| AC | Status | Evidence |
|---|---|---|
| AC-007 50 edits, undo 50, redo 50 | met for state; real-app key leg open | unit `test_timeline_50_edits_undo50_equals_initial_redo50_equals_final` (`undo-redo.test.ts`, 50 valid edits of 7 kinds, `toEqual` initial and final; the dev states it was green on first run, not red-first); in tester unit 773/773 exit 0. e2e `test_timeline_cmd_z_undoes_last_move` passes, but Playwright sends keys through CDP and bypasses the native menu. Manual Cmd+Z and Cmd+Shift+Z on the production build not done (reviewer: dispatch order unverifiable from the package, about 50/50) |
| AC-011 drop at any position lands on `round(n*1e6/fps)`; within 8 px sticks to the edge | met, with the edge-stick deviation below | unit `test_snap_30fps_drop_anywhere_start_is_round_n_1e6_over_fps` (1000 seeded), `..._within_8px_of_clip_edge_sticks_to_edge`, `..._9px_from_edge_uses_frame_grid`, `..._disabled_still_frame_aligned`; `snap-then-command-flush.test.ts` (33 334 us clip, 300 seeded pairs; end-clause mutant 2 red); e2e `test_timeline_drag_clip_snaps_to_neighbor_edge`, `..._beyond_9px_from_edge_lands_on_frame_grid`, `test_timeline_drop_asset_from_bin_places_clip_at_snapped_start`. All pass in tester final |
| AC-012 trim 15 frames start, 10 frames end (state leg) | partly met | unit `test_trim_start_15_frames_end_10_frames_updates_source_in_out`, `test_trim_beyond_source_duration_clamped`; e2e `test_timeline_trim_end_handle_shortens_clip_by_dragged_frames`. Export frame accuracy is P08 (`tests/integration/export/frame-accuracy.test.ts` does not exist yet) |
| AC-013 split: `sourceOutUs` of clip 1 equals `sourceInUs` of clip 2 (state leg) | partly met | unit `test_split_at_playhead_creates_two_clips_out1_equals_in2`, `test_split_at_clip_edge_rejected_no_zero_length`; e2e `test_timeline_split_key_S_creates_two_clips`. No repeat or gap in export: P08 |
| AC-014 ripple delete A-B-C (state leg) | partly met | unit `test_delete_B_with_ripple_C_starts_at_A_end`, `test_delete_without_ripple_leaves_gap`; e2e `test_timeline_delete_key_with_ripple_closes_the_gap`. No black frame in export: P08 |
| AC-040 open project at most 3 s | met for the open leg | P03 unit `test_projectService_open_200clips_le_1000ms` (23 ms in dev run), passes in tester unit |
| AC-040 drag response at most 100 ms with 200 clips on M1 8 GB | not verified | `tests/perf/project-scale.spec.ts` `test_perf_timeline_200clips_60min_drag_pointer_to_paint_le_100ms` and the 2 px/s variant, exit 0, 2 passed. p95 (tester final, Apple M2 16 GB, one run): 50 px/s pointermove to rAF 0.3 ms, to after-frame 1.6, pointerup+commit to after-frame 13.9; 2 px/s 0.3 / 2.2 / 16.4. "After frame" is an rAF plus `setTimeout 0`, not a compositor timestamp. The margin on M2 is about 6x, which is a hint and not a result for M1 8 GB |

AC coverage after this run (42 AC in the plan): verified AC-002, AC-003, AC-004, AC-009, AC-041 (earlier entry) plus AC-007, AC-011 (7). Partly verified, a named leg still open: AC-001, AC-008, AC-010, AC-012, AC-013, AC-014, AC-033, AC-037, AC-040. AC-039 (P01) and AC-034 (P02) were not reconciled in this run.

Phase status: 00 done · 01 done · 02 done · 03 done · 04 partial · 05 partial · 06 pending · 07 pending · 08 pending · 09 pending · 10 pending · 11 pending · 12 pending · 13 pending · 14 pending

Phase 05 is `partial` for the same reason as phase 04: the phase's own Success Criterion "p95 at most 100 ms on M1 8 GB" has no measurement on that machine. `PROJECT_STATUS.md` shows task T-028 as DONE; that is task-level and consistent as long as T-025 is tracked. P06 (relink) and P07 (preview) do not depend on that measurement and are not blocked (PM ruling 2026-11-15, same as phase 04). Neither has started: no report for them exists in `reports/`.

Deviations:
- AC-011 edge-stick: a start that sticks to a neighbour edge stays exact and may be 1 us off `round(n*1e6/fps)` (dev ruling, `alignUs`; PM ruling 2026-11-15 in `PROJECT_STATUS.md`). P08 must round those edges to a frame at export. That P08 todo exists only in `PROJECT_STATUS.md`: `phase-08-export-pipeline-core.md` has no line about it (rg for `µs`, `làm tròn`, `round` found nothing relevant, 2026-11-15) and I may not edit the phase file.
- Split refusal for a half shorter than one frame returns `INTERNAL`, not `VALIDATION_ERROR` (a `RangeError` thrown inside the command). The UI pre-check shows the `splitOutside` notice, so the user does not see it. The code and reason text are pinned by a test. It stays until the store gets a typed edit-rejected throw (PM ruling 2026-11-15).
- Trim and place use whole frames: `placeClipCommand` drops a partial tail frame of an asset; trim keeps at least one frame (stricter than "length above 0"). Dev rulings in the P05 report.
- Snap, ripple and zoom are labelled controls in the timeline panel, not toolbar actions; the phase text lists them under `toolbar-actions.ts`. Locked tracks are enforced in the UI actions (move, trim, split, delete, drop), not inside the commands, so a caller that bypasses `timeline-actions` can edit a locked track.
- `DEFAULT_SUBTITLE_STYLE` is copied from `features/project/create-new-project.ts` (P03 file, not editable from P05). Tracked as T-029.
- Fix round 2 added `drag-session.ts` and rewrote the drag hook after the last review pass; the owner ruled no separate re-review, code-reviewer confirms when P07 reuses the pattern.
- Contract: `ItemRef` lives in `commands/timeline-items.ts` and is re-exported from `timeline-commands.ts`; 11 extra files inside the owned tree are listed in the P05 report.
- Plan files: `plan.md` and `phase-05-*.md` still read `pending` and unticked, as for P03 and P04 (owner decision 2026-11-15: leave them). Not edited.

Untracked / unreported: the repo is not a git repo, so no `git status` was possible; file lists come from the dev reports and `ls`. Files over 200 lines: `tests/e2e/timeline/edit.spec.ts` (224, reviewer R1-7, the cap applies to code files). Code files in the timeline folder at most 165 lines per the dev. The reviewer left scratch copies `rv` and `rv2` under the session scratchpad and `/tmp/cs.bak` (deleting directories was denied); they are outside the repo. `test-results/` (Playwright output) and `out/` are left in the repo by the test runs. No file mentioned as missing from the reports.

Blockers: none.

Known limitations (state them as they are):
- CI job `integration` in `.github/workflows/ci-verify.yml` is `if: false`; the 52 integration tests are local-only (stated in the tester final report).
- Flake of `tests/unit/main/jobs/job-runner.test.ts > test_jobRunner_cancel_ignoring_sigterm_killed_within_2_5s_and_part_deleted` (`vi.waitFor` timeout at line 31) in one full run while another dev was building. It passed alone, in the full re-run and 20 of 20 sequential idle runs (tester final). Root cause is unconfirmed; it was not tried under CPU load.
- Why Chromium lost pointer capture mid-drag is not explained. Clip drag no longer depends on capture; the ruler scrub (`TimeRuler.tsx`) still does (PM ruling: keep until P07).
- Thumbnail and waveform pixels with real derived files were never drawn in tests (e2e projects point at missing media): P09, AC-010. Drag from the real media bin: e2e replays `dragover` and `drop` with `ASSET_DRAG_MIME`; the bin's own `dragstart` was not driven.
- Reviewer Lows R1-5 (glyph component not rendered in a test), R1-6 (log scan misses a path under a non-path key such as `input: inputPath`, and a bare `err`), R1-7 (spec file at 224 lines) stay open. `{ name: v.name }` in the logger is free text if code sets `error.name` from input; left as is by ruling.
- Tester runs were on Apple M2 16 GB; no M1 8 GB number exists anywhere.

Next: a person runs `npm run test:perf -- tests/perf/project-scale.spec.ts` on the M1 8 GB machine (T-025, tester) to flip phase 05 to done; the owner does the 30-second manual Cmd+Z and Cmd+Shift+Z check on a production build (after `npm run build`, drag a clip, press both, also inside a text field). If the keys do nothing, T-029 adds the macOS app menu. Then start P06 and P07.

### Open follow-ups after P05 and T-027 (supersedes the table in the 13:22 entry for the rows named here)
T-027 and the `index.ts` / `ipc-dispatch.ts` log rows of the 13:22 table are closed (see Tasks above). The "P03 round 3 and R7 fixes have no independent re-review" row is closed: Re-review 1 "Confirm-only" table mutated each fix red (P03 N-01+L8 2 red, N-02 1, L1 1, L2 2, L3 1, L5 1, L7 2, R7 4, T-024 L6 1, P04 R1-01 2, R1-03 2). All other rows of the 13:22 table stand unchanged; I did not re-check them in this run, except that `IPC_CONTRACT_VERSION = 2` is still the value in `src/shared/ipc-contract.ts:10` and `rg 'project:close|refused' src/shared` returns nothing.
| Item | Owner | What closes it |
|---|---|---|
| AC-040 drag on M1 8 GB; also T-025 media perf (AC-008, AC-010 timing) | tester | `npm run test:perf` exit 0 on the M1 8 GB machine, p95 numbers in a report |
| Manual Cmd+Z / Cmd+Shift+Z on the production build (AC-007 real-app leg) | owner, then fullstack-developer (T-029) if it fails | owner's note of the result; if failed, app menu with custom Undo/Redo and a test |
| T-029 `DEFAULT_SUBTITLE_STYLE` into `src/shared/project/` | fullstack-developer | one constant imported by timeline and `create-new-project.ts` |
| T-018 backlog: R1-5, R1-6, R1-7. The T-018 row in `PROJECT_STATUS.md` does not list them yet (rg 2026-11-15) | main session (owns `PROJECT_STATUS.md`) | the three items written into the T-018 row |
| P08 rounds edge-stuck 1 us starts to a frame at export; no line in `phase-08-export-pipeline-core.md` | planner (phase file edit and re-attest) or the P08 developer | P08 test that two touching clips export with no 1-frame gap or overlap |
| Split refusal INTERNAL until a typed edit-rejected throw in the store | fullstack-developer (next store change) | `apply` returns `VALIDATION_ERROR`; the pin test updated |
| Code-reviewer confirms fix round 2 (`drag-session.ts`, `use-timeline-drag.ts`, trim lock) when P07 reuses the drag pattern | code-reviewer | short confirm in the P07 review |
| `job-runner.test.ts` flake under load, root cause | tester or owner of `src/main` | run under CPU load (parallel unit + build); fix the `vi.waitFor` bound if it fails |
| Ruler scrub still depends on pointer capture | P07 owner | window-level listeners if scrub needs it |
| Transition clean-up on delete (delete of a clip with a transition is rejected with REF_MISSING) | P12 | `deleteItemsCommand` wrapper that removes or adjusts the transition in one undo step |
| Not done in P05: auto-scroll while dragging near the viewport edge, multi-select, keyboard nudge | planner | scope decision |
| T-026 `DerivedInfo.error` badge, T-021 S-03 consumer in P08, contract v3 items, P13 session rule, CI `integration` job | as in the 13:22 table | as in the 13:22 table |

## 2026-11-24 · reconcile P06 (T-030) and P07 (T-031)

Evidence base. `reports/tester-261120-final-p06-p07-t032.md` (final run, no git so every failure is `unclassified`): `npm run lint` exit 0; `npm run typecheck` exit 0; `npm run test:unit` exit 0, 915 passed; `npm run test:integration` run 1 exit 1 (79 passed, 2 failed: `jobs did not finish in time` at `tests/integration/media/media-harness.ts:60`, 490 s each: relink 5-assets test and import 4K HEVC VFR test), the same 2 tests alone exit 0, full re-run exit 0, 81 passed; `npm run test:scripts` exit 0, 121 passed; `env -u ELECTRON_RUN_AS_NODE npm run e2e:locked` exit 0 twice, 107 passed each, after a machine fault (audio clock frozen, no camera) that produced 6 red runs and then cleared with no code change; relink + preview `--repeat-each=5` exit 0, 90 passed (relink 4x5, preview 14x5); `npm run perf:locked -- tests/perf/preview-playback.spec.ts` x3 exit 0; `npm run gate:release` exit 0. The tester's own verdict is `red` by its rule (2 flaky integration tests in run 1). Owner decision B (`PROJECT_STATUS.md`, "Owner decisions (2026-11-24)") sets the status below.

Review chain. P06: code-reviewer first pass (L1-L4, M6) then Re-review 1 (2026-11-17): L1-L4 closed, each by a mutation going red, including the files as of the 08:02:45 edit; security-auditor MERGE_WITH_FOLLOWUP, then Re-audit 1: S-01, S-02, S-04 closed, S-03 partly. Fix round 2 (S-02 rule, hung-call backstop, per-entry deadline, `stoppedBy: 'depth'`) has no security-auditor pass of its own; the reviewer mutated its items. P07: code-reviewer first pass 1 High (H1), Medium M1-M6; Re-review 1: H1, M1-M5, L6 closed, 1 new Medium (R-1) and Lows R-2..R-8. Fix round 2 (R-1, R-2, R-5) and fix round 3 (AC-015 frame counter) have no reviewer pass; they rest on dev mutation logs and the tester runs above.

### Tasks
| Phase | Task / todo | Status | Evidence |
|---|---|---|---|
| 06 | relink-service (test first), IPC, integration AC-005, command + undo, dialog UI, e2e AC-005/006 (the 6 todo items) | done | `reports/fullstack-developer-261116-p06-relink.md` Summary (6/6 done, RED then GREEN per file, the 2 integration files stated as not red-first); files exist: `tests/integration/relink/{relink,relink-flow,relink-ipc,pick-folder}.test.ts`, `tests/e2e/relink/relink.spec.ts` (4 tests); tester final run above passes them (integration 81/81 on re-run, relink e2e x5 20/20, e2e 107/107 x2) |
| 06 | security fixes S-01..S-04, reviewer L1-L4, fix rounds 1 and 2 | done | dev "Fix round 1": unit 884/884, integration 80/80, e2e 106/106, all exit 0; "Fix round 2": unit 896/896, integration 81/81, exit 0, RED logs named; Re-review 1 and Re-audit 1 as in Review chain |
| 06 | T-038 intermittent "jobs did not finish in time" hang | open, blocks phase close | hit the relink 5-assets test twice: 943 s (reviewer Re-review 1, 2026-11-17, R-8) and 490 s (tester final run 1, 2026-11-20, together with the import 4K HEVC test). Green on every re-run. `PROJECT_STATUS.md` T-038: `IN_PROGRESS` (debugger, 2026-11-23). No debugger report on it exists in `reports/` (last `debugger-*` file is `debugger-261118-p07-ac015-frame-drops.md`, a different bug) |
| 07 | clock, video pool, pass stubs, compositor + audio engine + engine, panel + transport + hooks, e2e frame code (6 todo items) | done | `reports/fullstack-developer-261116-p07-preview.md` Summary (all done; RED evidence per module); files exist under `src/renderer/preview-engine/` and `tests/e2e/preview/{playback,transport,pool-and-context}.spec.ts`; tester final: unit 915/915, e2e 107/107 x2, preview x5 70/70 |
| 07 | perf AC-015/016 on M1 8 GB (7th todo item) | partial | spec `tests/perf/preview-playback.spec.ts` exists, `npm run perf:locked` exit 0 three times in the tester final run; numbers are M2 16 GB only, no M1 8 GB run anywhere. T-025, before P09 |
| 07 | review fixes: H1, M1-M5, L6 (round 1); R-1, R-2, R-5 (round 2); AC-015 frame counter (round 3, from `reports/debugger-261118-p07-ac015-frame-drops.md`) | done, with a gap in review | round 1 closed by Re-review 1 (mutations red). Round 2 per dev: unit 902/902, e2e preview 14/14, tester rerun 2 (`reports/tester-261117-rerun2-p07-fix2.md`) e2e 107/107 with the new R-1 test `test_preview_engine_recreated_on_the_same_canvas_after_dispose_gets_a_working_context`. Round 3 per dev: unit 915/915, preview e2e 14/14, perf x5 green; tester final perf x3 green. No code-reviewer confirm of rounds 2 and 3 |
| 05 | P05 fix round 2 confirm (drag pattern reuse) | done | Re-review 1 section "P05 fix round 2 confirm": R1-1..R1-4 closed, TimeRuler reuses the pattern; this closes the earlier follow-up "code-reviewer confirms fix round 2 when P07 reuses the drag pattern" and the "ruler scrub still depends on pointer capture" row (scrub now on window listeners, `transport.spec.ts:121`) |

### Success criteria (phase-06, phase-07)
| Phase | Criterion | Status | Evidence |
|---|---|---|---|
| 06 | `npm run test:integration -- tests/integration/relink` PASS | met, local only | scoped runs in dev reports exit 0 (22/22, then 28/28 by the reviewer and auditor, then inside 81/81); tester final: full integration 81/81 on the re-run, 79/81 on run 1 (the hang above). CI `integration` job is `if: false` |
| 06 | `npm run test:e2e -- tests/e2e/relink` PASS | met | tester final: relink 4 tests x5 = 20 passed, and inside e2e 107/107 x2 |
| 06 | AC-005, AC-006 PASS | test passes, phase not closed | see AC table; not counted as verified until P06 closes |
| 07 | `npm run test:unit -- tests/unit/renderer/preview` PASS | met | preview folder 14 files, 92 tests in dev round 3 (inside unit 915/915 exit 0, tester final); the scoped command was not run alone by the tester |
| 07 | `npm run test:e2e -- tests/e2e/preview` PASS | met | tester final: preview 14 tests x5 = 70 passed (inside the 90) and inside e2e 107/107 x2 |
| 07 | perf AC-015/016 reach the thresholds on M1 8 GB | not verified | met on M2 16 GB only (table below); no M1 run. T-025 |

### P06 and P07 acceptance criteria -> evidence
| AC | Status | Evidence |
|---|---|---|
| AC-005 relink 5 moved files by folder, no missing after reopen | test passes; not counted as verified | integration `test_relink_project_5_assets_moved_folder_all_relinked_no_missing` (`relink.test.ts:73`) and e2e `test_relinkDialog_pick_folder_relinks_5_assets`: pass in tester final (integration 81/81 on re-run, e2e 107/107 x2, relink x5 20/20). The same integration test hung twice (T-038), green on re-runs. Counts when P06 closes |
| AC-006 mismatch needs a second confirmation | test passes; not counted as verified | e2e `test_relinkDialog_mismatch_requires_second_confirmation`, integration `test_relinkCheck_real_files_match_for_the_moved_file_and_mismatch_for_another_video`: pass in the same runs. Counts when P06 closes |
| AC-015 at least 28.5 fps, dropped at most 5% (owner reading Q3, 2026-11-16), 2 video tracks + 2 audio, 60 s | met on M2 16 GB; not verified (M1 8 GB pending) | `test_perf_preview_2tracks_1080p30_2audio_60s_fps_ge_28_5_drop_le_5pct`, `npm run perf:locked` exit 0 x3 (tester final): fps 29.972 / 29.969 / 29.953, slots presented/dropped 1798/1, 1798/1, 1797/2, dropRatio 0.056% / 0.056% / 0.111%, decoder dropped 0 / 1 / 3. Earlier red runs at 22.5 to 25.4 fps were a counter artefact (debugger report, confidence high), fixed in round 3. The 3-text-layer variant is P14 |
| AC-016 seek p95 at most 200 ms | met on M2 16 GB; not verified (M1 8 GB pending) | `test_perf_preview_50_random_seeks_p95_le_200ms`: p95 32.1 / 31.9 / 32.7 ms, max 82 to 91 ms (tester final). Paused seeks only; seek while playing was never measured (dev report) |
| AC-001 preview-canvas leg (9:16 project shows a vertical canvas) | still open | carried from the 2026-11-15 entry as "open until P07". No test in `tests/e2e/preview/` or `tests/unit/renderer/preview/` asserts a vertical preview canvas (rg 2026-11-24: only `layout.test.ts` fit-contain cases and the P03 settings check). Needs an e2e or a unit test on the canvas size for a 9:16 project |

AC coverage after this run (42 AC in the plan): verified 7, unchanged from the 2026-11-15 22:59 entry: AC-002, AC-003, AC-004, AC-009, AC-041, AC-007, AC-011. IDs added: none. Held back by the owner decision: AC-005, AC-006 (until P06 closes, then 9), AC-015, AC-016 (until the M1 8 GB run, then 11). Partly verified, a named leg still open: AC-001, AC-008, AC-010, AC-012, AC-013, AC-014, AC-033, AC-037, AC-040. AC-039 (P01) and AC-034 (P02) were not reconciled in this run.

Phase status: 00 done · 01 done · 02 done · 03 done · 04 partial · 05 partial · 06 in_review · 07 partial · 08 pending · 09 pending · 10 pending · 11 pending · 12 pending · 13 pending · 14 pending

P07 is `partial` for one reason: the phase's own criterion "perf AC-015/016 reach the threshold on M1 8 GB" has no measurement on that machine; same treatment as P04 and P05. P06 is `in_review`, not `done`: all todo items and tests are green, but a hang that hit its AC-005 test twice has no explanation yet (T-038, owner decision B). `in_review` is the status used in `PROJECT_STATUS.md` (T-030); the plan table has no such value.

Deviations:
- P06 `media:relinkCheck`: a mismatch is the error `FINGERPRINT_MISMATCH`, and `match: false` is never returned (dev report ruling; PM ruling 2026-11-16; docs-manager added one sentence to `docs/API_CONTRACT.md`, contract stays v2).
- P06 walk: every symlink is skipped, including links that point inside the picked folder (owner Q2, 2026-11-16). The phase text says only "no symlinks out of the folder".
- P06 picked folder: it is a single-use search root, not a read grant (auditor S-01, PM ruling). The phase text says the file that matches is granted and the folder came through `isAllowedPath`; the names `allowPath`, `isAllowedPath`, `allowDirectory` do not exist in `path-guard.ts` and the dev used `resolveAllowed`, `allowRead`, `allowSearchRoot`.
- P06 limits: 20,000 files as in the phase, plus 50,000 folders, depth 32 and 120 s (PM ruling, adjust on real data). The phase asks for a progress spinner; the dialog shows the text "Đang tìm…" and no percentage.
- P06 undo: Undo restores the old path but does not put the asset back in `missingAssetIds` (reviewer M6; owner Q1, 2026-11-16: goes to T-018).
- P06 extra files: `relink-cache-guard.ts`, `relink-walk.ts`, `relink-flow.ts`, `relink-ui-store.ts`, `relink-actions.ts`, `markAssetsFound` in `project-ui-store.ts:54-57`, and tests `relink-flow`, `relink-ipc`, `pick-folder`. Test files over 200 lines: `relink-service.test.ts` 498, `relink-flow.test.ts` 238.
- P07 `gainDb`: ignored until P11 replaces `audio-gain-plan.ts` (PM ruling 2026-11-16). Playhead is not reset when another project opens: T-033.
- P07 AC-015: read as at least 28.5 fps and dropped at most 5% on 30 fps content (owner Q3); the requirements files still say "30 fps" until P14. The perf test name was changed to `_ge_28_5_` in `phase-07-preview-engine.md:57` and `phase-14-*.md:28` by the PM (typo-level, 2026-11-17).
- P07 not tested or measured: audio by ear (graph state only), seek while playing, mixed source frame rates (a 24 fps clip in a 30 fps project would show repeated slots as drops by design), the 3-text-layer variant (P14). When playback stops after 120 failed frames the user sees plain "paused" (T-035).
- Plan files: `plan.md`, `phase-06-*.md`, `phase-07-*.md` still read `pending` and unticked, as for earlier phases. Not edited (progress-only mode; no attestation directory exists under `.claude/state/plan-attestations/`).

Untracked / unreported: the repo is not a git repo, so no `git status` was possible. From the tester final report: `.vitest/json/output.json` written inside the repo by `--reporter=json`; the release build left in `out/`; 9 `fake-ffmpeg.mjs --mode=hang-silent` processes from an earlier session's scratchpad still running on the host (also named in T-038). The tester's e2e test-name baseline was lost in a scratchpad cleanup; the new baseline is `healthy/names-e2e-run1.txt` under the tester scratchpad (a temporary directory, not in the plan folder). Dev reports P06 and P07 each say they ran one read-only `git status` by mistake. No file mentioned as missing from the reports.

Blockers: T-038 blocks the P06 close (owner: debugger writes the root-cause report, then fullstack-developer fixes if it is a real bug).

Known limitations (state them as they are):
- Every number for AC-015, AC-016 and the AC-040 drag comes from Apple M2 16 GB; no M1 8 GB number exists (T-025).
- CI job `integration` is `if: false`; relink integration tests are local-only.
- The tester's first integration run and the host-sleep/audio-device fault left 2 flaky tests and 6 red e2e/perf runs unexplained as to cause; the tester does not rule out a real job-runner hang, which is exactly T-038.
- Open reviewer items: P07 Lows R-3 (files at 199 and 194 lines), R-4 (one `console.warn`), R-6 (context loss while playing is unit-level only), R-7 (overlay LRU 8); the P06 and P07 first-review Lows not named here stay as the reviewer left them (T-018).
- Re-review 1 has no reviewer or auditor closure for P07 fix rounds 2 and 3 and no auditor closure for P06 fix round 2.

Next: debugger delivers the T-038 report (owner debugger); real bug means fullstack-developer fix, then tester runs `npm run test:integration` repeatedly (T-038 asks for a 20x loop) with no orphan children, then this ledger flips P06 to done and adds AC-005, AC-006 (9 of 42). Separately, a person runs `npm run perf:locked -- tests/perf/preview-playback.spec.ts` on the M1 8 GB machine with T-025 before P09 to flip P07 to done and add AC-015, AC-016 (11 of 42).

## 2026-11-24 · close P06 (T-030) after T-038

Trigger. T-038 is resolved (owner plan approved 2026-11-24; PM ruling C: close on the evidence below). This entry supersedes the P06 hold recorded in the "reconcile P06 (T-030) and P07 (T-031)" entry: that entry's P06 status, its T-038 task row and its Blockers line describe the state before the root cause was known and no longer apply. P07 lines of that entry stand unchanged.

Root cause of T-038 (`reports/debugger-261124-t038-jobs-hang.md`, confidence high for 2026-11-20, plausible but unproven for 2026-11-17). The host slept during the run, the test helper's wall-clock deadline (`Date.now() + 110_000`, `media-harness.ts`) jumped, and it threw before vitest's timeout. The jobs were healthy. This was not a job-runner hang. Reproduced with a +200 s `Date.now()` jump: rc=1 in 2.8 s with the exact message; control runs 5/5 rc=0. pmset log for 2026-11-20 shows an 8 min 5 s sleep at 21:28:26 to 21:36:31, matching the 490 s durations.

Fix (`reports/fullstack-developer-261124-t038-harness-sleep-fix.md`, test side only): new `tests/integration/media/wait-for-jobs-idle.ts` (deadline extended by any gap over 5 s between polls; the timeout error now names stuck job kinds and percentages), `media-harness.ts` delegates to it, `scripts/build-tools/run-awake.mjs` runs integration, e2e and perf under `caffeinate -i`. RED first: unit test on the original logic failed with `jobs did not finish in time` (4 failed, 1 passed), then 5 passed. `run-awake.test.mjs`: RED `ERR_MODULE_NOT_FOUND`, then 9 pass. Jump experiment after the fix: rc=0, 2 passed, 8.94 s. No product code touched; `relink-service.ts` and `relink-walk.ts` unchanged, so the earlier rule "no new security audit of P06 fix round 2 unless the fix touches them" holds.

Verification (`reports/tester-261124-t038-harness-fix-verify.md`, verdict green, 0 failed, 0 flaky):
| Command | rc | Result |
|---|---|---|
| `npm run lint`, `npm run typecheck` | 0, 0 | clean |
| `npm run test:unit` | 0 | 920 passed (915 + 5 new, 0 removed) |
| `npm run test:scripts` | 0 | 130 passed |
| `npm run test:integration` x20 | 0 in 20/20 | 81/81 each, 41 to 46 s |
| jump experiment (`jump-run.sh`, unchanged script) | 0 | 2 passed |
| `npm run e2e:locked` | 0 | 107 passed; test names identical to the 2026-11-20 baseline (diff empty) |
| `npm run gate:release` | 0 | no test hooks in `out/` |

### Tasks
| Phase | Task / todo | Status | Evidence |
|---|---|---|---|
| 06 | T-038 intermittent "jobs did not finish in time" | done | root cause, fix and verification reports above; PM ruling C |
| 06 | the 6 todo items, S-01..S-04, L1-L4, fix rounds 1 and 2 | done, unchanged | evidence in the previous entry; the relink integration files (`relink`, `relink-flow`, `relink-ipc`, `pick-folder` under `tests/integration/relink/`) are inside the 20 x 81/81 runs, and the 4 relink e2e tests are in the 107/107 (`tests/e2e/relink/relink.spec.ts`, names present in `reports/test-name-baselines/e2e-names-261124.txt`) |

### Success criteria (phase-06)
| Criterion | Status | Evidence |
|---|---|---|
| `npm run test:integration -- tests/integration/relink` PASS | met | full integration 81/81 x20, rc 0 each; no scoped run in this round |
| `npm run test:e2e -- tests/e2e/relink` PASS | met | inside e2e 107/107 rc 0 (4 relink tests); relink x5 20/20 in the 2026-11-20 final run |
| AC-005, AC-006 PASS | met | see below |

### Acceptance criteria
| AC | Status | Evidence |
|---|---|---|
| AC-005 relink 5 moved files by folder | verified | integration `test_relink_project_5_assets_moved_folder_all_relinked_no_missing` (`relink.test.ts`) in 20/20 integration runs; e2e `test_relinkDialog_pick_folder_relinks_5_assets` in e2e 107/107. The two earlier hangs of this test (2026-11-17, 2026-11-20) are explained by host sleep |
| AC-006 mismatch needs a second confirmation | verified | e2e `test_relinkDialog_mismatch_requires_second_confirmation` in e2e 107/107 and x5 20/20 (2026-11-20); integration check of match vs mismatch inside 81/81 x20 |

AC coverage after this run (42 AC in the plan): verified 9: AC-002, AC-003, AC-004, AC-009, AC-041, AC-007, AC-011 (as on 2026-11-15), plus AC-005 and AC-006 (added now). Still held for the M1 8 GB run (T-025): AC-015, AC-016 (then 11). Partly verified, a named leg open: AC-001 (preview canvas leg, T-040), AC-008, AC-010, AC-012, AC-013, AC-014, AC-033, AC-037, AC-040. AC-039 (P01) and AC-034 (P02) were not reconciled in this run.

Phase status: 00 done · 01 done · 02 done · 03 done · 04 partial · 05 partial · 06 done · 07 partial · 08 pending · 09 pending · 10 pending · 11 pending · 12 pending · 13 pending · 14 pending

Phases done 5/15 (was 4/15).

Deviations: none new. The P06 deviations of the previous entry stand (`FINGERPRINT_MISMATCH` instead of `match: false`, symlinks skipped, single-use search root, extra caps, text "Đang tìm…" instead of a spinner, Undo does not re-flag missing). Plan files `plan.md`, `phase-06-*.md` still read `pending` and unticked; not edited (progress-only mode; no `plan-attestations` directory exists under `/Users/nguyenvanmanh/AI-Workspace/.claude/state/`).

Untracked / unreported: not a git repo, no `git status`. Tester: `npm run test:unit -- --reporter=json` rewrote `.vitest/json/output.json` in the tree (existed before). New files from the fix, all named in the dev report: `tests/integration/media/wait-for-jobs-idle.ts`, `tests/unit/main/media/wait-for-jobs-idle.test.ts`, `scripts/build-tools/run-awake.mjs`, `scripts/build-tools/run-awake.test.mjs`; `package.json` scripts renamed to `test:integration:run`, `test:e2e:run`, `test:perf:run` behind the old names. 7 old `fake-ffmpeg --mode=hang-silent` processes (pids 90723, 90737 to 90746 set) from a deleted scratchpad still run on the host; unrelated to T-038, unchanged by the runs.

Blockers: none for P06.

Open items, none of them blocks P06:
| Item | Owner | What closes it |
|---|---|---|
| T-041 product jobs vs host sleep: a Mac asleep over 60 s mid-job gives `JOB_STALLED` on wake (debugger E3b, 65 s freeze) | owner picks option 1 (heartbeat in `run-process.ts` plus power-save blocker for export) or 2 (keep failing); then fullstack-developer | owner choice, code and test with an injectable clock; must land before P08 |
| T-042 latent job gaps, not observed (`run-process.ts` finishes only on `'close'`; `job-runner.ts` awaits `onSuccess` unbounded) | fullstack-developer | typed error for a stuck child or hung `onSuccess` |
| T-034 remove `allowReadDirectory` / `readDirs` from `path-guard.ts` after rewriting 4 test references | fullstack-developer | `rg allowReadDirectory src tests` empty, unit and integration exit 0 |
| Relink dialog shows text, no spinner | P14 polish | spinner or progress in the dialog |
| T-018 backlog incl. P06 Undo does not re-flag the asset as missing (reviewer M6, owner Q1) | code-reviewer / owner | decision to implement or accept; listed in T-018 |
| Real lid-close or idle-sleep run (optional, `pmset sleepnow`) | owner | one integration run across a real sleep; PM ruling C says not required |
| Orphan fake-ffmpeg pids | owner | kill after T-038 closed; cosmetic |
| P06 fix round 2 has no security-auditor pass | security-auditor | stays as ruled: only if a later change touches `relink-service.ts` or `relink-walk.ts` |
| P07: M1 8 GB perf run (T-025, before P09); code-reviewer confirm of fix rounds 2 and 3 inside the P08 review; T-040 vertical-canvas test | as in the previous entry | unchanged |

Limits of the evidence. The 20 integration loops ran on an awake Mac and show no regression; the old failure was intermittent, so they support the diagnosis but do not prove it alone. The sleep case rests on the debugger's reproduction (a clock-jump simulation, not a real suspend), the pmset log of 2026-11-20, and the 5 unit tests. The 2026-11-17 hang (943 s) fits the pattern but the power log does not reach back to it. `caffeinate -i` spawning during the loops was not observed; it is covered by `run-awake.test.mjs` (9 tests).

Next: owner decides T-041 option 1 or 2 so the fix lands before P08 is briefed. Separately, a person runs `npm run perf:locked -- tests/perf/preview-playback.spec.ts` on the M1 8 GB machine (T-025) to close P07 and add AC-015, AC-016.

## 2026-11-26 00:21 · close P08 (T-046) export core + segment export + security appendix
Owner accepted P08 on 2026-11-26 (`PROJECT_STATUS.md` row T-046, read only). Reports read: `reports/tester-261124-t046-p08-verify.md` (full run and the "AC-036 re-run (2026-11-25)" section), `reports/code-reviewer-261124-p08-export-review.md` (first review and "Re-review fix round 1"), `reports/security-auditor-261124-p08-export-audit.md` (first audit and "Re-audit fix round 1" plus the round 2 addendum), `reports/docs-manager-261125-post-p08-docs.md`, dev report `reports/fullstack-developer-261124-p08-export.md` (headings only; its numbers are self-reported and not used as evidence here).

Verification run (tester, all in `reports/tester-261124-t046-p08-verify.md`, 0 failed, 0 flaky):
| Command | rc | Result |
|---|---|---|
| `npm run typecheck`, `npm run lint` | 0, 0 | clean |
| `npm run test:unit` x3 | 0 each | 136 files, 1144 passed each (baseline 955, removed 0, renamed 0) |
| `npm run test:integration` | 0 | 21 files, 136 passed, 1 skipped (the AC-036 test, `BETO_LONG` only) |
| `npm run test:scripts` | 0 | 130 passed |
| `npm run e2e:locked` | 0 | 112 passed (baseline 107, removed 0) |
| `npm run perf:locked -- tests/perf/export-time.spec.ts` | 0 | 58.011 s, limit 150 s, Apple M2, load1 6.24 |
| `npm run perf:locked -- tests/perf/export-100-clips.spec.ts` | 0 | 62.143 s for 300 s timeline (limit 300 s), peak ffmpeg RSS 361 MB (limit 2 GB) |
| `npm run perf:locked -- tests/perf/preview-playback.spec.ts` | 0 | 2 passed, fps 29.95, seek p95 32.1 ms, no P07 regression |
| `npm run gate:release` | 0 | `no test hooks in .../out` |
| `BETO_LONG=1 ... npm run test:integration -- tests/integration/export/av-sync.test.ts` (2026-11-25) | 0 | 2 passed, 0 skipped, 667.5 s; run after the last source edit (latest mtime `run-job-steps.ts` Nov 24 20:18; `find src -newermt "2026-11-25 18:58"` empty) |
| `npm run gate:release` after the long run | 0 | `no test hooks in .../out` |

### Tasks and checks
| Phase | Task / check | Status | Evidence |
|---|---|---|---|
| 08 | Core steps 1-13 (presets, frame grid, `compileExport`, power blocker, job spec, service/IPC/quit guard, UI, e2e, gate) | done | tester run above: unit 1144 rc 0, e2e 112 rc 0, `gate:release` rc 0; gate greps: `rg setTimeout\|setInterval src/main/export` rc 1 (empty), `rg -- -safe src/shared/export-compiler src/main/export` rc 1, `rg 'filter_complex_script\|-/filter' src/main/export src/shared` rc 1, `@test-only-(begin\|end)` 2 lines |
| 08 | Segment export S1-S11 (plan, `runJobSteps`, runner additions, cleanup, seams, perf) | done | integration seam tests x4 pass (`segment-seams.test.ts`), `segment-cleanup` and `segment-frame-count` pass, perf 100 clips rc 0 (62.1 s, 361 MB); `job-runner.ts` 190 lines |
| 08 | Security appendix (S-01 filter schema, C-1 filter policy, stderr/paths out of payload, spawn flags, S-03 output identity) | done | `output-identity.test.ts` (9) pass; e2e `test_export_ffmpeg_failure_payload_has_reason_no_stderr_no_paths` pass; auditor first audit "Checked, no finding": filter schema, concat list, spawn policy, error payload held |
| 08 | Review: H-1, M-1, M-2, L-1..L-6 | done | code-reviewer Re-review: 0 Critical, risk low, all closed (mutation-checked); new Low N-1, N-2 closed in fix round 2 per the dev report only (no reviewer pass on that round); the tester confirms the N-2 style defect is fixed only in `export-ui-flow-guards.test.ts` |
| 08 | Audit: S-01 (High), S-02, S-03, S-04 | done | auditor Re-audit: MERGE_WITH_FOLLOWUP, S-01..S-04 closed, 0 Critical/High/Medium; tester `part-file-safety.test.ts` x4 real ffmpeg pass, 9 unit pass |
| 08 | Audit: S-05 and R-02 (`cache:clear` vs starting export) | done, no auditor re-check of the fix | fix round 3 (dev report): RED then green; tester ran `test_cacheClear_accepted_first_then_export_starts_during_clear_keeps_the_export_temp_dir` (inside unit 1144 rc 0). The round 3 edit (`cache-manager.ts`) was not re-audited by security-auditor, whose last pass is the round 2 addendum |
| 08 | Docs after P08 | done | `reports/docs-manager-261125-post-p08-docs.md`: ADR-004, TECHNICAL_DESIGN, SYSTEM_ARCHITECTURE, API_CONTRACT note (no contract version change) |

### Success criteria (phase-08 core, segment, security files)
| Criterion | Status | Evidence |
|---|---|---|
| Core steps 1-13, S1-S11 PASS | met | see tasks above |
| AC-012, 013, 014, 029, 031, 032, 033, 037 PASS (core file) | met as a test run; AC-031 and AC-030 see the AC table | tester AC map |
| AC-030 PASS "(M2; M1 in T-025/P14)" | met on M2 only | 58.011 s on M2 |
| AC-036 PASS with `BETO_LONG=1` | met | rc 0, 2 passed, 667.5 s |
| Old `tests/unit/main/jobs/**` pass unchanged | met | baseline names removed 0, renamed 0; unit 1144 rc 0 |
| Security: unit export-compiler and jobs, `output-identity`, `e2e:locked -- tests/e2e/export`, `test:scripts` PASS; `@test-only` 2 lines; `filter_complex_script` grep empty | met | tester runs and gate greps above |

### Acceptance criteria
| AC | Status | Evidence |
|---|---|---|
| AC-012 trim head 15 / tail 10, codes exact | verified | integration `test_export_trim_head15_tail10_first_last_frame_codes_exact` (`frame-accuracy.test.ts`), integration rc 0; also `test_export_clip_edges_1us_off_grid_codes_exact`. State leg already met in the P05 entry |
| AC-013 split, no duplicate, no gap | verified | `test_export_split_at_playhead_codes_strictly_consecutive_no_dup_no_gap` (same file) plus seam test `test_exportSegments_every_seam_frame_codes_consecutive_no_dup_no_drop` |
| AC-014 ripple delete, no black frame | verified | `test_export_ripple_delete_B_no_black_frame_between_A_and_C` (same file) |
| AC-029 three presets, h264+aac, size, CFR, mp4 | verified | `test_export_three_presets_ffprobe_h264_aac_size_fps_cfr_mp4` x3 (1080p, 720p, vertical1080), `presets-quality.test.ts`, pass x3 |
| AC-030 5 min 1080p30, at most 150 s | partial | `test_perf_export_5min_1080p30_2tracks_le_150s` passes, 58.011 s on M2 (limit 150 s). Open legs: M1 8 GB run (T-025 / P14, as the plan says), and the AC's 10 text layers and 50 cues (P10 not built; project is 30+10 clips of the coded fixture). Not counted until both are closed |
| AC-031 high bitrate above low, both play in QuickTime | partial | `test_export_quality_high_avg_bitrate_gt_low` passes (ffprobe leg). The QuickTime playback leg is a manual check kept in P14 (tester and phase step 8). Not counted until done |
| AC-032 progress at least 1/s, cancel at most 2 s, no part or segment files | verified | e2e `test_export_progress_ge_1_per_s_cancel_at_50pct_stops_le_2s_no_part_no_segment_files` (10.1 s), integration `test_exportSegments_cancel_in_segment2_no_seg_files_no_tmp_dir_no_part`, e2e 112 rc 0 |
| AC-033 SIGKILL gives `FFMPEG_CRASHED`, UI alive, project unchanged, re-export | verified | e2e `test_export_ffmpeg_sigkill_shows_FFMPEG_CRASHED_ui_responsive_project_unchanged_can_reexport` (16.3 s) and integration `test_exportSegments_sigkill_in_segment2_FFMPEG_CRASHED_tmp_cleaned`, both pass |
| AC-036 60 min beep and flash, offset at most 1 frame | verified | `test_export_60min_beepflash_av_offset_le_1_frame`: skipped in the normal run, then run on the final code with `BETO_LONG=1`, rc 0, 2 passed, 0 skipped (tester "AC-036 re-run (2026-11-25)") |
| AC-037 5 min VFR, offset at most 1 frame, CFR output | verified | `test_export_vfr_5min_av_offset_le_1_frame_output_cfr` (`av-sync.test.ts`, 11 seams), pass in the normal run and the long run. The fixture is a synthetic VFR file; the real phone VFR clip is an extra check set by PM ruling Q3 for P14, not part of the plan's AC-037 test |

AC coverage after this run (42 AC in the plan): verified 17: AC-002, AC-003, AC-004, AC-009, AC-041, AC-007, AC-011, AC-005, AC-006 (9 as of the previous entry) plus AC-012, AC-013, AC-014, AC-029, AC-032, AC-033, AC-036, AC-037 (8 added now). Held by this ledger's own rule (a named leg is open): AC-030 (M1, text and cue legs), AC-031 (QuickTime leg), AC-015 and AC-016 (M1 8 GB run, T-025). Partly verified with a named leg open: AC-001 (preview canvas leg, T-040), AC-008, AC-010, AC-030, AC-031, AC-040. AC-039 (P01) and AC-034 (P02) were not reconciled in this run.

Phase status: 00 done · 01 done · 02 done · 03 done · 04 partial · 05 partial · 06 done · 07 partial · 08 done · 09 pending · 10 pending · 11 pending · 12 pending · 13 pending · 14 pending

Phases done 6/15 (was 5/15).

Deviations (all from the dev report or the PM rulings it records; recorded, not re-planned):
- Added a fail-closed frame-count check (`ffprobe nb_frames`) after every segment, error `segment-frame-count` (PM ruling on reviewer M-2); not in the phase text. Evidence: `test_export_segment_shorter_than_planned_fails_with_segment_frame_count_and_leaves_nothing`, pass.
- `cache:clear` no longer touches `export-tmp`; leftovers go only at startup (fix round 3, R-02). Side effect: "clear all" does not free a leftover export-tmp until the next launch. Evidence: `cache-manager.test.ts` now expects `freedBytes` 20 (was 21); its title still says "all scope removes everything" (T-050).
- `tests/e2e/export/startup-sweep.spec.ts` sits outside the phase's owned list (PM ruling: keep, only test of the `index.ts` wiring).
- Input caps (64 video per segment, 256 audio) enforced in `compileExport` only, not in the project schema; rasters refused until P10 (S-03).
- `QUALITY_MAP` 45/60/70 stays provisional until the P14 phone-clip bench (PM ruling Q1).
- AC-030 was measured on the coded fixture project (30+10 clips), not the 5 min VFR file and without text or cues (dev ruling 15).
- Additive `logCode()` beside `errorCode()`; the P04 switch is T-048.
- Plan files `plan.md` and `phase-08-*.md` still read `pending` and unticked; not edited (progress-only mode). `<WS>/.claude/state/plan-attestations/` does not exist, so no hash to refresh.

Untracked / unreported: the brief says the repo has no git diff range, so no `git status` was taken (a `.git` directory does exist in the repo root; not used). Tester wrote its outputs under the session scratchpad `.../scratchpad/t046/`; `reports/test-name-baselines/unit-names-261126.txt` exists (the tester refresh the PM dispatched; no report for it was read). Owner item from `PROJECT_STATUS.md`: delete stray `/tmp/dummy`. Orphan fake-ffmpeg pids 90723, 90737, 90738, 90739, 90741, 90745, 90746 still alive per tester (not touched).

Blockers: none for P08.

Open items, none of them blocks P08:
| Item | Owner | What closes it |
|---|---|---|
| T-049 single-instance lock (`app.requestSingleInstanceLock()`; audit R-01: a 2nd instance's startup sweep kills a running export). P2, before the first build users run | fullstack-developer | e2e: 2nd launch exits and the running export survives |
| T-047 quadratic overlap check in `project-constraints.ts:76`, now also on `export:start` (audit S-06, Low, pre-existing P03). P3 | fullstack-developer | unit test with a large project under a time limit |
| T-048 P04 `job-runner.ts` and `job-finalize.ts` log `errorCode()` (falls back to `err.name`); switch to `logCode()`, update 2 pinned P04 tests. P3 | fullstack-developer | P04 unit tests green, no `"code":"Error"` in logs |
| T-050 add `%s` to `it.each` titles in `part-file-safety.test.ts`; rename the `cache-manager.test.ts` title; refresh name baselines. P3 | tester / fullstack-developer | unique titles, unit count unchanged, rc 0, baselines refreshed (a `unit-names-261126.txt` file already exists; no report seen) |
| T-051 confirm the `VALIDATION_ERROR` reason list in `docs/API_CONTRACT.md` (note at :152-156) against `src/shared/ipc-contract.ts` and the IPC router; mention exports in the `JOB_RUNNING` row (:122) and the `cache:clear` row (:75). P3, before P09 | docs-manager | every reason code in code appears in the doc with file and line |
| P14: 200-clip fd check (Q-S4 / PM ruling Q2) | tester / performance-engineer | measured run with 200 clips; fallback one input per asset plus `asplit` if it fails |
| P14: real phone VFR clip in the AV-sync check (PM ruling Q3), input from `BETO_REAL_MEDIA_DIR` | tester | AC-037 style run on a real clip, offset at most 1 frame |
| P14: 64 inputs per segment at 4K HEVC (audit R-02 follow-up, PM ruling), re-tune caps and UI text for `too-many-inputs` and `segment-frame-count` | performance-engineer | measured memory and fd at the cap |
| P14: QuickTime playback of Low and High exports by hand (AC-031 leg) | owner | both files play in QuickTime |
| P14: quit-while-exporting "cancel and quit" manual check (only the unit test covers it; e2e covers "continue") | owner | manual quit during an export, app and job behave as the dialog says |
| P14 and T-025: AC-030 on M1 8 GB plus text and cue legs after P10 | owner / tester | `npm run perf:locked -- tests/perf/export-time.spec.ts` on M1 8 GB and the full project |
| P14: `QUALITY_MAP` bench on a phone clip (PM ruling Q1) | fullstack-developer | `bash spike/ffmpeg/bench-oq013.sh <clip>`, adjust the map |
| Dev follow-up: move `measureAvOffsetFrames` to `tests/support/av-sync.ts` and exclude it in `tsconfig.web.json` | fullstack-developer | typecheck and lint rc 0 after the move |
| Hardening note (auditor, not scored, no ticket): `sweepExportTmp` follows a symlink at `export-tmp` itself; optional `lstat` check | fullstack-developer | decision to implement or accept |
| Fix round 3 has no security-auditor re-check | security-auditor | only if the owner wants one; tester ran its test |
| Split `tests/unit/renderer/preview/playback-controller.test.ts` (293 lines, pre-existing) | fullstack-developer | file under 200 lines |
| P07 items from the previous entries (M1 8 GB run T-025, T-040) and T-041, T-042, T-034 | as in the earlier entries | unchanged by this run |

Limits of the evidence. Single runs: AC-036 once (667.5 s, load 4.5 to 6.6), the three perf specs once each. Load1 was 6.24 at the AC-030 run, so 58.0 s is a loaded-machine figure. The code-reviewer's last pass covers fix round 1 plus the N-1 and N-2 round 2 changes as recorded in the dev report; I read the re-review section, not a separate round 2 reviewer report. The mutation checks cited are the reviewer's, not repeated.

Next: owner or PM dispatches T-049 before the first user build, and T-051 before P09 is briefed; P09 can start from the phase status line above (depends on P05, P06, P07, P08: P05 and P07 are still `partial`).
