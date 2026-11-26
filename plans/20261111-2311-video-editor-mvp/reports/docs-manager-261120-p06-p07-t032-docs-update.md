## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261120-p06-p07-t032-docs-update.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (T-030 P06 relink, T-031 P07 preview, T-032 locked build scripts)
- Docs changed:
  - docs/API_CONTRACT.md: `dialog:pickFolder`, `media:relinkCheck`, `media:relinkSearch` rows; `FINGERPRINT_MISMATCH`, `JOB_RUNNING`, `IO_PERMISSION_DENIED` rows of the error table; new behaviour note dated 2026-11-20 (4 bullets). Contract stays v2, no Changelog row.
  - docs/SYSTEM_ARCHITECTURE.md: path-guard bullet (search root, not a read grant; `allowReadDirectory` no production caller, T-034); one bullet on the preview engine loading only `beto-media://` proxy URLs and its single console write.
  - docs/TECHNICAL_DESIGN.md: modules row `renderer/preview-engine`; "Preview playback" expanded (engine modules, pool + texture release, failure handling, StrictMode-safe dispose, stubs, overlay bitmap ownership, test hooks, AC-015 reading + numbers); "Open + relink" expanded (dialog, folder search, single-file check, undo, symlinks); the "TimeRuler still uses pointer capture" line replaced.
  - docs/DEVELOPMENT_GUIDELINES.md: status line; stale line 13 (TimeRuler) fixed; new renderer console rule (`report-code.ts`); T-032 section completed (poll env, exit 3, `gate:release:unlocked`, per-machine lock, `test:golden`/`dist` unlocked until T-036).
- Not touched: src/, tests/, plan phase files, PROJECT_STATUS.md, progress.md, changelog/roadmap, ADR file. "DRAFT v0.1" headers kept. No git, no build/e2e/perf run, no `rm`. There is no `README.md` in the repo; `PROJECT_README.md` does not mention these areas, so left alone.
- Verified against: see section below.
- Gaps: listed below.
- Stale found, not fixed: listed below.
- Needs decision: 3 questions at the end.

## Đã kiểm chứng (read in this run; path:line)
- Contract version and types: `src/shared/ipc-contract.ts:10` (`IPC_CONTRACT_VERSION = 2`), `:56-57` (relink channel types, `match: boolean`), `src/shared/ipc-error-codes.ts:11,21,41-48` (`FINGERPRINT_MISMATCH` not in `RETRYABLE_CODES`, `JOB_RUNNING` is), `src/shared/ipc-schemas.ts:67-68`.
- relinkCheck: `src/main/media/relink-service.ts:57-77` (exact-grant resolve, cache file and non-file give `notFound()` with `reason: 'no-such-file'` at :50; same bytes + probe fail returns the probe error :71; mismatch `fail('FINGERPRINT_MISMATCH', ..., { candidateFingerprint })` :74, `durationUs` 0 when unreadable :72; success `{ match: true, candidateFingerprint }` :76). `relink-ipc.ts:8-9` (handlers).
- relinkSearch: `relink-service.ts:21` (`RELINK_LIMITS`: 20 000 files, 50 000 dirs, depth 32, 120 s), `:79-98` (single flight `JOB_RUNNING` before the root is taken :80; 120 s backstop race), `:100-105` (`not-granted`, `cache-folder`, `not-a-folder`), `:107-149` (size filter before hash, ffprobe only after hash match, one match per asset), `:146-147` (root read failure via `mapIoError`), `:152-158` (unresolved + stopped-early log, counts only), `:160-173` (`grantInside`).
- Walk: `src/main/media/relink-walk.ts:28-37,40-81` (BFS, name order, hidden entries, `.app`/`.photoslibrary` bundles, `st_dev` device check :59, symlinks never reported :55,74, depth/dirs/files/time caps).
- Cache guard: `src/main/media/relink-cache-guard.ts:12-17` (refuses root that is or lies inside a derived folder; a root that only holds the cache is allowed; per-file skip at `relink-service.ts:120`).
- Path guard: `src/main/security/path-guard.ts:68,100-120` (`searchRoots`, `allowReadDirectory`, `allowSearchRoot`, `takeSearchRoot` exact + consumed), `:128-136` (`resolveAllowed` never reads `searchRoots`), `:154-160` (`clearGrants` clears them), `:167-169` exports. `src/main/dialog/dialog-ipc.ts:18-22` (`dialog:pickFolder` calls `allowSearchRoot`). `rg allowReadDirectory src` finds only `path-guard.ts:100,102,167`; tests still use it (`tests/unit/main/path-guard.test.ts`, `project-audit-fixes.test.ts:19,32,44`, `tests/integration/media/protocol-access.test.ts:19`). `clearGrants` callers: `project-commands.ts:69`, `window/create-main-window.ts:44`.
- Relink UI: `src/renderer/features/relink/relink-flow.ts:40-110` (folder search, `dialog:openMedia` + check, mismatch kept in UI until `acceptMismatchedFile` -> `media:import`, id kept), `relink-commands.ts:11-27` (one history step), `index.tsx:15-27` (dialog opens itself, "Để sau"), `RelinkDialog.tsx:29,37` (result notice, unresolved label), `project/project-ui-store.ts:54-57` (`markAssetsFound` only removes ids; `missingAssetIds` set only in `project-actions.ts:34`).
- Preview engine: `frame-plan.ts:10,16,91-123` (`PREROLL_US` 1 s, `EDGE_TOLERANCE_US` 2, `maxPoolElements`), `clock.ts:9-13`, `video-pool.ts:65-68,85-155` (`SEEK_BIAS_US` 1 ms, `RESYNC_COOLDOWN_MS` 300, acquire/release), `pool-deps.ts:15-29` (`onRelease` -> `releaseTexture`), `gl-textures.ts:16,78-93`, `gl-compositor.ts:55-80,150-176` (lost/restored handlers, `dispose()` comment: no `loseContext()`), `audio-engine.ts:23-50` (one gain per element, no context after dispose), `playback-controller.ts:36-102,104-192` (failure path, 120 streak, seek/play/dispose guards), `play-frame.ts:16-25` (`PREVIEW_GL_LOST`), `frame-failures.ts:4-28` (codes, 120), `report-code.ts:3-11` (only console write; `rg "console\." src/renderer` finds only this), `frame-stats.ts:20-70` (slots, content time, 1 ms bias), `layers.ts:18-36` (`isDrawable`, `contentTimelineUs`), `decoder-counts.ts:6-47`, `capture-retry.ts:5-6,19-34` (5 + 2 attempts), `frame-ready.ts:3-34` (2 s timeout, half-frame tolerance), `canvas-size.ts`, `engine-types.ts:14-38`. Stubs: `passes/overlay-pass.ts:11-22` (bitmap ownership comment, `OverlayBitmap`), `passes/color-adjust-pass.ts`, `passes/transition-pass.ts`, `audio/audio-gain-plan.ts` (all marked STUB, return identity). `features/preview/PreviewPanel.tsx:47` (`key={project.id}`), `use-preview-engine.ts:20-28`.
- Test hooks: `src/renderer/features/preview/test-hooks.ts:15-47` (7 hooks: `capturePreviewFrame`, `losePreviewContext`, `restorePreviewContext`, `remountPreviewEngine`, `getPreviewStats`, `getPreviewDebug`, `seekAndWait`); `src/renderer/test-hooks/register-test-hooks.ts:5` (`__TEST_HOOKS__` guard); `tests/support/assert-no-test-hooks.ts:7` (marker regex `__beto(Main)?Test|__TEST_HOOKS__`, not hook names).
- TimeRuler: `src/renderer/features/timeline/TimeRuler.tsx:29-62` (window listeners, `pointerId` filter, `buttons === 0`, stop on `pointerup`/`pointercancel`/unmount); test `tests/e2e/preview/transport.spec.ts:121`.
- AC-015 spec: `tests/perf/preview-playback.spec.ts:22,25,27,70-96` (`DROP_THRESHOLD` 0.05, `VIDEO_TRACKS` 2, `COUNTER_AGREEMENT` 0.05; asserts fps >= 28.5, drop <= 5 %, decoder agreement, decoder dropped ratio, `playFailures` 0) and `:99-116` (AC-016 p95 <= 200 ms). Numbers (M2 only) are from `fullstack-developer-261116-p07-preview.md` Fix round 3 table (fps 29.89-29.98, dropped 0.06-0.33 %, 5 runs) and the debugger report; not re-run by me.
- T-032: `package.json:26-31` (`check:test-hooks`, `gate:release`, `gate:release:unlocked`, `e2e:locked`, `perf:locked`), `scripts/build-tools/with-out-lock.mjs:3-4,12-13,36-46,80-96,120-148` (env `BETO_OUT_LOCK_DIR`/`TIMEOUT_MS`/`POLL_MS`, defaults 30 min and 500 ms, 10 s no-pid grace, notice every 30 s, exit 3), `clean-out.mjs:8-14` (refuses all but `<repo>/out`). Existing section "Build/e2e commands for agents" was accurate; I added only the missing facts.
- Links/paths cited in the new text: `test -e` on 38 source/test/report paths, none missing.

## Code vs report: where they differed
- Brief item 1 lists caps "50,000 dirs, depth 32, 120 s"; code also has a 20 000-file cap (`relink-service.ts:21`). Docs list all four.
- Brief says `JOB_RUNNING` "when a search runs": true, and it is checked before the root is consumed (`:80`), so the picked folder stays usable. Documented.
- Brief item 5 says "stale line 13 and any Known places mention". `rg -i "known places"` finds nothing in docs/. Stale lines found instead: `DEVELOPMENT_GUIDELINES.md:13` and `TECHNICAL_DESIGN.md:130` (both said TimeRuler still uses pointer capture). Both fixed.
- P06 dev report places `markAssetsFound` in `project-ui-store.ts:54-57` (the plan said `project-actions.ts`); docs cite the real file.
- Dev reports say the failed-frame code set is 3 codes; code has 6 (`PREVIEW_GL_LOST`, `PREVIEW_GL_CONTEXT_LOST`, `PREVIEW_GL_RESTORE_FAILED` were added in fix rounds 1-2). Docs list all six.

## Chưa kiểm chứng
- Not run: tests, e2e, perf, build (told not to). Perf numbers and the "M1 8 GB pending" status come from the dev reports and PROJECT_STATUS, not from my run.
- "Store refuses a forced mismatched file shorter than a clip's source range" (TECHNICAL_DESIGN "Relink từng file"): from dev report (flow test) and `project-constraints.ts:51` (`SOURCE_RANGE_INVALID`); I did not read the flow test itself.
- Finder aliases never match: reasoned from "alias is a regular file with different bytes", taken from the dev report; not tested.
- Context-loss recovery while playing: not documented as working; docs say e2e covers the paused case only (reviewer R-6).
- Real `npm run dev` StrictMode behaviour: not run by anyone (dev says the e2e hook `remountPreviewEngine` reproduces dispose-then-create on the production bundle).

## Còn lại
- Stale, not fixed (code, not mine): `src/main/media/media-protocol.ts:33`, comment "Still to add by the preview phase: test_preview_webgl_upload_from_beto_media_succeeds". The test exists (`tests/e2e/preview/playback.spec.ts:71`). Developer: delete or reword the comment (lines 10-11 of the same header, "The preview phase uses proxies...", are still true).
- Stale, not fixed (outside docs/): `requirements/ACCEPTANCE_CRITERIA.md:30` and `requirements/FRD.md:72` still say "≥ 30 fps" for AC-015 (owner: reword at P14). Plan files `phase-07-preview-engine.md` and `phase-14-...md:28` already carry the `_ge_28_5_` name; the P07 report's Q3 about them looks resolved (I did not open the files beyond `rg`).
- Stale, carried: "DRAFT v0.1" headers (kept on purpose), `SYSTEM_ARCHITECTURE.md:5` ("Proposed ... chờ spike"), ADR file not reviewed.
- Gaps: DEVELOPMENT_GUIDELINES sections Repository structure, Lint/format, Git workflow, Definition of Done are still empty. No `README.md`.
- Remove-when-done flags I wrote (they become dead status flags otherwise): "xoá ở T-034" in SYSTEM_ARCHITECTURE path-guard bullet; "T-035" (no `onError`) in TECHNICAL_DESIGN failure bullet and DEVELOPMENT_GUIDELINES console rule; "T-036" in DEVELOPMENT_GUIDELINES build commands; "chưa chạy trên M1 8 GB" in TECHNICAL_DESIGN AC-015 bullet (update when T-025 / pre-P09 run lands); "Hiện chưa có `onError`" and the stub list in the preview bullets (P10/P11/P12 replace the stubs).
- Changelog rows for project-manager (`docs/project-changelog.md` does not exist here; if kept elsewhere): P06 relink behaviour clarified in API_CONTRACT without version bump; DEVELOPMENT_GUIDELINES gained the renderer console rule.
- Not documented on purpose: `PreviewEngineOptions.mediaHost` internals beyond naming it; T-033 (playhead not reset on project open, P03 flow) appears nowhere in docs; it is a known behaviour gap with a ticket (see question 1).

## Unresolved questions
1. Should the "playhead is not reset when another project opens" gap (T-033) be written into TECHNICAL_DESIGN "Preview playback"?
   - Khuyến nghị: not yet; it is a bug-in-waiting with a ticket (T-033), and a doc line would become a dead status flag the day it is fixed. Add it only if T-033 slips past P08.
   - Hệ quả nếu chọn sai: if omitted and T-033 slips, a P08/P09 developer sees a stale playhead after opening a second project and may blame the preview.
   - Độ tin cậy: trung bình.
2. Should the API_CONTRACT note keep both the table-cell text and the long behaviour note for relinkCheck/relinkSearch, or move all detail to the note?
   - Khuyến nghị: keep as is (cells say the one-line fact the client needs, the note carries reasons and limits); revisit when contract v3 is written and the notes are folded into the tables.
   - Hệ quả nếu chọn sai: low; two places to edit when a limit changes (the numbers are in the note and in SYSTEM_ARCHITECTURE).
   - Độ tin cậy: cao.
3. The caps (20 000 files, 50 000 dirs, depth 32, 120 s) appear in API_CONTRACT and SYSTEM_ARCHITECTURE. Keep both copies?
   - Khuyến nghị: keep the numbers only in API_CONTRACT and let SYSTEM_ARCHITECTURE link to it (the dev may retune them after a real library hits a cap, per dev Q2).
   - Hệ quả nếu chọn sai: after a retune the two docs disagree and one becomes a wrong statement about the code.
   - Độ tin cậy: trung bình.
