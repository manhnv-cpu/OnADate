# Code review: P08 export (T-046)

## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, no error output)
- Lint: pass (`npm run lint`, no output)
- Build: not run (`gate:release` locks `out/`; tester runs it next; dev reports exit 0)
- Tests: 209/209 (24 files) for `test:unit` on `tests/unit/shared/export-compiler`, `tests/unit/main/export`, `tests/unit/main/jobs`; full unit, integration, e2e, perf not run (told not to)
- Handoffs: security-auditor (S-01 schema, S-03 identity; already planned)
- Plan tasks: 32/32 present in the tree (core 1-13, S1-S11, security 1-8), missing: none. AC-012/013/014 evidence has a hole, see H-1.

## Scope
- Files reviewed: the 61 source, test and perf files of the dev's list that exist under `src/main/export`, `src/main/jobs` (5 files), `src/renderer/features/export`, `src/shared/export-presets.ts`, `src/shared/export-compiler/**`, `tests/{unit,integration,e2e,perf}/export*`. Read in full: `segment-plan.ts`, `compile-export.ts`, `video-clip-chain.ts`, `audio-chain.ts`, `transition-stage.ts`, `run-job-steps.ts`, `job-runner.ts`, `job-finalize.ts`, `job-types.ts`, `job-errors.ts`, `export-service.ts`, `export-power-blocker.ts`, `export-job-spec.ts`, `export-ipc.ts`, `export-flow.ts`, `export-model.ts`, `export-ui-store.ts`, `export-actions.ts`, `ExportDialog.tsx`, `index.tsx`.
- Base..Head: none. The repo has no git. The range is the dev's file list.
- Not re-run by me: integration, e2e, perf, `BETO_LONG`. I trust the dev's numbers only as claims.
- Pack scanners: security 0 findings on 61 files. Type-safety: 16 HIGH are all `{}` object literals, 12 LOW are `as NodeJS.ErrnoException` and test casts. All false positives or accepted.
- No-git consequence: I cannot diff `job-runner.ts`, `job-types.ts`, `job-finalize.ts`, `job-errors.ts` against the P04 base. "Additive only" is judged by reading. Old `tests/unit/main/jobs/*` pass unchanged (24 files green).

## Critical
none

## High

### H-1. A black gap piece can have one frame too many (video-clip-chain.ts:60-61)
```ts
const src = `color=c=${layer === 0 ? 'black' : 'black@0'}:s=${width}x${height}:r=${fps}:d=${usToFfmpegTime(durationUs)}`;
return { label: g.chain([], [src, `format=pix_fmts=${pix}`, 'setsar=sar=1']), durationUs, clipId: null };
```
- `durationUs = frameToUs(p.f1) - frameToUs(p.f0)` (line 58). Each term is rounded, so the difference can be 1 us over the true N frames.
- The `color` source stops at the first frame whose pts is >= `d`. One us over gives one frame more. No `trim=end_frame` follows, unlike the clip chain (line 68).
- Reproduced with the vendored ffmpeg (`vendor/ffmpeg/bin/ffmpeg`), 30 fps, 1-frame gap starting at frame 1 (`d=0.033334`):
  - `color=...:r=30:d=0.033333` gives 1 frame, `d=0.033334` gives 2 frames.
  - `concat` of that gap and a 1-frame piece gives 3 frames, expected 2.
- Counted over start in 0..1999 and length in 1..40 at 30 fps: 9338 of 80000 combinations (11.7 %) give extra frames.
- Effect: every later piece in the same track and window moves one frame. Audio is placed by `adelay` in ms, so A/V is off by one frame. The tail of the window is cut by `-frames:v`, so the loss is silent.
- Why the tests are green: `frame-accuracy.test.ts:60-69` builds the gap at frame 60 with length 30 (exact us). This is T1: every fixture has the same shape, the shape that breaks is absent.
- How to fix: add `trim=end_frame=${p.f1 - p.f0}` to the gap chain (already in the schema), or compute `d` from the frame count minus half a frame.
- Test to add: a unit test in `compile-export.test.ts` that every gap chain ends in `trim=end_frame=<n>`, plus an integration case with a gap that starts at a non-multiple of 30 frames and has odd length. It must be red on the current code.

## Medium

### M-1. The publish fallback branch has no test (export-service.ts:73-77), review-lessons T5
```ts
if (!PUBLISH_FALLBACK.has(code)) throw err;
if (await exists(outputPath)) return await refused('exists', ...);
await rename(partPath, outputPath);
```
- `rg ENOTSUP|EOPNOTSUPP|EXDEV|PUBLISH_FALLBACK tests` finds nothing for export. `output-identity.test.ts` covers only the `link` path (EEXIST and success).
- Delete the `if` and the 7 existing tests stay green.
- Race judgement: acceptable. The window is the time between `lstat` and `rename`. It only exists on volumes without hard links. The harm is replacing a file the user created in that window with the same name. The attacker needs the same uid (plan accepts the same class of TOCTOU at the plan's S-03 text).
- Two small notes: `EPERM` is also what some permission failures return. The fallback then ends in `rename` failing with `EACCES`/`EPERM`, which maps to `IO_PERMISSION_DENIED`. That is correct. `EXDEV` cannot occur: `.part` is in the same directory as the output.
- Fix: inject `link` (a `deps` arg or `vi.mock('node:fs/promises')`) and add 3 tests: `link` throws `ENOTSUP` and no target gives published; with target gives `exists`; `link` throws `EACCES` gives `IO_PERMISSION_DENIED` and the `.part` is removed.

### M-2. Segment frame count is capped but never guaranteed (video-clip-chain.ts:67-68, 90)
```ts
`fps=fps=${fps}:start_time=...:eof_action=pass`,
`trim=end_frame=${p.f1 - p.f0}`, ...
'-frames:v', String(frames)
```
- `trim` and `-frames:v` only cut. Nothing pads. If a source stops a frame early (phone clip whose video stream is shorter than its container, or jitter above half a frame), a piece or a segment is short. Later pieces shift (concat filter), or later segments shift (concat demuxer), and no step notices.
- The dev already named the jitter limit (Open question 3). The missing piece is a check, not only a fixture.
- Fix options: a post-step `nb_frames` check per segment (ffprobe is allowed), or `tpad=stop_mode=clone` capped to the missing frames (needs a schema entry).
- Evidence I have: reasoning plus the dev's AC-037 (VFR fixture, jitter +-13 ms). No real phone clip. Confidence medium.

## Low

### L-1. `begin()` has no catch (export-flow.ts:43-44; ExportDialog.tsx `onClick={() => void exportFlow.start()}`)
- If `collectRasters` or `invoke` rejects, `finally` resets `starting`, but the user sees nothing and an unhandled rejection reaches the console.
- Fix: catch and `ui.set({ run: failedRun(...) })` with `INTERNAL`.

### L-2. `lastExport` goes to whatever project is current at `job:done` (export-flow.ts:90-91)
```ts
if (before.phase === 'running' && next.phase === 'done' && used !== null) d.apply(setLastExportCommand(used));
```
- If the user opened another project while the export ran, the choices land in that project's undo history. Store the project id in the run and compare.
- I did not check whether opening another project is blocked during export.

### L-3. Step spawn error loses its cause (run-job-steps.ts:61-63)
```ts
} catch {
  return { kind: 'spawn-error', errno: undefined };
}
```
- `jobErrorFor` logs `errno: undefined` and maps it to `FFMPEG_CRASHED`. The throwing step index and error code are lost. Log `errorCode(err)` and the step index here (code only).

### L-4. `errorCode()` fallback is not code-shaped (src/main/jobs/error-code.ts:8)
- Logs show `{"code":"Error"}` (seen in the unit run: `WARN quit confirmation failed {"code":"Error"}`). It is `err.name`, not `/^E[A-Z0-9_]{1,30}$/`. It carries no path, so it is not a leak. It is also not P08 code (the helper is from P04). If the codes-only rule is a gate, return `'EUNKNOWN'` instead.
- Other P08 log calls (`export-service.ts:82,95,169,175`, `export-quit-guard.ts:41`) pass only `errorCode(err)`. No path or stderr found by `rg`.

### L-5. Unlink failure after a successful `link` reports a failed export (export-service.ts:69-78)
- If `link` succeeds and `unlink(partPath)` throws, the output exists but the job ends `INTERNAL`, and the runner then deletes the `.part`. Very rare. Treat `unlink` failure as a warning, not a job error.

### L-6. Files near the 200-line cap (V2)
- `src/main/export/export-service.ts` 194, `src/main/jobs/job-runner.ts` 189. The next addition to `export-service.ts` breaks the cap. `finalizeExportOutput` (30 lines) can move to its own file.

## Tech debt
- `export-service.ts` + app crash: `export-tmp/export-*/` dirs and `<name>.part.mp4` next to the user's file are never swept at startup. Only `cache:clear` (`cache-manager.ts:166-168`) removes the temp dirs. Suggest a startup sweep of `export-tmp` (no export can be running at launch).
- `segment-plan.ts:84-105`: when zones push a cut to `start + maxF`, the last segment can be a few frames long. A 1-frame videotoolbox segment is untested. Low probability, add one `planSegments` test that asserts a minimum last length or merges it.
- Renderer flow tests sit in `tests/integration/export/` and run in the slow ffmpeg lane.

## Declined to judge
- S-01 filter schema depth and S-03 output identity depth: security-auditor owns them.
- Real-device behaviour of `h264_videotoolbox` seams and QuickTime playback: P14.
- `QUALITY_MAP` 45/60/70 values and step weights: owner Q2, provisional by plan.
- 200-clip fd limit of the audio pass: the plan defers it to P14; S10 measured 100.
- AC-030/032/033/036/037 numbers: reported by the dev, not re-run (integration, e2e, perf are tester's).

## Checklist walk (12 items)
1. Correctness: H-1, M-2. Frame grid math checked: `clipOnFrameGrid` edges, `piecesOf` uses grid values only, adjacent clips share frame indices, no overlap or gap. `planSegments`: cut is a frame index, cut < totalF always (`totalF - start > maxF`), zone test is open interval so an edge cut is legal, zones merged once, binary search on `zoneAround` is correct (checked `lo - 1` and the `frame < z[1]` test).
2. Races: publish L-5/M-1. `start()` uses a `starting` flag plus `hasRunningExport()`. `finish()` deletes the job from `all` before `onSettled` in one synchronous run, so there is no window where both are false and the temp dir is still in use. Clean.
3. Errors: L-1, L-3. `onSuccess` errors become typed through `JobResultError` and only that class; a plain error stays `INTERNAL` (test exists). No empty catch except the blocker `stop` catch, which says why.
4. Data: L-6 tech debt (temp sweep). Temp files are `0o600`, `flag: 'wx'`.
5. Type safety: `as NodeJS.ErrnoException` only; `ExportRequest` validated by the contract before `run()`. Lint clean.
6. Tests: see below.
7. Integration: `JobSpec.steps` optional; old jobs take the old path (`job-runner.ts:114-117`); `enqueue` check goes through `validateJobArgs`, which falls back to `validateFfmpegArgs(spec.args)` when no steps. Consumers of `JobSpec` still compile.
8. Observability: L-3, L-4.
9. Quality: small files, comments explain the why (half frame, `start_time`). `export-service.ts` does validation, grants, identity, temp, compile, publish in one file: acceptable at 194 lines, see L-6.
10. Plan completeness: all steps have a file. No `TODO`/`FIXME` (rg empty). Gate greps: `setTimeout|setInterval` in `src/main/export` empty, `-safe` empty.
11. Security first pass: scanner clean. `ffconcat` list uses relative `seg-NNNN.mp4` only, no `-safe 0`. Output `.part` written next to the target and only published after the second identity check. Error payload is code + fixed text + `details.reason`.
12. Performance: audio pass opens one input per audible clip (known, P14). `forbiddenZones` + merge is O(n log n). No N+1.

## Focus answers
1. Segment plan and per-piece chain
   - Grid alignment: correct (item 1).
   - No-cut zones: overlay, cue, transition (+-d around both marks), fade. Colour effect has no zone, as designed. Correct and unit tested.
   - Half-frame `-ss`, `start_time`, `eof_action=pass`, `trim=end_frame`: the reasoning holds when jitter is under half a frame. With seek = in - 16 666 us and `start_time` = in - seek, a frame stamped in +-13 ms of the cut rounds to slot 0, and the frame before the cut (cut - 33 ms +- 13 ms) is still before the seek and is dropped. Margin is about 3.7 ms. M-2 covers the case beyond it. Clamp at 0: `Math.max(0, inUs - half)` and `start_time = inUs - seekUs`, tested.
   - Audio once: yes (`audio-chain.ts`, one pass, `apad` + `atrim`). `adelay` is rounded to whole ms, up to 0.5 ms off, well under a frame.
   - Concat demuxer: `-c copy`, list has relative names, `-f concat` plus `concat,mov` whitelist, no `-safe`. OK.
   - Gap pieces: H-1.
2. Job steps and runner
   - Cancel inside a step: `cancel()` sets the flag and cancels the current process; the loop checks the flag before each step and again at the end (line 69), so a cancel that lands during the last step cannot publish. Cancel between steps: handled. Sync throw on step 2: handled (test exists).
   - Cleanup: `tempPaths` = every file the plan creates inside `tmpDir` (filtered by prefix, so no media path can be listed); `finish()` deletes them, and the `.part` on any error, before the event. `onSettled` does non-recursive `rmdirSync`.
   - `onSettled` releases the blocker once (`released` flag), also when enqueue throws.
   - mkdtemp dir: removed on success, failure and cancel (tests `segment-cleanup`, e2e per dev). Crash leftover: tech debt.
   - Additive rule: `job-runner.ts` change is the 2-line branch at 114-117, the `validateJobArgs` call at 156, and the import. `JobSpec.steps` is optional. I could not diff against base.
3. Publish: `link` + `unlink` is atomic for `overwrite=false` (no check-then-write). Fallback judged acceptable (M-1), but it needs tests.
4. Rulings
   - `force_divisible_by=2`: agree. `pad` centre offsets are aligned by ffmpeg for yuv420p; the option is closed in the schema.
   - `JOB_RUNNING` on a second export: agree. Code exists in `ipc-error-codes.ts`; UI also blocks it (`start()` guards, fieldset disabled).
   - Renderer tests in `tests/integration/export`: accept for now. `tests/integration/relink/relink-flow.test.ts` is the precedent and CI runs the integration job (`ci-verify.yml:70-94`). They need no ffmpeg, so `tests/unit/renderer` is the right home; move when the owner agrees (tech debt).
   - `job:*` buffering: agree. Buffered only while `starting && jobId === null`, replayed after `ui.set({run})`. Test exists (`..._event_before_start_answered_is_replayed_for_its_job`).
   - Other rulings (extra files, `segmentRule` option, `extraTempPaths`, output-is-input before exists, in-dialog overwrite alert, AC-030 project shape): no objection. AC-030 does not exercise VFR decode cost; P14 re-measures, as the dev says.
5. Renderer
   - Monotonic progress: main (`run-job-steps.ts:43` `Math.max`) and renderer (`export-model.ts:45` `Math.max`) both enforce it.
   - `lastExport` only on `job:done`: `export-flow.ts:91` requires `running -> done`. Failed and cancelled never call `apply`. L-2 is the only gap.
6. Tests: see below.
7. Size and logs: no code file over 200 (largest `export-service.ts` 194, test `compile-export.test.ts` 185). Log calls carry codes only (L-4 for the label shape).

## Test quality
- Names follow `test_[system]_[situation]_[expected]` in every file I opened; AAA comments are present in the samples I read (`frame-accuracy`, `compile-export-segments`, `export-ui-flow`).
- Can the tests fail? Unit tests for the compiler, runner and steps: yes, written RED-first per the dev's table, and `output-identity` has a mutation control (3 failed). UI tests were written after the code. The dev's mutation check (remove `Math.max`, remove the `lastExport` apply) turned 2 tests red. I accept that as a negative control; I did not repeat it (integration lane not allowed). `ExportDialog.tsx` and `ExportProgress.tsx` have no render test, so wiring such as `disabled={running}` is covered by e2e only.
- T1: see H-1. All frame-exact integration cases use CFR coded fixtures and gaps on exact-us lengths.
- T2: no negative control exists for the `link` fallback (M-1).
- T3: integration job is in CI (`ci-verify.yml:70`), unit job at `:31`. Perf specs and `BETO_LONG` run only by hand.
- T4/T6: no `it.each` with interpolated names found in the export tests; the loops I saw guard with `toHaveLength`.

## Positive observations
- One job, many steps, one `onSettled`: the blocker and temp dir each have a single owner.
- Typed errors only through `JobResultError`; renderer never receives stderr or paths.
- The AC-037 root cause is written down with the four failed designs, and the half-frame rationale is in the code comment.
- `starting` flag plus runner list closes the double-start window.

## Recommended actions
1. Fix H-1 (trim the gap source to its frame count) and add the two red-first tests. Re-run `frame-accuracy` and `segment-seams` after.
2. Add the three `link` fallback tests (M-1).
3. Decide on M-2: a per-segment frame-count check, or document the jitter limit as accepted with the P14 real-clip test.
4. L-1 to L-5 can go in one small fix commit.
5. Startup sweep of `export-tmp` and stray `.part.mp4`: queue as a task.

## Questions for the user
1. Should a segment whose frame count comes out short fail the export (check before mux), or be padded by cloning the last frame?
   - Khuyến nghị: check the frame count of each segment before the mux step and fail with `FFMPEG_EXIT_NONZERO`. A visible failure is better than a silent one-frame shift. Padding can come later.
   - Hệ quả nếu chọn sai: with no check, a phone clip with larger jitter shifts every later part of the export by a frame and nobody is told. With a check but wrong threshold, a good export fails.
   - Độ tin cậy: medium (the shortfall path is reasoned from the filter options and the dev's AC-037 history; no real phone clip was run).
2. Is it acceptable to ship the `link` fallback (exists-check then rename) on exFAT/SMB with the small overwrite race?
   - Khuyến nghị: yes, with the 3 tests of M-1 added.
   - Hệ quả nếu chọn sai: on those volumes a file the user created at the same name within milliseconds is replaced. A stricter rule (refuse export on volumes without hard links) would block exports to common USB drives.
   - Độ tin cậy: high (code at `export-service.ts:73-77`; the window is one `lstat` to one `rename`).
3. Should a running export be bound to its project, so `lastExport` is written to the project it was started from?
   - Khuyến nghị: yes, store the project id in `ExportRun` and skip `apply` on mismatch (L-2). Or block opening another project while exporting.
   - Hệ quả nếu chọn sai: wrong project gets a `lastExport` entry and an extra undo step.
   - Độ tin cậy: medium (I did not check whether another project can be opened during an export).

---

## Re-review fix round 1

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (security scanner, 13 changed/new src files, 0 findings; type-safety scanner printed no weak-type hit on them)
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: not run (`gate:release` locks `out/`; tester runs it next; dev reports exit 0)
- Tests: 261/261 (34 files) for `vitest run --project unit` on `tests/unit/main/export`, `tests/unit/main/jobs`, `tests/unit/shared/export-compiler`, run before and after my mutations. Full unit, integration, e2e, perf not run (told not to); dev's numbers are claims.
- Handoffs: none new. security-auditor S-01..S-05 are the dev's other fixes in this round and are for the auditor's own re-check.
- Plan tasks: 32/32 unchanged; findings H-1, M-1, M-2, L-1..L-6 closed (table below). Open: tech-debt items below, none blocks.

### Closure table
| Finding | Where it is closed | Test that can fail | My mutation (restored, `cmp` equal) |
|---|---|---|---|
| H-1 gap +1 frame | `video-clip-chain.ts:63` gap chain ends in `trim=end_frame=${p.f1 - p.f0}` | `compile-export-frame-counts.test.ts` (unit); `frame-accuracy` odd-length gaps (integration, not run) | removed the trim: 1 unit test red |
| M-1 publish fallback | `export-publish.ts` with injected `PublishOps` | `export-publish.test.ts` (8) | removed the `exists` check in the fallback: `..._target_exists_returns_exists_target_unchanged` red |
| M-2 short segment | `run-job-steps.ts` `verifyFrames` (ffprobe `nb_frames`, fail closed on non-integer), `video-clip-chain.ts` sets `expectFrames` | `run-job-steps-verify.test.ts` (8) | dropped the count compare: 1 red; made garbage pass: 4 red |
| L-1 `begin()` catch | `export-flow.ts` try/catch, `INTERNAL` code only | `export-ui-flow-guards.test.ts` (integration, not run; read: asserts code, no `/Users/secret` in state, retry works) | not mutated (integration lane) |
| L-2 `lastExport` project | `ExportRun.projectId`, compared at `job:done` (`export-flow.ts:98`) | same file, 2 cases incl. same-project positive and `canUndo` false | not mutated (integration lane) |
| L-3 step spawn cause | `run-job-steps.ts:71` logs `{ code, step }` | `run-job-steps-verify.test.ts` start-failure cases | dropped `step`: 2 red |
| L-4 log code shape | `logCode()` in `error-code.ts`, used in every P08 file | `error-code-shaped.test.ts` (9) | fallback back to `err.name`: 8 red |
| L-5 unlink after link | `export-publish.ts:83` `.catch` to `log.warn` | `export-publish.test.ts` (`unlink` throws EIO, output kept, `ok`) | removed the catch: 1 red |
| L-6 size | `export-service.ts` 145, `export-publish.ts` 94, `job-runner.ts` 190 | n/a | no code file over 192 lines (`tests/unit/main/jobs/job-runner.test.ts`, P04) |

Also mutated: `export-activity.ts` without `|| busy()` turns `export-cache-clear.test.ts` red (S-05 wiring is pinned).

### New files
- `export-activity.ts`: correct. Default `() => false` is fail-open before registration, but `registerExportIpc` registers it before any handler can run; `media-ipc.ts` reads it at call time. Pinned by the mutation above.
- `export-publish.ts`: correct. `refused` and the outer catch both remove the part; the `link` success path ends `ok` even if `unlink` fails (runner removes the part later); the fallback `rename` failure falls into the outer catch and maps `EACCES`/`EPERM` to `IO_PERMISSION_DENIED`. `uniquePartPath` draws at most 16 names, cuts the base to 120 characters.
- `export-tmp-sweep.ts`: correct. Missing folder is 0, not an error; a failing entry is logged by code and skipped; `rm` unlinks a symlink entry, does not follow it (4 unit tests). `index.ts:43` runs it before `registerAllHandlers()`, so no export can be running.
- `export-limits.ts`: two constants, used in `compile-export.ts` before graph validation. 64 and 256 are provisional (dev question 3).
- `logCode`: correct, errno-shaped or `EUNKNOWN`, never name or message.

### Additive on P04 files
- `job-runner.ts` 190 lines. By reading: `JobSpec.steps` optional, one branch in `spawnJob` that passes `probePath` and `log` to `runJobSteps`, `validateJobArgs` in `enqueue`. The single-process path is the same call as before. No git, so no diff against base; old `tests/unit/main/jobs/*` pass unchanged.
- `job-types.ts`: `verifyFrames?` optional. `job-errors.ts`: one union member and one `case`; `switch` has no default and typecheck passes, so it is exhaustive. `error-code.ts`: `errorCode` body unchanged, `logCode` added. `job-finalize.ts`, `cancel-on-quit.ts` not touched in this round (no `segment-frame-count` hit outside `run-job-steps.ts`, `job-errors.ts`, `job-types.ts`; none in `ffmpeg-spawn-policy.ts`).

### Dev rulings
1. `segment-frame-count` as its own `JobOutcome` kind: holds. It keeps `ffmpeg-spawn-policy.ts` (outside OWNED) untouched, renderer sees `FFMPEG_EXIT_NONZERO` + `details.reason`, and the exhaustive switch forces any future consumer to handle it. Cost: the reason string is not in the `FfmpegFailureReason` type; fine until P14.
2. `logCode` beside an unchanged `errorCode`: holds. P04 tests pin `errorCode`'s name fallback. Residual: `job-runner.ts` lines 58, 66, 81, 135 and `index.ts:30-31` still use `errorCode`, so a P04 log line can still say `Error`. Follow-up, not this ticket.
3. Startup-sweep e2e spec outside OWNED: accepted (PM accepts). It is the only test of the 3-line wiring in `index.ts`. I did not run it.
4. Quit in the start window shows the dialog: holds. If the user quits, `will-quit` calls `cancelAll()` (sets `closing`), `enqueue` throws `JobRunnerClosedError` and `run()` maps it to `INTERNAL`; a leftover temp dir is swept at next launch. If the user keeps exporting, nothing changes. The window is a few ms.

### No regression
- Segment chain: clip pieces unchanged (`-ss` half frame, `start_time`, `trim`); only the gap chain gained a trim. 261 unit tests green. Integration seam and frame-accuracy cases are tester's.
- Runner: single-process path untouched; step path adds one ffprobe per segment (about 20 ms, dev measured perf 61.8 s vs 300 s limit, not re-run).
- Cancel during probe: `current` is the probe, `cancel()` reaches it, outcome `cancelled` is returned before the next step (unit test exists).

### New findings
- Low, N-1: `jobErrorFor` logs `segment-frame-count` as `{ kind }` only. The step index and the counted frames are lost, so an operator cannot tell which segment failed. Log `step` (and the two counts) at the `verifyFrames` return, numbers only (`job-errors.ts` case, `run-job-steps.ts:85`).
- Low, N-2 (T6): `export-ui-flow-guards.test.ts:37` uses `it.each(['collectRasters','invoke'])` with a static title, so both cases carry the same name and a failure does not say which. Use a `for` loop with the case in the title.
- Tech debt still open: hidden `.<name>.beto-<hex>.part.mp4` left by a crash is never swept (dev says so, by design); 1-frame last segment test from my first report still not added; renderer flow tests still in the integration lane; no render test for `ExportDialog.tsx`.

### Declined to judge
- Real behaviour of the new integration cases (`part-file-safety`, `segment-frame-count`, `frame-accuracy` odd gaps): they need real ffmpeg, tester runs them. I did not run integration, e2e, perf.
- Caps 64/256 and the generic message for `too-many-inputs` and `segment-frame-count`: owner and P14.

### Questions for the user
1. Is a generic "ffmpeg could not process this media" acceptable for a short source (segment-frame-count) until P14, or should the dialog name the cause before release?
   - Khuyến nghị: acceptable until P14, but log the step index (N-1) now so support can find the clip.
   - Hệ quả nếu chọn sai: a user whose phone clip is shorter than its container sees a failed export with no hint and retries the same project.
   - Độ tin cậy: medium (no real phone clip run; the check itself is proven by unit mutation and the dev's integration case).
2. Should the P04 call sites of `errorCode` (`job-runner.ts`, `job-finalize.ts`, `cancel-on-quit.ts`, `index.ts`) move to `logCode` in a follow-up, retiring the name fallback?
   - Khuyến nghị: yes, as a small P04 follow-up with its two pinned tests updated; not in T-046.
   - Hệ quả nếu chọn sai: two helpers live side by side and a P04 log line can still read `Error` instead of an errno-shaped code.
   - Độ tin cậy: high (the call sites are listed above by `rg`).
