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

## 2026-11-27 14:30 · reconcile 09a (T-055), T-025 (perf on the reference machine) and P09 (T-058)

Reference machine for every row below: Apple M2 16 GB, 8 cores, macOS 15.7.4 (`sysctl` in `reports/tester-261127-t025-m2-perf.md`); owner decisions 2026-11-27 in `PROJECT_STATUS.md`: M1 8 GB not supported or verified, the x1.4 safety factor dropped, thresholds apply as written. Entries above this one stay as written (history).

Evidence base. (1) T-025: `reports/tester-261127-t025-m2-perf.md`, `npm run perf:locked -- <spec>` three times per spec, every run rc 0; typecheck rc 0, lint rc 0, unit rc 0 (147 files, 1231 passed). (2) 09a: `reports/tester-261126-t055-final-verify.md` (last green after fix round 2): typecheck 0, lint 0, unit 1231, integration 139 passed + 1 skipped (`BETO_LONG` gate), scripts 130, e2e 115, perf preview 2 and export 1, `npm run gate:release` rc 0, one independent mutant red. (3) P09: `reports/tester-261127-t058-verify.md` (full run: unit 1235, integration 147 + 1 skipped, scripts 130, e2e 117, golden 3 passed x2, perf preview, gate rc 0, 2 mutants red) and `reports/tester-261127-t058-fix1-verify.md` (after fix round 1: typecheck 0, lint 0, unit 1238, integration golden 8, golden 3 passed x2, e2e integration 2, gate rc 0). The fix-round-1 re-run was scoped by the caller (no full integration, e2e, scripts, perf); fix round 1 touched only `tests/golden/**`, `tests/unit/golden/**`, `tests/integration/golden/**`, `tests/e2e/integration/**` (dev report "Fix round 1"; I read that list, I did not diff), so the full-suite counts above stand for the rest of the tree.

### 09a (T-055), phase file `phase-09a-preview-still-frame-from-source.md`
| Criterion | Status | Evidence |
|---|---|---|
| S-1 export graph unchanged by the `clipSourceChain` refactor | met | pin test `test_exportCompiler_two_track_segment_graph_unchanged_by_refactor` green before and after the refactor (dev report step 1, rc 0); unit 1231 rc 0 (t055-final-verify) |
| S-2 still frame equals the export frame | met | integration `test_stillFrame_1080p_h264_frame_codes_equal_export_20_of_20` and `test_stillFrame_4k_hevc_vfr_frame_codes_equal_export_and_ssim_ge_095` inside integration 139 + 1 skip rc 0 (t055-final-verify); e2e `tests/e2e/preview/still-frame.spec.ts` inside e2e 115 rc 0 |
| S-3 SSIM still vs export at least 0.95 without Electron | met | `still-frame.test.ts` 3/3 rc 0 three more times in T-025: SSIM min 0.99147 (1080p), 0.988917 (4K HEVC VFR) |
| NFR-004 base case 1080p at least 0.95 (phase step 11) | met, closed by P09 step 7 | `tests/golden/baseline-cuts.spec.ts`: min SSIM 0.991551 and 0.991731, see P09 table. Step 11 was "not run" in the dev report because `tests/golden` did not exist then |
| AC-015/016 no regression | met | t055-final-verify: 29.97 fps, 1 dropped slot of 1799, seek p95 32.1 ms (flag level 64 ms); T-025: 29.95 fps median, p95 32.2 ms |
| No test hook in the release build, children die on quit | met | `npm run gate:release` rc 0 (t055-final-verify, t058-fix1-verify); e2e `still-quit-kills-decode.spec.ts`: red when `installCancelOnQuit(app, stills, log)` is deleted in a scratch copy (rc 1), green on the repo (rc 0) |
| Review chain | closed | code-reviewer `reports/code-reviewer-261126-t055-phase-09a-review.md` (round 0), `...-fix-round-1-review.md` (0 Critical/High, round-0 items closed), `...-fix-round-2-review.md` (risk low, 0 Medium/High, typecheck rc 0, lint rc 0, 165/165 targeted unit, 14 of 14 mutants red); security-auditor `reports/security-auditor-261126-t055-still-frame-audit.md` then `...-fix-round-1-reaudit.md` CLEAN (S-01..S-03 closed, 9 of 9 mutants red). Fix round 2 (owner decision B: strict `originalPath` only on `media:stillFrame`) has no auditor pass of its own; PM ruled none needed (stillFrame side unchanged since the CLEAN re-audit); the older channels are back at their round-0 state, tracked as T-056 (BACKLOG) |
Phase 09a: done. Phase file steps 0-12 all evidenced (11 via P09 step 7).

### T-025 on M2 (closes the "no M1 number" legs of P04, P05, P07)
| Item | Result (3 runs, rc 0 each) | Threshold | Reading |
|---|---|---|---|
| AC-008 proxy time, 4K HEVC 60 s | 8.98 s median, 9.12 s worst (`tests/perf/media-derived.spec.ts`, new) | at most 30 s | met on M2. Source is a 60 s HEVC clip built from the owner's real 4K H.264 phone clips and re-encoded; not a native iPhone HEVC file; app probe reports `isVfr: false` for it |
| AC-010 thumbnails and waveform after proxy | 1.07 s median, 1.09 s worst | at most 5 s | met on M2 |
| AC-040 drag, 200 clips (`project-scale.spec.ts`) | p95 15.5 to 16.0 ms at 50 px/s, 18.1 to 18.3 ms at 2 px/s (pointer to after-frame) | at most 100 ms | drag leg met on M2 |
| AC-015 (`preview-playback.spec.ts`) | 29.95 fps median, 29.89 worst, dropped 0.11 to 0.33 % | at least 28.5 fps (owner Q3, 2026-11-16), at most 5 % | met for the no-text variant; the AC text asks for 3 text layers |
| AC-016 | seek p95 32.2 ms median, 32.9 worst, 50 seeks | at most 200 ms | met for the same no-text project |
| AC-030 (`export-time.spec.ts`) | 57.62 s median, 58.11 s worst | at most 150 s | met for the coded fixture with no text and no cues; the AC asks for 10 text and 50 cues |
Load average 2.2 to 8.9 (shared machine); AC-008, AC-010, AC-030 numbers stayed within about 2 % between runs. Not covered by the spec: AC-040 "open at most 3 s" and AC-008 "asset in the bin at most 2 s" on the 60 s 4K clip (PM ticket T-057). No mutant of the new media spec (the smoke run failed once on a wrong assertion, which shows assertions run).

### P09 (T-058), phase file `phase-09-golden-ssim-harness-integration.md`, its 8 Success Criteria lines
| Criterion | Status | Evidence |
|---|---|---|
| G-1 unit golden | met | unit 148 files, 1238 passed, rc 0 (t058-fix1-verify); `tests/unit/golden/golden-frames.test.ts`, +3 tests in fix round 1, 0 names removed |
| G-2 integration golden | met | `npm run test:integration -- tests/integration/golden` rc 0, 8 passed (t058-fix1-verify) |
| G-3 harness self-check 20 of 20 | met | `npm run test:golden` via `with-out-lock.mjs` rc 0 twice, 3 passed each; `test_golden_harness_720p_single_clip_20_preview_and_export_frame_codes_match`: min SSIM 0.983918, preview and export frame codes match |
| NFR-004 base case min at least 0.95 | met | `test_golden_two_tracks_cuts_1080p_20_frames_ssim_ge_095` min 0.991551 (mean 0.992757); `..._boundary_frames_ssim_ge_095` (frames 59/60/119/120/149/150/239/240) min 0.991731; identical in both runs; fix round 1 added a source-frame-code assertion for preview and export (mutant "preview 1 frame late" red) |
| AC-010 display and cache | met, per asset kind | e2e `thumbnails-waveform.spec.ts` rc 0 (e2e integration 2 passed): thumbnails on the video clip, waveform on an audio clip, reopen spawns no ffmpeg (`spawnCount - stillFrameCount` delta 0; fresh-cache mutant gives 7). A video clip's own audio draws no waveform in the timeline (`TimelineItemView.tsx:63-67`); PM ruled per-kind acceptable (medium) |
| G-4 import to export | met | e2e `import-place-export.spec.ts` rc 0; fix round 1 decodes the whole export (`status` 0 and empty stderr; flipped-bytes mutant red) |
| NFR at most 3 min per case on M2 | met | Playwright time per case 14.0 s, 11.4 s, 6.3 s (run 1 of fix-1 verify); suite 32.0 s and 32.2 s |
| No test hook, no temp litter | met | `npm run gate:release` rc 0 (last Electron run); `ls $TMPDIR` shows no `beto-golden-*` or `beto-frames-*` (tester, listing only) |
Review chain: code-reviewer `reports/code-reviewer-261127-t058-phase-09-review.md` (0 Critical/High, M1 vacuous decode check, M2 SSIM-only margin, M3 spread unpinned, 12 Low), owner approved fix round 1, `reports/code-reviewer-261127-t058-fix1-review.md` closure table: M1-M3 and the approved Lows closed, risk low, 0 Critical/High, new Low N1-N3. Dev's own fix-1 mutation logs were read by the reviewer, not re-executed by the tester (tester says so). L7, L8, L10, L11, L12, N1-N3 and the golden-output location go to T-059 (BACKLOG).
Phase 09: done.

### Phases whose only open leg was "no M1 number"
| Phase | Criterion that kept it partial | Status | Evidence |
|---|---|---|---|
| 04 | phase file: "AC-008 (CFR + 2 s), AC-009, AC-010 (cache) PASS; perf numbers recorded for P14"; perf legs had no measurement | done | CFR and 2 s legs and the cache leg were met in the 2026-11-15 entry; timings now in the T-025 table (proxy 8.98 s, derived 1.07 s). No other P04 leg was open in the earlier entries |
| 05 | "p95 drag 200 clips at most 100 ms on reference machine (M2 16 GB)" | done | T-025 table: p95 at most 18.3 ms, `project-scale.spec.ts` 3 of 3 runs rc 0 |
| 07 | "Perf AC-015/016 reach the threshold on M2 16 GB (no text yet); numbers recorded for P14" | done | T-025 table and t055-final-verify, t058-verify (29.90 fps, p95 31.9 ms), all rc 0. T-045 (frame counter) was done 2026-11-24 (`reports/tester-261124-t045-verify.md`) |
These three flip because the phase files themselves name M2 16 GB (planner pass 2026-11-27) and the owner decision names them. The AC-level legs that remain open are listed next, not hidden by the phase flip.

### Acceptance criteria (42 in the plan)
| AC | Status | Evidence / open leg |
|---|---|---|
| AC-010 thumbnails and waveform at most 5 s, then cache | verified (moves) | display and cache: P09 e2e (rc 0); time: T-025 1.07 s median, 1.09 s worst vs 5 s; cache: integration `test_derived_second_request_hits_cache_no_spawn` (2026-11-15 entry). Per asset kind, see P09 table |
| AC-008 | partly met, not counted | met: CFR proxy (integration), asset in bin at most 2 s on the fixture (e2e), proxy 8.98 s vs 30 s on M2. Open: bin at most 2 s with metadata on the 60 s 4K clip not measured; the 60 s clip is a re-encode, not a native iPhone HEVC VFR file. Closes with T-057 (and the owner's native clip at P14) |
| AC-040 | partly met, not counted | met: drag p95 at most 18.3 ms vs 100 ms on M2. Open: "open at most 3 s" rests on main-process unit `test_projectService_open_200clips_le_1000ms` (23 ms); open to first timeline paint is not measured. Closes with T-057 |
| AC-015, AC-016 | partly met, not counted | met on M2 for 2 video + 2 audio tracks, no text (29.95 fps, p95 32.2 ms). Open: the AC lists 3 text layers; PM ruling 2026-11-27 keeps both "not yet met" until the 3-text variant is measured at P14 |
| AC-030 | partly met, not counted | 57.62 s median vs 150 s on M2 for 30+10 coded clips. Open: 10 text and 50 cues (P10, measured at P14) |
| AC-031 | partly met, not counted | ffprobe bitrate leg met (P08 entry). Open: QuickTime playback by hand (P14, owner) |
| AC-001 | partly met, not counted | file shape met (P03). Open: vertical preview canvas test, T-040 (BACKLOG); P09 added none |
| AC-039, AC-034 | not reconciled | P01 and P02 ACs, not in this run |
AC verified: 18 of 42 (was 17): AC-002, 003, 004, 009, 041, 007, 011, 005, 006, 012, 013, 014, 029, 032, 033, 036, 037 (17 as of the 2026-11-26 00:21 entry) plus AC-010 (added now). If T-057 closes both legs, AC-008 and AC-040 add 2 (20). AC-015, AC-016, AC-030, AC-031 wait for P14, AC-001 for T-040.

Phase status: 00 done · 01 done · 02 done · 03 done · 04 done · 05 done · 06 done · 07 done · 08 done · 09 done · 09a done · 10 pending · 11 pending · 12 pending · 13 pending · 14 pending

Phases done 10/15 numbered phases (was 6/15: 04, 05, 07, 09 added); 09a is the extra sub-phase, also done.

Deviations (from dev reports and PM rulings; recorded, not re-planned):
- 09a: `clipSourceChain` input has an optional `durationUs` (export's `-t` can differ from `frameToUs(frames)` by 1 us); `STILL_DEBOUNCE_MS` 250; `PreviewDebugInfo.stillErrors` optional because `engine-debug.ts` is outside OWNED; new file `src/renderer/preview-engine/gl-upload.ts` from fix round 1; IPC contract 2 to 3, channel `media:stillFrame`. Fix round 2 (owner decision B): path bound only on `media:stillFrame`, older channels unchanged. Evidence: `reports/fullstack-developer-261126-t055-phase-09a.md`, `reports/code-reviewer-261126-t055-fix-round-2-review.md`.
- P09: extra files `tests/e2e/integration/integration-helpers.ts` and `tests/golden/golden-codes.ts` (inside owned dirs, not in the phase file list); PM-requested boundary-frame case added; reopen check subtracts `stillFrameCount` (owner 2026-11-26); AC-010 per asset kind (R2). Evidence: `reports/fullstack-developer-261127-t058-phase-09.md`.
- The Key Insights line in the P09 phase file ("1080p base case almost surely fails", spike min 0.82) described pre-09a code; measured min is 0.9916. Phase file not edited.
- `plan.md` rows for 09 and 09a already read "done" (edited by the PM before this entry; the evidence above now backs them); rows 03 to 08 still read "pending" and phase files are unticked. Not edited (progress-only mode); `<WS>/.claude/state/plan-attestations/` does not exist, so no hash to refresh.

Untracked / unreported: repo has no usable git range, no `git status` taken. New files named in reports: `tests/perf/media-derived.spec.ts`, `tests/perf/support/real-media-source.ts`, `tests/golden/*` (5 files), `tests/unit/golden/golden-frames.test.ts`, `tests/integration/golden/golden-frames.test.ts`, `tests/e2e/integration/*` (3 files); name baselines `reports/test-name-baselines/{unit,e2e}-names-261126d.txt`, `{unit,e2e,golden}-names-261127.txt`. A 60 s HEVC test source sits in `$TMPDIR/beto-perf-media/` (outside the repo, reused by design). `out/` is a release build after `gate:release`. 85 stale `beto-*` directories in `$TMPDIR` from other suites (tester, listing only, not traced). Stray `/tmp/_x/`, `/tmp/_ignore_none` from reviewers. Orphan fake-ffmpeg pids 90723, 90737 to 90746 are still on the host (not touched).

Blockers: none for any phase. The next phases by dependency: P10 and P12 (depend on P09, now done; `runGoldenCase` is ready) and P11 (P07 and P08 done). P13 depends on P02 and P04 (both done).

Open items, none of them blocks a phase:
| Item | Owner | What closes it |
|---|---|---|
| T-057 AC-040 open at most 3 s and AC-008 bin at most 2 s on the 60 s clip, mutant of `media-derived.spec.ts` in a scratch copy, code-review of the two new perf files, low ticket on the 1 % VFR heuristic | tester, code-reviewer | spec runs rc 0 on M2, mutant red; then AC-008 and AC-040 count (20 of 42) |
| T-049 single-instance lock, before the first build users run | fullstack-developer | e2e: 2nd launch exits, running export survives |
| T-040 vertical preview canvas test (AC-001) | fullstack-developer | e2e red with forced 16:9, green as built |
| T-056 bound `originalPath` on the older channels per asset (owner decision needed) | owner, fullstack-developer | per-asset refusal without breaking relink or derived |
| T-059 P09 Low debt (L7, L8, L10, L11, L12, N1-N3, golden output location before P10 and P12) | fullstack-developer | each item closed with evidence |
| P10 brief: test overlays held across `ensure` (09a review round 1 Low 2); `want([r, r])` decodes twice; `stillErrors` required when `engine-debug.ts` is next owned | fullstack-developer | per item |
| P14: AC-015, AC-016 with 3 text layers; AC-030 with 10 text and 50 cues; AC-031 QuickTime check; native iPhone HEVC clip for AC-008 (owner supplies one 60 s clip) | tester, owner | measured runs on M2 after P10 |
| Earlier P06 and P08 items stay as in their entries: T-034, T-042, T-018 (P06 undo does not re-flag missing), T-047, T-048, T-054, the P14 fd and QuickTime checks, optional real-sleep run | as in those entries | unchanged by this run |
| Owner clean-up: stray `/tmp/dummy`, `/tmp/_x/`, `/tmp/_ignore_none`; 85 stale `beto-*` temp dirs (decision) | owner | deleted or left on purpose |

Limits of the evidence. T-025 perf: 3 runs per spec on a shared machine (load 2.2 to 8.9), no quiet-machine number. P09 fix-1 re-run was scoped, full-suite counts come from the earlier t058-verify run. Mutation results cited are the reviewers' and testers' own; I repeated none, ran no suite, no Electron, no e2e, no golden. I read the 09a round-0 review and audit through `PROJECT_STATUS.md` T-055 and the round-1 and round-2 report heads, not in full.

Next: PM briefs P10 and P12 (golden harness ready) and P11; tester closes T-057 to take AC-008 and AC-040 to verified (20 of 42); T-049 before any user build.

## 2026-12-03 22:02 · reconcile P10: 10a, 10b, 10c (T-060)
Mode: `plan.md` status column of rows 10a, 10b, 10c only (owner approved 2026-12-03). `<WS>/.claude/state/plan-attestations/` does not exist (checked), so no hash to refresh. No suite, Electron, e2e or golden run by me. Counts and mutant results below are quoted from the named reports.

| Phase | Task / AC | Status | Evidence |
|---|---|---|---|
| 10a | Q3, 0, A1-A3, B4-B8, 9 (11/11 plan tasks) | done | `reports/fullstack-developer-261127-t060-phase-10a.md` (Completion round, Fix round 1). Tester re-verify (`reports/tester-261127-t060-phase-10a-verify.md`, section "Re-verify after fix round 1"): typecheck 0, lint 0, unit 1342, integration 150 + 1 skip, e2e 117, golden 3 (min SSIM 0.991551 / 0.991731 / 0.983918), `gate:release` 0. Review: `reports/code-reviewer-261127-t060-phase-10a-review.md`, "Re-review after fix round 1": 0 Critical, risk low. Docs: `reports/docs-manager-261127-t060-10a-contract-fix.md` |
| 10a | S-03 closed (no `rasters-unsupported`) | done | tester re-verify item (3): `rg -n "rasters-unsupported" docs/API_CONTRACT.md src` rc 1 (no hit); `IPC_CONTRACT_VERSION = 4` read in `src/shared/ipc-contract.ts:10` by me |
| 10b | C1-C4, D5-D8, 9 (9/9 plan tasks + owner addition A, export dialog wiring) | done | `reports/fullstack-developer-261127-t060-phase-10b.md` Fix rounds 1-5. Tester re-verify after rounds 1-3 (`reports/tester-261129-t060-phase-10b-reverify.md`): unit 1477, integration 157 + 1 skip, e2e 143 x2, golden 3, gate 0; 83 of 104 valid mutants killed. Rounds 4-5 (dev, Fix round 5): unit 1486, integration 160 + 1 skip, e2e 3 x 148 rc 0, 0 `test.fail`. Final tree (10c only added golden files) re-run by tester in `reports/tester-261130-t060-phase-10c-verify.md`: unit 1486, integration 160 + 1 skip, e2e 148, gate 0 |
| 10b | Reviews | done | code re-review `reports/code-reviewer-261129-t060-phase-10b-rereview.md`: 0 Critical, 0 High, risk medium (M1 = e2e hang, now T-061). UI: `reports/ui-ux-designer-261129-t060-phase-10b-recheck.md`, `reports/ui-ux-designer-261130-t060-phase-10b-confirm.md`: 0 High, 0 Medium, 3 new Low. Fix rounds 4-5 have a UI confirm but no code-reviewer pass |
| 10c | Steps 1-5, golden 12 cases (9 in `text-subtitles.spec.ts`) | done | `reports/fullstack-developer-261130-t060-phase-10c.md` Fix rounds 1-3: golden full run x2 = 12 passed, min SSIM equal in both runs, typecheck 0, lint 0, `gate:release` 0. Tester: `reports/tester-261130-t060-phase-10c-verify.md` first run (golden 10 x2 rc 0, e2e 148, unit 1486, gate 0), re-verify after round 1 (golden 12 passed rc 0), Final mutation audit and Re-audit after fix round 3 (9 passed on a scratch copy of the current tree) |
| 10c | Mutation audit (scratch copy, WS sha256 unchanged) | done | killed: M1, M6, M7, P2 position, F3a Regular load fail, S4 half size, R6b preview swap, R6a shared cue swap at 749/750 (per-cue width pin), RCLOSED, RFLOOR. Survived the golden: M2 outline scaling, REARLY overlap rule (killed by 4 unit tests, full unit run rc 1 on the mutant), F3b (Regular replaced by Bold; not re-run after round 3) |
| 10c | Review | done | `reports/code-reviewer-261130-t060-phase-10c-review.md`: re-review after round 1: 0 Critical, 0 High, 1 Medium (R1 default-style glyph proof), risk medium. R1, R2, R3, R4 closed by dev round 2 and R6 by round 3 (dev report; tester P2/S4/R6a kills back it). No code-reviewer pass after rounds 2-3 |
| 10 | docs merge | done | `reports/docs-manager-261202-t060-p10-merge.md` (FRD FR-015/018, BRD A-007, `API_CONTRACT.md`, `TECHNICAL_DESIGN.md`, ADR-005 note); contract stays v4 |
| 10 | AC-017 text 1080p, 20 frames, SSIM >= 0.95, text only in its range | verified | golden `test_golden_vietnamese_text_1080p_20_frames_ssim_ge_095` (20 frames, min SSIM 0.992778), `test_golden_text_over_cut_boundary_frames_ssim_ge_095` (0.992878), `test_golden_text_only_inside_range_vs_no_text_export` (0.991830 / 0.991627), `test_golden_vertical1080_text_ssim_ge_095` (0.996091); `reports/tester-261130-t060-phase-10c-verify.md`, golden rc 0. Limits: golden uses white bold text only, so colour and outline width are guarded by unit tests (10b audit: cache key 10/10, outline scaling 10/10 killed); M2 outline scaling survives the golden; F3b |
| 10 | AC-018 SRT 100 cues, 2 bad -> 98 cues, ms x 1000, warning lines | verified | unit `test_srt_parse_100_cues_2_bad_returns_98_cues_and_2_line_warnings`, `test_srt_ms_to_us_is_exact_times_1000` (`tests/unit/shared/srt/srt.test.ts`); e2e `test_srt_import_100_cues_2_bad_shows_98_and_warns_lines` (`tests/e2e/subtitles/subtitles.spec.ts`); unit 1486 and e2e 148 rc 0 in `reports/tester-261130-t060-phase-10c-verify.md`; ms-to-us mutants killed (10a tester) |
| 10 | AC-019 edit cue text and time, preview shows it, undo restores | verified | e2e `test_cue_edit_text_and_shift_time_preview_shows_new_text_in_new_range_undo_restores` (`subtitles.spec.ts`), e2e 148 rc 0 (same tester run); start-shift mutants 9 of 10 killed, 1 equivalent (`reports/tester-261129-t060-phase-10b-reverify.md` section 3, D5) |
| 10 | AC-020 export SRT, re-import gives the same cues | verified | unit `test_srt_serialize_then_parse_same_cues`; e2e `test_srt_export_then_reimport_same_cue_list` (`subtitles.spec.ts`); same tester runs rc 0 |
| 10 | AC-021 burn-in on: cue shown, SSIM >= 0.95; burn-in off: no subtitle | verified | golden `test_golden_burnin_on_cue_frames_across_segment_cut_ssim_ge_095` (0.990397, cue width pinned per frame), `test_golden_burnin_plan_cuts_segment_at_frame_750`, `test_golden_burnin_off_export_has_no_subtitles` (export equals no-cue export, 0.991351; with-cue vs off 0.951486 by design), `test_golden_burnin_default_subtitle_style_box_ssim_ge_098` (0.992774); integration `cues_on_both_sides_of_a_segment_cut` (`text-overlay-burn.test.ts`); tester re-audit after round 3: R6a, RCLOSED, RFLOOR killed |
| 10c | Step 5 perf legs (`export-time`, `preview-playback`) | partial | dev single run only: AC-030 58.125 s, AC-015 29.936 fps, AC-016 p95 32.0 ms; tester did not re-run perf (by order). `export-time.spec.ts` has no text overlays |
| 14 | AC-030 export with 10 text and 50 cues (`-loop 1` cost) | open, moved to P14 | no measurement with text in any report; phase 10c Risk Assessment already defers it to P14 |

Phase status: 00 done · 01 done · 02 done · 03 done · 04 done · 05 done · 06 done · 07 done · 08 done · 09 done · 09a done · 10a done · 10b done · 10c done · 10 done · 11 pending · 12 pending · 13 pending · 14 pending

Phases done 11/15 numbered phases (was 10/15; 10 added; 10a, 10b, 10c are its sub-phases, all done; 09a, the extra sub-phase, also done).
AC verified: 23 of 42 (was 18; added AC-017, AC-018, AC-019, AC-020, AC-021). List: AC-002, 003, 004, 009, 041, 007, 011, 005, 006, 012, 013, 014, 029, 032, 033, 036, 037, 010, 017, 018, 019, 020, 021. If T-057 closes both legs, AC-008 and AC-040 add 2 (25). AC-015, AC-016, AC-030, AC-031 wait for P14 (3 text layers, 10 text and 50 cues, QuickTime), AC-001 for T-040. Not counted from earlier entries: AC-039, AC-034 (not reconciled).

Deviations (from dev reports and owner decisions; recorded, not re-planned):
- IPC contract v3 to v4 (`dialog:openSubtitle`); SRT cap 20000 cues (`srt-too-many-cues`); import warnings cut at 200 silently (owner option A, no contract change). Evidence: `reports/fullstack-developer-261127-t060-phase-10a.md`, `reports/docs-manager-261127-t060-10a-contract-fix.md`.
- 10b: toolbar wraps to a second row below about 1700 px (79 px against 42 px, owner L8 = A); busy buttons use `aria-disabled` (owner N1); English UI only test-injected (locale switch to P14). Evidence: dev report Fix round 4-5, `reports/ui-ux-designer-261130-t060-phase-10b-confirm.md`.
- 10b: `tests/e2e/text/export-text-burn.spec.ts` created outside `tests/e2e/export/` (R2 in the dev report); 10c added `tests/golden/text-subtitle-pixels.ts`, a third file beyond the 2 named in the phase file (fix round 2, 153 lines, inside the owned folder).
- Phase files and `plan.md` rows for P03-P09a were updated earlier; rows 10a, 10b, 10c now read done. Phase files and checkboxes not edited.

Untracked / unreported: repo has no git. New files named in reports and not in a phase file: `tests/golden/text-subtitle-pixels.ts`, `reports/fullstack-developer-261127-t060-phase-10a-step3.patch` (applied in the 10a completion round). `golden-artifacts/` and `test-results/` are rewritten by golden runs (harness behaviour). 88 stale `beto-*` directories in `$TMPDIR` (tester listing, no deletion).

Blockers: none. Next by dependency: P11, P12 (P10 done), P13. P14 waits for 11, 12, 13.

Open items, none blocks a phase:
| Item | Owner | What closes it |
|---|---|---|
| F3b: Regular face silently replaced by Bold passes golden (T-059 ticket) | fullstack-developer, tester | upper bound on glyph pixels in the default-style case, mutant F3b re-run red |
| M2 outline scaling and overlap rule guarded by unit tests only | none (accepted at P10 close) | keep the unit tests; a golden with overlapping cues only if cues may overlap later (P14) |
| AC-030 with 10 text and 50 cues; AC-015, AC-016 with 3 text layers | tester | `perf:locked` on M2 with a text variant at P14 |
| Perf legs of 10c step 5 rerun by the tester | tester | one `perf:locked` run of the two specs, rc 0, numbers against T-025 |
| T-061 e2e hang after an app is force-killed with a held fake export (cause unproven) | debugger | cause proven; full e2e green 5x with the kill teardown |
| Code-reviewer pass on 10b rounds 4-5 and 10c rounds 2-3 | code-reviewer | short review of those diffs (optional) |
| Golden results hold on Apple M2 and VideoToolbox only; frame 250 margin 0.9937 against 0.99 | tester | re-run on other hardware if the gate flakes |
| T-059 additions from 10a, 10b, 10c reviews (L4, L5, M3 flaky `recent-round3` N02, UI Lows) | fullstack-developer | each item closed with evidence |

Limits of the evidence. I read the reports and the repo test files; I repeated no run. The final-tree golden (12 passed x2) and `gate:release` after fix round 3 are the developer's output (PM read the gate output per `PROJECT_STATUS.md`); the tester's independent runs on the final tree are the 10c first run (golden 10 x2), the round-1 re-verify (golden 12) and the scratch baseline (9 passed) of the re-audit. Mutation results are the testers' own.

Next: PM briefs P11 and P12 (golden harness and text rasterizer ready) and P13; tester closes T-057 (AC-008, AC-040 to 25 of 42); F3b and the perf rerun go with T-059 or P14.

## 2026-12-09 03:05 · reconcile P11 (11a, 11b), P12 (12a, 12b), T-065, P13a (T-068), T-070, P13b (T-072), docs update
Mode: progress-only. `plan.md` trimmed from 80 to 79 lines (Q1 detail moved to the note below; status column untouched). `phase-13b` step 3: `-R='=certificate leaf …'` became `-R='certificate leaf = H"<sha1>"'` (argv `-R=certificate leaf = H"<sha1>"`, same as step 2 and `verify-dist.test.mjs:46`; the doubled `=` is a codesign syntax error, dev measured). `<WS>/.claude/state/plan-attestations/` does not exist (checked), so no hash to refresh. I ran no test, build or install; counts, rc and mutants are quoted from the named reports. No git (not a git tree).
Moved from plan.md: Q1 (Apple Developer account + M1 8 GB + clean macOS 13) is history. Resolved 2026-11-27: no M1; reference machine for every performance criterion = Apple M2 16 GB (8 cores, macOS 15.7.4); M1/8 GB not verified, not promised; thresholds unchanged (`PROJECT_STATUS.md` Owner decisions 2026-11-27). Original text: Khuyến nghị "có trước ngày 1 spike", hệ quả "E5/AC-035 BLOCKED, rủi ro notarize dồn về P13", độ tin cậy cao.

Gate basis: `reports/tester-261209-full-run-2.md` (verdict red-preexisting): typecheck rc 0, lint rc 0, `test:unit` rc 0 (219 files, 1831 pass), `test:scripts` rc 0 (222 pass), `test:integration` rc 1 (195 pass, 1 fail, 1 skip; the one fail = `import.test.ts:144 test_proxy_vfr_5min_av_offset_le_1_frame`, `proxy 74%` after 110 s; same file alone rc 0, 25.7 s), `test:golden` rc 0 (18 pass), `e2e:locked` rc 0 (162 pass; run with `BETO_OUT_LOCK_DIR` set, see Deviations), `gate:release` rc 0 (`no test hooks`). The proxy fail is outside every file owned by these phases (import/proxy code unchanged). Full integration failed in 4 of the 6 full runs recorded in these reports (tester 261207, dev T-065 run 1, dev fix-round run 1, tester run 2); the other 2 full runs passed. Debugger is on it.

| Phase | Task / AC | Status | Evidence |
|---|---|---|---|
| 11a | gain/fade shared formula, export stage, preview, inspector (12 plan tasks) | done | `reports/fullstack-developer-261206-t062-phase-11a.md`; tester re-verify `reports/tester-261207-p11a-p12a-fix1-reverify.md` (unit 1622, integration 181 + 1 skip, e2e 151, golden 15, gate rc 0, green); review `reports/code-reviewer-261206-p11a-p12a-review.md` + owner gate 2026-12-07 (0 Critical/High); run 2 re-ran everything on the final tree |
| 11b | detach audio, no double playback, AV sync (6 plan tasks) | done | `reports/fullstack-developer-261207-t062-phase-11b.md` (integration audio 12 pass); `reports/tester-261207-p11b-p12b-verify.md` (12 mutants on 11b/12b, 12 caught); `reports/code-reviewer-261207-p11b-p12b-review.md` Re-review: 0 Critical/High, C1/H1/M1/M2/Q2 closed; PM condition (full run #2 with T-065 landed) met by run 2 apart from the unrelated proxy flake |
| 11 | AC-022 music bed | verified | `tests/integration/audio/music-bed.test.ts` in integration run (195 pass); dev measured video 300 s = audio 300 s, +3.07/+2.61/+3.00 dB at t=10/150/290 (min margin 0.61 dB at 150 s, `fullstack-developer-261206-t062-phase-11a.md:61`) |
| 11 | AC-023 gain -6 dB | verified | `tests/integration/audio/audio-export.test.ts`, same run; dev: delta within 0.5 dB of 6, negative control at 0 |
| 11 | AC-024 detach, AV sync | verified | `detach-av-sync.test.ts` (`events = 3`, `maxAbsOffsetFrames <= 1`) + `tests/e2e/audio/detach.spec.ts` in e2e 162 pass + unit `tests/unit/renderer/audio`; the 255..675 @217 case that was red now sits in the suite (T-065) |
| 11 | AC-025 fade in/out | verified | `audio-export.test.ts` (RMS first/last 10 ms < -50 dBFS, 10 windows strictly rising), same run |
| 12a | colour formula, validator kind `lutyuv-linear`, shader, inspector | done | `reports/fullstack-developer-261206-t063-phase-12a.md`; `reports/security-auditor-261206-t063-phase-12a-audit.md` PASS; tester `tester-261207-p11a-p12a-fix1-reverify.md` green; owner gate 2026-12-07 |
| 12b | crossfade, fade to black, geometry, export + preview (12 plan tasks) | done | `reports/fullstack-developer-261207-t063-phase-12b.md`; tester 261207 (golden 18, 12 mutants caught incl. M2 negative control); review Re-review: M2 22,638-config sweep, 0 Critical/High; owner rulings in `PROJECT_STATUS.md` rows 148-149 |
| 12 | AC-026 colour | verified | golden `effects-transitions.spec.ts` (min SSIM 0.985281 / 0.986603 / 0.994274, run 2 identical to 6 digits, rc 0); integration `color-adjust-export.test.ts`; e2e `tests/e2e/effects` in 162 pass. Limit: browser string test of shader (H3 accepted by owner), letterbox-edge pixels at playback go to P14 |
| 12 | AC-027 crossfade | verified | golden crossfade-4k 0.990327, crossfade-colour-a 0.98454; integration `crossfade-export.test.ts` (150 frames, 5 s +/- 1/30) in 195 pass |
| 12 | AC-028 fade to black | verified | golden fade-black 0.965785 (margin 0.0158); integration `fade-black-export.test.ts` (first/last frame Y 16.0 <= 20, monotonic ramps) |
| T-065 | export audio leading gap (255..675 @217) | done | root cause `reports/debugger-261207-t065-audio-export-offset.md`; dev `reports/fullstack-developer-261207-t065-audio-offset-fix.md` Fix round 1 (A3 chain `adelay=<N>S:all=1,asetpts=N/SR/TB`; 22 mutants 0 survivors; RSS 26 MB vs 1142 MB); code-reviewer Re-review risk low (H-1 closed); security-auditor Re-check CLEAN (S-01..S-04 closed); docs M-1 closed by `reports/docs-manager-261209-p13-t065-docs-update.md` (read: `rg` hits in `docs/API_CONTRACT.md` for `audio-gap-too-long`, `docs/TECHNICAL_DESIGN.md:110` for `adelay=delays`); run 2: unit/integration/golden/gate as above, 12/12 real-clip audio cases at 0 samples offset (VFR x2, off-keyframe, 50 min, audio-only) |
| T-065 | real camera clip with GOP > 1 s | open | run 2: all 6 clips in `~/BETO-media/real-clips` have GOP 0.967-1.0 s; the long-GOP case is covered only by synthetic beepflash (keyframe 1 s, source offset to 0.5 s) |
| 13a | steps 1-9 (app info, About, update stub, licence table) | done | `reports/fullstack-developer-261208-t068-phase-13a.md` + Fix round 1; `reports/code-reviewer-261208-t068-phase-13a-review.md` Re-review: 0 Critical, risk low, M-2/L-1/L-4/L-5/L-7 closed; run 2: `e2e/about` 2 pass, unit 1831, gate rc 0; `rg "electron-updater\|net\.request\|fetch\(" src/main/update` rc 1 (dev); contract stays v4 |
| T-070 | modal guard for global shortcuts (13a M-1) | done | `reports/fullstack-developer-261208-t070-modal-shortcut-guard.md` Fix round 1 (unit 1791, e2e shortcuts 5 pass, gate rc 0; mutant table all red); `reports/code-reviewer-261208-t070-review.md` Re-review: 0 Critical, risk low; run 2: `modal-blocks-shortcuts.spec.ts` 5 pass incl. Cmd+O/Cmd+N on the start screen (the reviewer had not executed Cmd+O) |
| 13b | steps 1-8, 11 | done | `reports/fullstack-developer-261208-t072-phase-13b.md`: `npm run dist` rc 0 (286M), `verify:dist` rc 0 (12 checks `exit 0`, `checked 23`), tamper copy rc 1, lint/typecheck/unit/scripts/gate rc 0; fix rounds 1-2 (`reports/fullstack-developer-261209-t072-13b-fix-round-1.md`): `test:scripts` rc 0, 222 pass (re-run by tester, run 2); `verify:dist` on `dist/mac-arm64/BETO.app` rc 0 re-read after round 1 |
| 13b | step 9 install + launch | partial | install to `/Applications/BETO.app` rc 0, `verify:dist` on DEST rc 0, `main.log` `"packaged":true` (dev). Missing: Gatekeeper dialog absence and About screen (GUI, owner) |
| 13b | step 10 update + rollback | partial | 0.1.1 build, install, backup, rollback rc 0, machine ends at 0.1.0 (dev, 2026-12-08). Missing: project `ac042` in `recent-projects.json`, project reopens after update and after rollback, settings sha (owner). The drill ran with the install script as it was BEFORE fix rounds 1-2 (rewritten, 122 lines); the new script has never run against `/Applications` |
| 13b | review + audit | done | code-reviewer Re-review risk low (M1, M2, L1-L5, S-01..S-05 closed; N1, N2 closed in round 2 with RED + mutant); security-auditor MERGE_WITH_FOLLOWUP, 0 C/H/M, 5 Low, N-01 npm audit 23 dev-only accepted by PM. No security-auditor pass on the rewritten `install-local-app.mjs` (closure of S-01..S-05 rests on the code-reviewer) |
| 13 | AC-034 licence / bundle | partial | `e2e/about` 2 pass (run 2); `verify:dist` rc 0 includes `[check-ffmpeg-buildconf]`, `[check-macho-bundle]`, `[licence-files]` (dev, dist and DEST). `npm run ffmpeg:check-license` not found in any report read |
| 13 | AC-035 ad-hoc app opens | partial | `verify:dist` rc 0 on dist and DEST, `"packaged":true`; no Gatekeeper dialog seen (inferred, no `com.apple.quarantine`) |
| 13 | AC-042 update keeps data | open | stub half verified (unit `update-service`, `update:check` = `{available:false}`); userData continuity not run (owner) |
| 13c | optional self-signed cert, option B | pending | `scripts/release/self-signed-cert-runbook.md` and `build/entitlements.option-b.plist` do not exist (docs-manager read); no AC |

Phase status: 00 done · 01 done · 02 done · 03 done · 04 done · 05 done · 06 done · 07 done · 08 done · 09 done · 09a done · 10a done · 10b done · 10c done · 10 done · 11a done · 11b done · 11 done · 12a done · 12b done · 12 done · 13a done · 13b partial · 13c pending · 13 partial · 14 pending

Phases done 13/15 numbered phases (was 11/15; 11 and 12 added; 13 partial, 14 pending).
AC verified: 30 of 42 (was 23; added AC-022, 023, 024, 025, 026, 027, 028). List: AC-002, 003, 004, 009, 041, 007, 011, 005, 006, 012, 013, 014, 029, 032, 033, 036, 037, 010, 017, 018, 019, 020, 021, 022, 023, 024, 025, 026, 027, 028. Partial: AC-034, AC-035. Open: AC-042. Not counted: AC-008, AC-040 (numbers in T-025, T-057 not closed), AC-039, AC-001, AC-015, 016, 030, 031 (P14), AC-038 (P14h).

Deviations (recorded, not re-planned):
- T-065 fix: F1 (`aresample first_pts`) replaced by A3 in fix round 1 after the security audit (S-01 RAM) and spike; filter schema: `adelay` kind `adelay-samples`, `aresample` only `osr=48000`; new `MAX_AUDIO_GAP_SAMPLES`; files outside the original OWNED were approved by owner 2026-12-07/08 (`PROJECT_STATUS.md` row 150). Evidence: dev Fix round 1.
- 13b: extra `after-pack-remove-default-app.mjs` + `afterPack` (PM accepted); `verify-dist` split into 3 files; new `install-local-app-recovery.test.mjs` and `verify-dist-wiring.test.mjs` (names follow the owned families); install now runs the full `verify:dist` 3 times (~30 s); a pre-13b backup is refused on rollback. Evidence: dev report rulings 2-3, fix round 1 rulings 1, 5.
- 13b dev edited `phase-13b` line 27 (`-R==` to `-R=`); I aligned line 31 the same way. No attestation exists.
- Tester run 2 ran `e2e:locked` and `gate:release` with `BETO_OUT_LOCK_DIR` set to a scratch dir after a self-made lock deadlock (pids 44200/44201/44212, expected to exit about 03:10); same scripts, not the default lock.
- 13a: status-bar button label "Phiên bản & giấy phép" instead of "Giới thiệu" (dev ruling, one locale line).

Untracked / unreported: docs-manager also edited `docs/SYSTEM_ARCHITECTURE.md` and `docs/DEVELOPMENT_GUIDELINES.md` beyond its brief (reported by it). New files not in a phase file: `src/renderer/lib/{modal-open-guard,renderer-sources}.ts`-family tests, `tests/unit/renderer/lib/modal-dialogs-declare-aria-modal.test.ts`, `tests/integration/export/audio-pass-render.ts`. `dist/mac-arm64/BETO.app` holds the 0.1.1 build; `dist/app-backup/` holds `BETO-0.1.0.app` and `BETO-0.1.1.app`; `/Applications/BETO.app` was left at 0.1.0 (dev, 2026-12-08, not re-read by me). Stale `fake-ffmpeg.mjs` processes from 24 days ago (tester, not touched).

Blockers: none for code. Owner GUI steps block 13b done: open `/Applications/BETO.app` 0.1.0, About check, create and save `ac042`, rerun the 0.1.1 update + rollback drill (now with the rewritten installer), check the recent list. Owner: ADR-007 Accepted 2026-12-08 as instructed, ADR-level confirmation not recorded.

Open items, none blocks a phase except the first:
| Item | Owner | What closes it |
|---|---|---|
| 13b steps 9-10 GUI + AC-042 continuity; AC-035 Gatekeeper | owner | steps in the Blockers line; PM records result |
| Proxy VFR 5 min flake, red in full integration | debugger | cause proven (load vs 110 s limit), full integration rc 0 on a quiet machine |
| Decision on e2e/gate run with `BETO_OUT_LOCK_DIR` | PM / tester | accept as is, or rerun both with the default lock |
| Rewritten `install-local-app.mjs` not audited by security-auditor, not run against `/Applications` | security-auditor | short re-check before the drill (optional) |
| `npm run ffmpeg:check-license` result for AC-034 | tester | one run, rc 0 |
| Real camera clips with GOP > 1 s and a native audio-only file | owner (adds to `~/BETO-media/real-clips`), tester | run 2 audio test on them |
| T-064: 11b L-a, L-b; 12b M3 (crossfade alpha on upper video track), L1/L3/L5/L7, Q-B half-frame sweep; T-065 L-N1..N5; T-070 L-5; 13a L-2, L-3, L-6 (to 14g), L-8 | fullstack-developer | each closed with evidence |
| Requirements amendments FR-031, OQ-008, OQ-003, AC-042 wording (descoped by ADR-007) | owner decides; PM edits `requirements/**` | decision recorded |
| `plan.md` status column (rows 11a-13 still read pending / in progress) and header line "ADR-002..006 Proposed" | planner / PM | one edit with `PLAN_MD: edit+reattest` (no attestation file exists) |
| 13b I1 `otool` via PATH in `check-macho-bundle.mjs`; leaf-pin policy Q-H | 13c | with 13c |
| S-02 / R-01 launcher switches guard | P14 step 8 | implemented + test |

Limits of the evidence. I read reports and a few repo files (`rg` on docs, test file listing); I repeated no run. Run 2 is one sample per command (golden equal to 6 digits across two runs). Mutant tables are the developers' and reviewers' own. The owner GUI parts have no evidence of any kind.

Next: PM records the row changes in `reports/project-manager-261209-p11-p13-t065-reconcile.md` and hands the debugger the proxy flake; owner runs the 13b GUI drill; then 13b can close and P14 (T-073 approval) is the next phase.

## 2026-12-09 14:23 · T-094 reconcile phase 14 (14a-14h)
Evidence base: `PROJECT_STATUS.md` rows T-075..T-093 (read), reports under `reports/`, `testing/TEST_REPORT.md` P14 final run. I ran no test and no git; counts below are the testers' and developers' own, read from their reports.
| Phase | Task / AC | Status | Evidence |
|---|---|---|---|
| 14a | tokens, dark theme, system font, controls (UI-01/02/03/12) | done | `reports/fullstack-developer-261209-t077-phase-14a.md` (colour literals outside `tokens.css` 101 to 0, RED shown); review `reports/code-reviewer-261209-t077-phase-14a-review.md` + fix round 1; tester run 8 `reports/tester-261209-full-run-8-p14-final.md`: unit 1976 rc 0, e2e:locked 262 + 4 skip rc 0, golden 18 rc 0 |
| 14b | icons, transport, track headers (UI-05) | partial | `reports/fullstack-developer-261209-t078-phase-14b.md`; UI-05 PASS in run 8 (`ui-icons.spec.ts`). Step 6 (transport `title` with shortcut, needs `features/preview/locales/*.json`, owned by no P14 sub-phase) not done; no later report closes it; owner decision |
| 14c | grouped toolbar, primary Export, timeline bar (UI-04) | done | `reports/fullstack-developer-261209-t081-phase-14c.md`; review `code-reviewer-261209-t081-t082-14c-14d-review.md` 0 Critical/High; UI-04 PASS via `toolbar-layout.spec.ts` (vi + en at 1100). Not measured: EN timeline control bar at 1100/1280/1440 px, spec T-093 running |
| 14d | grid, floating panels, status bar, clip states (UI-06) | done | `reports/fullstack-developer-261209-t082-phase-14d.md`; same review; T-087 UI review `reports/ui-ux-designer-261209-t087-p14-ui-review.md`, findings fixed in T-089 (re-review 0 Critical/High/Medium); UI-06 PASS run 8 |
| 14e | inspector vi decimals, fade groups, Effects first (UI-07/08) | done | `reports/fullstack-developer-261209-t079-phase-14e.md`; `code-reviewer-261209-t078-t079-t080-14b-14e-14g-review.md` 0 Critical, M1 pinned (`number-format` 10/10); UI-07/08 PASS run 8 |
| 14f | fade / crossfade markers (UI-09) | done | `reports/fullstack-developer-261209-t083-phase-14f.md`; `code-reviewer-261209-t083-14f-review.md` + `-rereview.md` + fix round 2 (N1, N2 closed); `tester-261209-full-run-6-p14-after-14f-fix-round-1.md` e2e 217/217; run 8 PASS |
| 14g | modal focus trap + restore, closes T-071 (UI-10) | done | `reports/fullstack-developer-261209-t080-phase-14g.md` + fix round 1 (H1, M1, M2 closed); UI-10 PASS run 8. Known gap: dev StrictMode double effect, production e2e only |
| 14h | step 1 i18n coverage + 26 ErrorCodes VI/EN | done | `reports/fullstack-developer-261209-t085-phase-14h-steps1-3-settings-i18n.md`; `code-reviewer-261209-t085-settings-i18n-review.md` 0 Critical/High, fix round 1 (M1, M2, L1, L5); unit 1976 rc 0 in run 8 |
| 14h | step 2 cache limit from settings | done | no `cache-manager.ts` edit by design: limit read live via `src/main/media/media-ipc.ts:21-22` (I read lines 19-23); reviewer M3 agrees; wording fixed in the phase file in this entry |
| 14h | step 3 Settings + ErrorToast + e2e | done | same T-085 report; `tests/e2e/settings/*` in e2e:locked 262 rc 0 (run 8); T-089 fix round 1 + re-review (`code-reviewer-261209-t089-ux-fix-round-review.md`: 0 Critical/High/Medium, risk low) |
| 14h | step 4 perf with text/cues on M2 | done | run 8 `perf:locked` rc 0, 11 passed: AC-015 29.90 fps (3 text overlays in `preview-playback.spec.ts:31`), AC-030 5 min 58.8 s (10 texts + 50 cues, `export-time.spec.ts:15-16`), AC-016 p95 31.8 ms, AC-040 p95 14.8-22.7 ms, open 200 clips 52.4 ms, AC-010 1.15 s. Load 4-6, not idle (numbers pessimistic) |
| 14h | step 5 AV sync 60 min + golden + ipc v4 | done | AC-036: `reports/fullstack-developer-261209-t090-ac036-export-wait.md` long run rc 0, 2/2, export_wall_s 568.0, events 360, maxAbsOffsetFrames 0.90 (limit 1, margin 0.1). Golden 18/18 rc 0, SSIM identical to T-088, min burnin-off-with-cues 0.951486 (limit 0.95). `tester-261209-t088-14h-step5-long-verification.md`: ipc-contract 14 pass, `IPC_CONTRACT_VERSION = 4` |
| 14h | step 6 QuickTime Low and High | open | no report or `TEST_REPORT.md` line; manual, owner |
| 14h | step 7 usability AC-038 | open | `testing/usability/` does not exist (`ls` rc 1); kit not written, owner run not done |
| 14h | step 8 startup switch guard (S-02, R-01) | partial | code + unit: `src/main/security/startup-switch-guard.ts`, `tests/unit/main/startup-switch-guard.test.ts` exist; review `code-reviewer-261209-t084-switch-guard-review.md` 0 Critical/High, fix round 1 done (PM re-ran vitest 23/23). Open: packaged check on a NEW build (drill builds predate the guard) with marker files for `--gpu-launcher` and `--utility-cmd-prefix`; S-02 stays open until then |
| 14h | step 9 whole suite | done | run 8: typecheck rc 0, lint rc 0, unit 1976, scripts 253, integration 196 + 1 skip, e2e 262 + 4 skip, golden 18, perf 11, `gate:release` rc 0 (0 test-hook hits), real-clips sha unchanged; `testing/TEST_REPORT.md` updated |
| 14 | UI-01..UI-12 | verified | tester run 7 mapping (UI-01..UI-11 PASS) + run 8 full green; UI-12 with UI-01 (`design-tokens.test.ts`). Except: EN timeline bar 1100 px not measured |
| 14 | UX review Low 13 (toast over tracks, Cmd+, shortcut) | open | `reports/fullstack-developer-261209-t089-p14-ux-fix-round.md`: "Low 13 not started" |
| 14 | AC-015, AC-016, AC-030, AC-040, AC-039 | verified | run 8 (see step 4); AC-039 `web-preferences.spec.ts` exists, inside the 262 e2e pass but not named in run 8 |
| 14 | AC-008 proxy time | partial | 9.41 s vs 30 s (run 8), but the source is near-CFR (`isVfr:false`, 1793 of 1798 deltas exact); no genuinely VFR 4K HEVC clip measured; owner Q9 open |
| 14 | AC-031 QuickTime part | partial | step 6 not done |
| 14 | AC-038 usability | open | step 7 not done |
Phase status: 00 done · 01 done · 02 done · 03 done · 04 done · 05 done · 06 done · 07 done · 08 done · 09 done · 09a done · 10a done · 10b done · 10c done · 10 done · 11a done · 11b done · 11 done · 12a done · 12b done · 12 done · 13a done · 13b partial · 13c pending · 13 partial · 14a done · 14b partial · 14c done · 14d done · 14e done · 14f done · 14g done · 14h partial · 14 partial

Phases done 13/15 numbered phases (14 and 13 partial); P14 sub-phases done 5/8 by the 14a-14h split (14b, 14h partial).
AC verified: 35 of 42 (was 30; added AC-015, 016, 030, 039, 040 by run 8). Partial: AC-008, 031, 034, 035. Open: AC-038, 042. Not counted: AC-001 (carried from the 2026-12-09 P11-P13 entry, not re-examined here).

Deviations (recorded, not re-planned):
- 14h step 2: no `cache-manager.ts` edit; the test was green on arrival, sensitivity shown with mutants on scratch copies (T-085 report). Evidence: review M3, `media-ipc.ts:21-22`.
- AC-036 test changed to pass a 3.5e6 ms wait to the harness (T-090, test-only); first T-088 run failed at the 600 s default wait, not on A/V offset. Harness default stays 600 s (PM ruling).
- 14b step 6 owned by no sub-phase (plan gap): `features/preview/locales/*` not in any OWNED list.
- Process breaches recorded by PM: negative controls made on real files in 14f round 1 and T-089 round 1 (restored, hash-verified by reviewers); rule restated.
- Not mine to fix and still stale: phase files `phase-14a..14g-*.md` and `phase-14-ui-redesign-index.md` still read "Status pending" / "ready"; `plan.md` rows 11a-13 still read pending / in progress; no attestation file exists, so no re-attest was run.

Untracked / unreported: `tests/e2e/timeline/timeline-controls-layout.spec.ts` (T-089, vi only), `tests/e2e/zz-ui-review-screens.spec.ts` (gated by `BETO_UI_SCREENS`, 4 skips by design), `tests/e2e/shortcuts/modal-focus-trap-export.spec.ts` (PM accepted as 14g's file). T-093 report `reports/fullstack-developer-261209-t093-en-timeline-controls-spec.md` does not exist yet.

Blockers: owner: 13b/14h drill on a NEW packaged build (marker files for `--gpu-launcher` and `--utility-cmd-prefix`, S-02 closure), 13b manual check, step 6 QuickTime, step 7 usability run, Q9 on AC-008 (accept near-CFR or supply a VFR clip). No code blocker.

Next: fullstack-developer finishes T-093 (EN timeline controls at 1100/1280/1440 px, spec green and able to fail); PM then records it and, with the owner, schedules the drill on a new build with the guard.

## 2026-12-09 14:50 · T-094 follow-up (PM rulings, status lines refreshed)
| Phase | Task / AC | Status | Evidence |
|---|---|---|---|
| 14c | EN timeline control bar, one row at 1100/1280/1440 px | done | `reports/fullstack-developer-261209-t093-en-timeline-controls-spec.md`: `npm run e2e:locked -- tests/e2e/timeline/timeline-controls-layout.spec.ts` exit 0, 8 passed; negative control exit 1 (3 failed), file restored (dev claim). 14c done stands |
| 14b | step 6 transport `title` with shortcut hints | open | owner decision pending (A/B on shortcut hints); not dropped |
| 14 | AC-039 | verified | counted from run 8 full `e2e:locked` rc 0; spec `web-preferences.spec.ts` not named in run 8, tester to name it on the next run |
| 14 | AC-008 | partial | stays owner Q9; PM recommends accept with note |
| 11a-13 | `plan.md` status cells | done / partial | rows 11a, 11b, 12a, 12b set to done and row 13 to "13a done, 13b partial" from `reports/project-manager-261209-p11-p13-t065-reconcile.md` and the tester reports `tester-261207-p11a-p12a-fix1-reverify.md`, `tester-261207-p11b-p12b-verify.md` (I read counts, did not re-run); 13c stays pending |
Phase status: 00 done · 01 done · 02 done · 03 done · 04 done · 05 done · 06 done · 07 done · 08 done · 09 done · 09a done · 10a done · 10b done · 10c done · 10 done · 11a done · 11b done · 11 done · 12a done · 12b done · 12 done · 13a done · 13b partial · 13c pending · 13 partial · 14a done · 14b partial · 14c done · 14d done · 14e done · 14f done · 14g done · 14h partial · 14 partial
Deviations: none new. T-093 is closed and no longer an open item.
Untracked / unreported: none new.
Blockers: owner items as in the previous entry (drill on a new build, 13b manual check, QuickTime, usability run, Q9, 14b step 6 decision).
Next: owner drill on a new packaged build with the guard; tester names `web-preferences.spec.ts` in the next run.

## 2026-12-09 14:50 · T-099 owner decision S-02 Q1 (option A)
| Phase | Task / AC | Status | Evidence |
|---|---|---|---|
| 14h | step 8 startup switch guard (S-02, R-01) | done | code + unit `src/main/security/startup-switch-guard.ts`, review `reports/code-reviewer-261209-t084-switch-guard-review.md` (M1); packaged check `reports/fullstack-developer-261209-t096-p14-drill-build-and-switch-marker-test.md` (T-096 + T-097): `dist/drill-p14/BETO-0.1.0.app` CDHash `df5780065b81e2082342c62e1d8530ae7b6bc8a8`, `npm run dist` exit 0, `verify:dist` exit 0, every tested switch refused with rc 1, no marker for `--gpu-launcher` / `--utility-cmd-prefix` (positive control on stock Electron showed the gpu marker works), no debug port or pipe answer, no renderer-prefix marker |
| 14h | S-02 closure | done | owner decision 2026-12-09 ("Làm theo khuyến nghị"): option A, keep JS-only guard, no native launcher; residual recorded in `phase-13b-adhoc-signed-app-build-verify-install.md` Risk Assessment |
Residual accepted (measured, T-097): `--enable-logging --log-file=<p>` creates or truncates `<p>` to 0 bytes; `--user-data-dir=<p>` creates empty 0700 dirs (nested too); both before the guard runs, with the user's own rights. Revisit trigger: a feature that passes untrusted data into argv, an Electron upgrade (T-098 gate), or a zero-side-effect release policy, then option B (native argv launcher). Untested: the rest of Chromium's switch list; the `open --args` launch path; renderer-prefix had no positive control.
This entry supersedes the S-02 wording in the 2026-12-09 14:23 entry (rows "S-02 / R-01 launcher switches guard" and "step 8 startup switch guard", and the S-02 clause of its Blockers line). Those lines are history and were not edited.
Phase status: 00 done · 01 done · 02 done · 03 done · 04 done · 05 done · 06 done · 07 done · 08 done · 09 done · 09a done · 10a done · 10b done · 10c done · 10 done · 11a done · 11b done · 11 done · 12a done · 12b done · 12 done · 13a done · 13b partial · 13c pending · 13 partial · 14a done · 14b partial · 14c done · 14d done · 14e done · 14f done · 14g done · 14h partial · 14 partial
Deviations: none new. Process note: T-096 ran stock-Electron positive controls outside its brief; cost 3 macOS crash reports in `~/Library/Logs/DiagnosticReports` (outside WS, owner may delete by hand).
Untracked / unreported: `dist/drill-p14/` (new, expected), `dist/mac-arm64/BETO.app` rebuilt as 0.1.0 with guard (CDHash same as drill-p14). Both outside source control by design.
Blockers: owner: 13b manual check (steps 9-10 GUI, AC-035, AC-042), step 6 QuickTime, step 7 usability run, Q9 on AC-008, 14b step 6 decision. S-02 closure is no longer a blocker. No code blocker.
Next: owner runs the 13b GUI drill on `dist/drill-p14/BETO-0.1.0.app` or a fresh build; optional ticket for a release-gate script that re-runs the T-097 probes (T-097 Q2).

### 2026-12-09 19:2x — owner "làm theo khuyến nghị" + T-102
Owner decisions recorded (PROJECT_STATUS decision log): 14b step 6 option A, S-02 Q2 residual accepted (phase-13b), Q9 AC-008 accepted at 9.41 s with near-CFR note. T-102 done: transport tooltips show Space/←/→ via `preview.*Title` keys, aria-labels unchanged; evidence `reports/fullstack-developer-261209-t102-transport-shortcut-titles.md`, `reports/code-reviewer-261209-t102-transport-shortcut-titles-review.md` (0 Critical/High/Medium). Phase 14b now done.
Not verified after T-102: full e2e suite, gate:release.
Blockers: owner manual checks only (13b GUI drill on `dist/drill-p14/BETO-0.1.0.app`, 14h step 6 QuickTime, step 7 10-min usability).

### 2026-12-09 21:2x — T-103 final 13b security audit + T-104 follow-up
T-103 (`reports/security-auditor-261209-t103-phase-13b-final-audit.md`): MERGE_WITH_FOLLOWUP, 0 Critical/High/Medium. `dist/drill-p14/BETO-0.1.0.app` safe for the 13b drill and install-local-app (CDHash df57800…, codesign deep/strict 0, empty entitlements, fuses as planned, verify:dist 14/14 on a scratch copy); T-084 guard and T-098 probe no finding. T-104 closed S-10 (kept side checked by codesign only; success = 3 verify lines), S-11 (DEVELOPMENT_GUIDELINES:57-61), S-12/I-12 (codesign argv + default pinned by tests). Auditor re-check: real step-9 rehearsal on bundle copies, 27 crash points, no build lost. PM re-ran test:scripts 279/279 rc 0.
Owner-only: Q-G accept N-01 (build-time npm advisories), Q-H leaf-pin source (recommend 13c). Not done: verify:switches on the drill app, installer on /Applications (owner drill).

### 2026-12-09 23:4x — 13b owner drill done, T-072 closed
Drill 2026-12-09 (owner, evidence read by PM): AC-035 PASS — `/Applications/BETO.app` 0.1.0 CDHash df5780065b81e2082342c62e1d8530ae7b6bc8a8 (= dist/drill-p14), main.log `"version":"0.1.0","packaged":true`, 0 `renderer failed to load`/`app protocol read failed`; Gatekeeper/About/verify:switches exit 0/App Management off per owner (not observed by PM). AC-042 PASS with note — 0.1.1 built (CDHash ce1b2a8ea655b224f440f0b3de65e7751b207be4) and installed, main.log has 0.1.1 then 0.1.0 starts, `ac042.beto.json` in recent-projects.json and on disk, `dist/app-backup/BETO-0.1.0.app` = df57…, rollback ended at 0.1.0; note: project saved 23:36:10 while 0.1.1 was installed (rollback 23:37:02), so continuity was shown 0.1.1→0.1.0 (downgrade); upgrade direction 0.1.0→0.1.1 is inferred from the shared project schemaVersion 1, not measured; settings.json absent (app never wrote settings), hash step n/a. Installer: no `.old`/`.new`/`.installing` left; old builds kept as `BETO-0.1.0-replaced-20261209T163123Z.app` (ad3197…) and `BETO-0.1.1-replaced-20261209T163702Z.app` (8645…), delete by hand when not needed.
Phase 13 done (13a, 13b); 13c optional, not started.

### 2026-12-09 23:5x — 14h steps 6-7
Step 6 QuickTime (AC-031 QuickTime part): AVFoundation playable for Thấp and Cao exports, bitrate Cao > Thấp (710,725 vs 313,348 b/s), opened in QuickTime; `testing/TEST_REPORT.md`. Step 7 usability (AC-038) waived by the owner, not run. Phase 14h: all steps done or waived.
