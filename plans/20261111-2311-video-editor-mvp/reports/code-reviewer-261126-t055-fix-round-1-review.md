## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck` rc 0)
- Lint: pass (`npm run lint` rc 0)
- Build: pass (electron-vite build ran inside `npm run e2e:locked`, rc 0; `gate:release` not run by me)
- Tests: unit 1227/1227 (145 files, `npm run test:unit` rc 0) · integration `tests/integration/media/still-frame.test.ts` 3/3 · e2e via `npm run e2e:locked` on the 2 changed specs 3/3 (quit-kills-decode 1, still-frame 2) · perf not run
- Handoffs: none new (security-auditor re-checks S-01..S-03 in parallel; its file `security-auditor-261126-t055-fix-round-1-reaudit.md` appeared during my run and is not mine)
- Plan tasks: 12/13, missing: step 11 (golden, P09 steps 1-3 not coded; unchanged since round 0)

Risk is `medium` only because of Medium 1 (an owner decision on S-03 scope). Every Medium and Low of round 0 is closed.

## Scope
- Files reviewed: the 20 files of fix round 1 (src 8 incl. new `gl-upload.ts`, tests 12). Read in full: `frame-renderer.ts`, `still-frames.ts`, `still-frame-service.ts`, `gl-compositor.ts`, `gl-upload.ts`, `use-preview-engine.ts` (head), `ipc-schemas.ts` (head), the e2e quit spec, the overlap test. Others by mutant runs.
- Base..Head: no git. RANGE = the 20 files named in the brief. Baseline for the `gl-compositor` split: my round-0 scratch copy (`.../scratchpad/rv/w`, the 203-line file), diffed exactly.
- Scans: security scanner 20 files, 0 findings. Type-safety scanner 20 files, 1 high (`src/shared/ipc-schemas.ts:28` `Object.keys(properties)`, pre-existing, not in the changed lines, same as round 0), 6 low (`as` casts on errno and fake elements; none added as `any` or `as unknown as`).
- Mutants: 37 scripted mutants plus 1 by hand in a fresh scratch copy of the CURRENT repo: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/rv2/w` (script `mut-r1.py`, output `mut-r1.out`; baseline in the copy: 384 tests of the touched dirs green first). Repo untouched by me: `find . -newer <stamp>` (excluding node_modules, out, test-results, .git) lists only `plans/.../security-auditor-261126-t055-fix-round-1-reaudit.md`, written by the auditor.

## Critical
none

## High
none

## Medium

1. S-03 was applied to three more channels than the hot one, and on those three it can turn a "skip one asset" into "refuse the whole call", or make an asset impossible to relink. Owner decision, evidence below (section "Evidence for the S-03 owner decision").
   `src/shared/ipc-schemas.ts:37` `const asset: Schema = { allOf: [projectDefRef('MediaAsset'), { type: 'object', properties: { originalPath: absPath } }] };` is shared by `media:stillFrame`, `media:relinkCheck`, `media:relinkSearch`, `media:ensureDerived`.
   - `relinkCheck` and `relinkSearch` never read `asset.originalPath` (`rg originalPath src/main/media/relink-service.ts src/main/media/relink-ipc.ts` finds nothing). Validating it rejects a request on a field the handler ignores, and a bad stored path is exactly what relink exists to repair.
   - `ensureDerived`: before, an asset with an unusable path was skipped with a warn (`derived-service.ts:53` `if (path === null) return log.warn(...), null;`). Now one such asset fails validation for the whole batch, and the renderer drops it silently (`import-flow.ts:68-70` `if (r.ok) d.trackJobs(r.data.jobs);` with no else).
   - Reachable today only through a project file or autosave whose stored `originalPath` is empty, relative, a Windows or `file:` path, or over 4096 chars (project schema `originalPath: str`, `project-schema-defs.ts:68`). No code in the app produces one. MVP is macOS only (`requirements/BRD.md:8`).
   - Docs: `docs/API_CONTRACT.md` has no row for the stricter rule, and `src/shared/ipc-contract.ts:2` says a change after the freeze needs a version bump plus a Changelog row. The dev raised this as its open question 1.

## Low

1. `frame-renderer.ts:105-106` "nothing may yield between the check and the draw" is not pinned. Mutant N4 (insert `await Promise.resolve();` before `return gl.renderToDataUrl`) stays green in 148 renderer tests. The ordering before it is pinned (N3 old order: red; N2 no throw: red). Add a test where a second capture's decode resolves in the microtask right after `ensure`, or accept it as a comment-only invariant.
2. Forward risk for phase 10, `frame-renderer.ts:103-104`: the overlay bitmaps are now taken BEFORE `ensure` and held across the slow decodes. `overlay-pass.ts:6-9` says the producer closes an overlay when it replaces it, and the compositor silently skips a closed one (`gl-compositor.ts:136` `if (o.bitmap.width === 0 || ...) continue;`). Once phase 10 is real, a paused `draw()` that re-rasterises text during a capture's decodes could close the overlay this capture holds, and the PNG would lack the text with no error. Same class as the old M4, mirrored. Inert today (stub returns `[]`). Put a test in P10's brief; do not change anything now.
3. `gl-compositor.ts:104` `countError` and `:139` overlay `premultiply = true` are not pinned. Mutant N11 (drop `onError()` in `gl-upload.ts`) and N10 (premultiply always false) both stay green. This is NOT a regression of the split: I applied the old-code equivalent (delete `errors += 1` in the 203-line baseline) and `gl-compositor.test.ts` stays 12/12 green there too. Add one test: an upload that throws makes `errorCount()` 1 and the layer skipped (review-lessons T2/T5).
4. `tests/unit/renderer/preview/still-frames-cache.test.ts` is 214 lines, over the 200-line cap (review-lessons V2). Test file, 14 tests in 4 `describe`s; split by `describe` when next touched.
5. `use-preview-engine.ts` `fetchStill` and `want([r, r])`: the dev's own note that a repeated picture in one `want` decodes twice (`still-frames.ts:109`, second replaces and closes the first). Harmless, already pinned; listed so it is not forgotten.

## Closure of round 0

| Item | State | Evidence (my run) |
|---|---|---|
| M1 `-t` argv | closed | M1 (drop `durationUs` at `video-clip-chain.ts:61`) red: 2 failed, e.g. `..._clip_on_frames_1_to_2_keeps_the_t_argv_...`, `..._29_to_61_...` |
| M2 proxy fallback in capture | closed | M2 (delete `!stills?.only` at `layers.ts:67`) red: `test_frameRenderer_capture_never_draws_the_proxy_of_a_clip_without_a_still` |
| M3 service branches | closed | M6 (delete supersede check, now `:109`) red 3; M28 (delete `ticket += 1`) red 1; M29 timeout code red 1; M12 over-cap red 1; M11 grant path red 1; N1 (delete `closed` latch) red 1 |
| M4 capture race | closed | N2 (delete the throw) red; N3 (old order) red via `...overlapping_captures_with_more_pictures_than_the_cache_hold_keep_every_layer`; M9 red |
| M5 cache identity | closed | M13 red 3, M14 red, M15 red 2, M19 red 3, M20 red, M22 red, M26 red, M27 red, M4 red, M5 red |
| M6 quit wiring | closed (mutant by dev log only) | `still-quit-kills-decode.spec.ts` passes via `e2e:locked` (1.8 s). The mutant "delete `media-ipc.ts:34` `installCancelOnQuit(...)`" is the dev's: `scratchpad/fx/logs/mut-M6-e2e.log` shows `Expected: [] / Received: [13750]`. I tried to repeat it in my scratch copy and the permission layer denied the command, so I did not |
| Low 1 split | closed | 203 -> 177 lines; diff against the 203-line baseline is exactly the move of `upload`/`drawQuad`, the `errors += 1` turned into a `countError` callback, and 3 call sites renamed. Nothing else |
| Low 2 retry policy | closed | comment at `still-frames.ts:92-94` now states the real policy; test `..._failed_decode_is_not_retried_by_a_redraw_..._but_is_after_play` exists (fails under M3). Mutant "clear `waiting` on failure" is the dev's, not re-run by me |
| Low 3 names | closed | `still-frame-service.test.ts:72` titles `..._size_%s_x_%s_...`; verbose names unique |
| Low 4 `-v error` | closed | M10 red |
| Low 5 reply size | closed | mutant "remove `width !== req.width || height !== req.height`" red (1 failed, `test_fetchStill_reply_of_another_size_than_asked_is_refused_...`) |
| Low 6 `stillErrors` | closed | `still-frame.spec.ts:25` throws when not a number; e2e passes |
| Low 7 log ids | closed | N9 (`assetId` replaced) red: 5 failed; logs carry `{assetId, sourceUs}` only, no path |
| Low 8 comment | closed | `gl-textures.ts:5-7` now names `still-frames.ts` as owner of closed stills |

Every mutant that maps to a fix is red (34 of 37 scripted, plus the hand one). The 3 green ones are my extra probes N4, N10, N11 (Low 1 and 3 above).

## Capture reorder: race check (`frame-renderer.ts:97-107`)
Order now: `overlayBitmapsAt` (await) -> `stills.ensure` (await) -> `wants.some(!stills.get)` -> `buildLayers` -> `gl.renderToDataUrl`. Read line by line:
- After the last `await` (line 104) lines 105-106 are synchronous: `stills.get` (sync), `buildLayers` (sync, `stillsOf.of` calls `stills.get` again), `renderToDataUrl` (sync, `readOffscreen` plus `draw`). No yield, so no other task's `store()` can evict between the check and the pixels.
- The one window is the microtask hop between `ensure` resolving and the continuation. A second capture's `ensure` is serialised on `queue` (`still-frames.ts:135`), its `run` starts after this one's result settles and then awaits `d.fetch` before any `store()`, so its store cannot run before this continuation. Even if it did, the check at line 105 turns a lost picture into `PREVIEW_STILL_FAILED`, a loud failure, not a silent hole.
- A picture already cached when `ensure` is called is still re-checked at run time (`:124` `if (cache.has(...)) continue;`), so a picture evicted by an earlier queued capture is refetched.
- Residual: a paused `draw()` holds `ImageBitmap`s in its `layers` across its own overlay await (`:88-91`); a capture's store can close one. The compositor skips closed bitmaps (`gl-compositor.ts:117` `b.width > 0 ? ... : null`), so that is a skipped layer on the canvas for one frame, redrawn by `onStillReady`. Pre-existing from round 0, display only, not a capture path.
- Without `stills`, `await stills?.ensure()` yields once with no cache involved: no effect.
No new race. The only gap is test pinning (Low 1) and the phase-10 overlay hold (Low 2).

## Evidence for the S-03 owner decision

Question: can any renderer call site of `media:relinkCheck`, `media:relinkSearch`, `media:ensureDerived` (and `media:stillFrame`) send a relative, empty or over-long `originalPath`?

Schema behaviour, measured in the scratch copy (`validateRequest`, `ok` for each channel; mixed = one good asset plus one bad asset):

| `originalPath` | ensureDerived (mixed) | relinkCheck | relinkSearch (mixed) |
|---|---|---|---|
| `''`, `rel/x.mp4`, `./x.mp4`, `~/x.mp4`, `C:\Users\a\x.mp4`, `file:///a.mp4`, 4097 chars | false | false | false |
| `/Users/me/My Movies/clip é.mp4`, 1024 chars, 4096 chars | true | true | true |

So one bad asset sinks the entire batch on the two array channels.

Call sites (renderer -> what it sends):
- `src/renderer/features/media-bin/import-flow.ts:68` `invoke('media:ensureDerived', { assets: project.assets, ... })`: ALL project assets, taken from the loaded project, including missing ones, unchanged. A stored bad path blocks every asset's derived jobs; `:70` ignores a failure silently.
- `src/renderer/features/relink/relink-actions.ts:15` `invoke('media:ensureDerived', { assets, ... })`: assets just relinked (`relink-flow.ts:56,76,99`), path set from `m.path` (main), `candidatePath` (open dialog) or `measured.originalPath` (`media:import` result). Always absolute. Safe.
- `src/renderer/features/relink/relink-flow.ts:50` `invoke('media:relinkSearch', { folder, assets: missing })`: the missing assets, i.e. those whose stored path did NOT resolve (`asset-resolver.ts:23-25` leaves the stored value as is). A foreign or garbage stored path lands here by construction; the search then fails as a whole with `VALIDATION_ERROR` (`:51` `fail(found.error.code)`), healthy missing assets included.
- `src/renderer/features/relink/relink-flow.ts:74` `invoke('media:relinkCheck', { asset, candidatePath })`: the single missing asset the user is repairing. A bad stored path makes the "Chọn file" route fail, so that asset cannot be relinked from the UI. The handler does not use the field.
- `src/renderer/features/preview/use-preview-engine.ts:21` `invoke('media:stillFrame', req)`: asset from the timeline; a bad path was refused later by the path guard anyway, now earlier. No behaviour loss.

Where a bad path could come from: not from any producer in the app. `media-import-service.ts:42` stores `originalPath: canonical` (realpath, absolute; macOS paths are at most 1024). Relink writes dialog or main paths. Test fixtures are absolute (`tests/support/project-builder.ts:55` `/media/${id}.mp4`); the only relative value in `tests/` is the deliberate one at `ipc-contract.test.ts:122`. It can come only from a hand-edited or foreign `.beto.json` or a corrupted autosave (the project schema accepts any string, so it opens and the asset is marked missing). `requirements/BRD.md:8` and `:33` put Windows out of the MVP, so a Windows-authored project is out of scope today. Probability is low; the cost when it happens is that the UI repair path for exactly that asset is blocked.

The auditor's text names all four channels as a parenthesis in the remediation (`security-auditor-261126-t055-still-frame-audit.md:32`), and its threat is cost on the hot channel (`:29` "The channel runs on every pause and capture"). The other three are not hot.

## Tech debt
- `src/renderer/preview-engine/engine-types.ts:46` and `preview-engine.ts:99`: optional `stillErrors` plus spread, to be removed once `engine-debug.ts` returns it (unchanged from round 0).
- `src/shared/ipc-schemas.ts:28` `Object.keys(properties)`: pre-existing type-scan high.
- `gl-compositor.ts:104,139`: the upload-error counter and overlay premultiply have no test (pre-existing, Low 3).
- Cache cap 4 can be exceeded by design when more than 4 layers are on screen (`still-frames.ts:42-51`).

## Declined to judge
- Colour shift proxy to still, M1 8 GB latency and RSS, `STILL_DEBOUNCE_MS` 250: need a real screen or device. Owner decision, unchanged.
- Security of the IPC boundary and S-01..S-03 as vulnerabilities: `security-auditor` is re-checking in parallel; I only checked that the three fixes are tested and red when removed (N1, N6, N7, N8, and the S-01 concurrency test under M6).
- `npm run gate:release`, `test:scripts`, `perf:locked`: not run by me; I rely on the dev's numbers for these and say so.
- Whether the API_CONTRACT row and version bump are needed for the S-03 tightening: docs-manager and the owner (Question 1).

## Positive observations
- Every fix came with a test that goes red on the specific mutant; I re-applied 38 and found no fix that was only a shape guard.
- `closed` latch is 3 lines, in the one file that was open, and `N1` proves the test bites.
- The overlap test slows the overlay pass to what phase 10 will do, so the reorder is tested against the real timing, not the stub's.
- The `gl-upload.ts` split is a clean move: `onError` callback instead of closing over `errors`, identical argument order.

## Recommended actions
1. Decide S-03 scope (Question 1). If narrowed: use the strict `asset` only in `media:stillFrame`; keep `projectDefRef('MediaAsset')` for the other three, and move the test `test_ipcSchema_%s_rejects_a_relative_asset_path` to stillFrame only.
2. If kept as is: add the `API_CONTRACT.md` Changelog row (no `IPC_CONTRACT_VERSION` bump, same as the dev proposes) and one line in the `ensureDerived` row that a bad path now fails the batch.
3. Add the countError test (Low 3) in the next phase that touches `gl-compositor.ts`; carry Low 2 into P10's brief.
4. `project-manager`: phase 09a Todo steps 0-10 and 12 have evidence, step 11 does not.

## Questions for the user
1. Should the strict `originalPath` rule apply to `media:relinkCheck`, `media:relinkSearch` and `media:ensureDerived`, or only to `media:stillFrame`?
   Khuyến nghị: only `media:stillFrame`. Relink handlers do not read the field, and `ensureDerived` already skips an unusable path per asset; the strict rule there makes one bad asset block a whole batch or a relink.
   Hệ quả nếu chọn sai: if kept on all four, a project whose stored path is empty, relative, a Windows path or over 4096 chars gets no derived jobs for any asset and cannot relink that asset in the UI. If narrowed, the cost on the three cold channels is an unbounded string that main already refuses (the auditor rated it Low, hardening only).
   Độ tin cậy: trung bình (the code facts are cited; how often a foreign `.beto` shows up is unknown, MVP being macOS only).
2. If S-03 stays on all four channels, should the tightening get an `API_CONTRACT.md` Changelog row?
   Khuyến nghị: yes, one row and a note on the `ensureDerived` row; no version bump (input is stricter, shapes are the same).
   Hệ quả nếu chọn sai: a later dev who sends a relative path in a test gets `VALIDATION_ERROR` with no document explaining it; if the owner wants a bump, `ipc-contract.ts:2` already says so and one test checks the Changelog row.
   Độ tin cậy: cao (`ipc-contract.ts:2`).

## Đã thay đổi
Only this report. No code, test, doc or plan file edited. Scratch (copies, scripts, logs) is under `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/rv2/`. One slip: a `cp` landed a copy of `use-preview-engine.ts` (3035 B) in `/tmp/_x/` (an existing directory, not the scratchpad) and I could not remove it under the no-`rm` rule; it is harmless and the caller may delete it.

## Đã kiểm chứng
- `npm run typecheck` rc 0; `npm run lint` rc 0; `npm run test:unit` rc 0, 1227 passed, 145 files; `npm run test:integration -- tests/integration/media/still-frame.test.ts` rc 0, 3 passed.
- `npm run e2e:locked -- tests/e2e/media/still-quit-kills-decode.spec.ts tests/e2e/preview/still-frame.spec.ts`: 3 passed (15.3 s), electron-vite build in the same run rc 0.
- 37 scripted mutants in the scratch copy of the current repo (`mut-r1.out`): 34 red, 3 green (N4, N10, N11 = Low 1 and Low 3); plus the `use-preview-engine` size-check mutant, red (run by hand, copy restored and re-run green 4/4).
- Scanners: security 0 findings on 20 files; type-safety 1 high (pre-existing `ipc-schemas.ts:28`), 6 low.
- `gl-compositor` split: exact diff against the 203-line baseline; the old-code equivalent of N11 is green on the old code too.
- S-03 reach: schema behaviour table above, produced by `validateRequest` in the scratch copy; call sites by `rg` over `src/renderer`.
- Line counts (`wc -l`): `gl-compositor.ts` 177, `still-frame-service.ts` 142, `still-frames.ts` 148, `gl-upload.ts` 34; only `still-frames-cache.test.ts` (214) is over 200.

## Chưa kiểm chứng
- The e2e mutant for the quit wiring (delete `installCancelOnQuit`): the dev's log only; my attempt to repeat it was denied by the permission layer.
- `npm run gate:release`, `npm run test:scripts`, `npm run perf:locked`, and the whole `tests/e2e` folder: not run by me.
- Low 2 (phase-10 overlay hold) and Low 1 are from reading and one mutant; not reproduced with a real overlay producer.
- Whether any real user project carries a non-absolute `originalPath`: no data; I only know the app does not write one.
- Real-device items unchanged: colour shift proxy to still, M1 8 GB numbers, golden (step 11).

## Còn lại
- Owner answer on Question 1 (and 2 if kept). Until then the phase can proceed: Critical 0, Risk medium.
- The auditor's re-check of S-01..S-03 must land before status goes DONE.
- `docs-manager`: `API_CONTRACT.md` row, per the answer.
- P09 step 5 still has to subtract `stillFrameCount` (dev note, unchanged).
- P10 brief: Low 2 (overlay held across `ensure`).
