## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (no git), the P08 file list in `reports/fullstack-developer-261124-p08-export.md` · surface: upload (untrusted project → ffmpeg argv), file-system writes, IPC trust boundary · env: Electron main process on macOS, self-built ffmpeg, local tests only
- Verdict: FIX_BEFORE_DEPLOY (one High: S-01. No floor applies. It would be BLOCK if P08 reached users before the fix.)
- Findings: 0 Critical, 1 High, 1 Medium, 4 Low · scanner: 0 findings on 36 files (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/p08-audit/scan.md`) · gitleaks: not run (not installed) · npm audit: not run (no git, so I cannot tell whether a lockfile changed)
- Top finding: S-01. `export:start` deletes any existing `<output>.part.mp4` with no grant and no identity check. This can be the user's source media.
- Not assessed: the renderer export UI (`src/renderer/features/export/*`; the renderer is untrusted, so main is the control). Actual RSS/thread counts above 100 clips (no perf runs, per the brief). Behaviour on real exFAT/SMB volumes.

## Findings
### S-01 [High] The `.part` companion is deleted without a grant or an identity check, which can destroy source media
- Boundary: `export:start` (renderer IPC) → `rm` on a file next to the granted output. The grant covers only `output`.
- Scenario: the project uses `/Users/u/Movies/trip.part.mp4` as a clip, so it is read-granted. The user exports and types `trip` (or `Trip`, because APFS ignores case) in the save panel. N-01 grants `/Users/u/Movies/trip.mp4`, which does not exist yet. `run()` derives `partPath = trip.part.mp4` and calls `rm(partPath, {force:true})` before any job runs. The source clip is gone. Then the segment pass fails with `no-such-file`, and the runner's failure cleanup runs `rm(partPath)` again. Any unrelated user file with that name is lost the same way. No prompt, no grant.
- Evidence:
  - `src/main/export/export-service.ts:142`: `const partPath = \`${output.slice(0, -'.mp4'.length)}.part.mp4\`;`
  - `src/main/export/export-service.ts:153`: `await rm(partPath, { force: true }); // a \`.part\` left by a crash: ffmpeg runs with -n and would refuse it`
  - `src/main/jobs/job-runner.ts:62-63`: on failure, cleanup removes `spec.partPath`.
  - The identity checks (`export-service.ts:139,152,65`) test only `output`, never `partPath`.
  - The spec says the opposite (`phase-08-security-requirements.md:33`: "`-n` (không ghi đè `.part` có sẵn)").
  - The test `tests/unit/main/export/export-service-temp-files.test.ts:37` (`test_exportService_start_removes_a_stale_part_file_of_an_earlier_crash`) locks the deletion in.
- Impact: silent loss of user media, or of any file named `<name>.part.mp4` in the chosen folder. This bypasses the path-guard write model: only `output` has a write grant.
- Remediation: make the part file app-owned and unique.
  - Use `partPath = join(dirname(output), \`.${basename(output, '.mp4')}.beto-${randomBytes(6).toString('hex')}.part.mp4\`)`.
  - Retry while `lstat` finds it.
  - Delete line 153. Never `rm` a file main did not create.
  - If you keep a fixed name instead, then when `partPath` exists, refuse with `EXPORT_OUTPUT_EXISTS` and `reason: 'part-exists'`. Also add `partPath` to the `isInput` check, using the same `isInput(partPath, assets)` as line 139.
  - Update the test at `export-service-temp-files.test.ts:37`.
- Verify with: `test_exportStart_existing_part_named_input_is_not_deleted` in `tests/integration/export/output-identity.test.ts`.
  - Arrange: read-grant `dir/out.part.mp4` as a clip asset and write-grant `dir/out.mp4`.
  - Act: `export:start`.
  - Assert: the `size`/`mtimeMs`/bytes of `out.part.mp4` are unchanged.
- Confidence: high (static path, no guard upstream).

### S-02 [Medium] No cap on ffmpeg inputs per pass, so a crafted project can exhaust memory and threads
- Boundary: project JSON from IPC → one `-i` per clip in the window (video), or per audible clip on the whole timeline (audio).
- Scenario:
  - A project with 1 granted video asset and 1 track of 900 one-frame clips (30 fps) or 1,800 (60 fps) makes one segment pass with about 900 to 1,800 inputs.
  - With K video tracks it is K × that. Tracks have no limit either.
  - ffmpeg opens and decodes every input of a pass at once. That means one demux thread and one decoder (plus frame threads) per input, so RSS and thread count grow linearly.
  - Somewhere below about 2,000 inputs, macOS ARG_MAX (1 MiB) stops the spawn with E2BIG, which is a clean failure. Below that size the machine runs into memory pressure for up to `defaultJobTimeoutMs` per step.
- Evidence:
  - `src/shared/export-compiler/video-clip-chain.ts:51,65`: `g.input(...)` per piece, per lane.
  - `src/shared/export-compiler/audio-chain.ts:17-18`: one input per audio clip.
  - `src/shared/project/project-schema-defs.ts:82-84`: `assets`/`tracks`/`clips` have no `maxItems`.
  - `src/shared/project/project-constraints.ts`: no count limit.
  - The developer measured 100 clips only (report Q2).
- Impact: a local DoS of the user's machine, plus a failed export. No data loss.
- Remediation:
  - Add `MAX_INPUTS_PER_PASS` in `compileExport`, checked next to `validateFilterScript` (`compile-export.ts:42-46`). Suggested values: 64 video, 256 audio. Over the cap ⇒ `VALIDATION_ERROR` with `reason: 'too-many-inputs'`.
  - Longer term: one `-i` per asset plus `split`/`asplit` + `trim` (already the P14 fallback).
  - Add `maxItems` on `tracks` and `clips` in the project schema.
- Verify with: `test_compileExport_window_with_more_inputs_than_cap_returns_VALIDATION_ERROR` in `tests/unit/shared/export-compiler/compile-export.test.ts`.
  - Arrange: 1 track of 200 one-frame clips inside 30 s.
  - Act: `compileExport`.
  - Assert: `ok:false`, `reason 'too-many-inputs'`.
- Confidence: medium (memory and thread growth inferred from ffmpeg's per-input threading, not measured).

### S-03 [Low] Unused `rasters` are accepted, written in parallel, and their size is unbounded
- Boundary: `export:start.rasters` (up to 20,000 `Uint8Array` of any size) → `writeFile` in `export-tmp`.
- Scenario: a compromised renderer sends 20,000 rasters. `Promise.all` queues 20,000 opens before any write, so main can hit EMFILE. While that lasts, other main-process fs work fails (log, autosave). The bytes also land on disk until cleanup. P08 never reads rasters (`overlay-stage.ts` is a stub).
- Evidence: `src/main/export/export-service.ts:114-120`; `src/shared/ipc-schemas.ts:78-80`. `refId` is a uuid, so there is no path traversal (checked).
- Impact: temporary EMFILE in main, disk churn. Self-DoS only.
- Remediation:
  - Until P10: reject `rasters.length > 0` (`reason: 'rasters-unsupported'`).
  - In P10: require `refId ∈ textOverlays[].id ∪ subtitleCues[].id`, cap the total bytes, and write sequentially.
- Verify with: `test_exportStart_rasters_not_in_project_refused` in `tests/unit/main/export/export-service.test.ts`.
  - Arrange: 1 raster with a random uuid.
  - Act: `start`.
  - Assert: `VALIDATION_ERROR`, and the tmp dir is empty.
- Confidence: high for the code path, medium for EMFILE (depends on the fd limit).

### S-04 [Low] A crash or SIGKILL of main leaves an orphan ffmpeg and leftover temp files, with no startup sweep
- Boundary: main dies → the child is reparented. Its timers lived in main.
- Scenario:
  - Force Quit (SIGKILL) during the audio pass of a 60 min project. ffmpeg keeps running the current step with no watchdog or timeout until it finishes.
  - `export-tmp/export-XXXX/` and any `.part` stay behind.
  - `exportTmp` is swept only by `cache:clear all`. On the next export to the same name, S-01 deletes the stale part.
  - D1 itself holds: `before-quit` is vetoed (`export-quit-guard.ts:29-43`), and `will-quit` cancels (`cancel-on-quit.ts:15-17`). There is no `app.exit`, `process.exit` or `quitAndInstall` in `src/main` (rg: empty).
- Evidence: `src/main/ffmpeg/spawn-ffmpeg.ts:28` (plain spawn, no lifetime link); `src/main/index.ts:33-35` (creates `exportTmp`, never empties it); `src/main/cache/cache-manager.ts:165-169`.
- Impact: CPU and disk until the step ends, plus stale temp data in the user's cache dir.
- Remediation:
  - At `whenReady`, before `registerAllHandlers`, remove every entry of `exportTmp` (no job can run at startup).
  - Optionally pass the step's limit to ffmpeg itself (`-timelimit <s>`), so an orphan also stops.
- Verify with: `test_startup_sweeps_export_tmp_entries` (unit, with fake fs paths).
  - Arrange: create `exportTmp/export-abc/seg-0000.mp4`.
  - Act: run the startup init.
  - Assert: `exportTmp` is empty.
- Confidence: medium (assumes `-progress pipe:1` write errors do not stop ffmpeg, because ffmpeg ignores SIGPIPE).

### S-05 [Low] `cache:clear all` can delete a starting export's temp dir
- Boundary: `cache:clear` while `export:start` is between `mkdtemp` and `enqueue`. `hasRunningJobs` is still false in that window.
- Scenario: the renderer calls `export:start` and then `cache:clear {scope:'all'}` at once. `clear` deletes `export-tmp/*` recursively, including the new dir, so the export fails with `INTERNAL` or `FFMPEG_EXIT_NONZERO`.
- Evidence: `src/main/media/media-ipc.ts:16` (`hasRunningJobs: () => getJobRunner().list().length > 0`); `src/main/cache/cache-manager.ts:165-169`; `src/main/export/export-service.ts:146-173`.
- Impact: a failed export. Self-DoS, no data loss.
- Remediation: let `hasRunningJobs` also return true while `exportService` is `starting`. Or have `clear` skip `exportTmp` entries newer than the app start, once S-04 adds the startup sweep.
- Verify with: `test_cacheClear_during_export_start_refused_JOB_RUNNING` (unit).
- Confidence: high.

### S-06 [Low, pre-existing P03, now also on the `export:start` path] The overlap check is quadratic in clips per track
- Evidence: `src/shared/project/project-constraints.ts:76`: `lanes.set(c.trackId, [...(lanes.get(c.trackId) ?? []), c]);` copies the lane on every clip.
- Scenario: 100k clips on one track means about 5×10⁹ element copies on main's event loop. All IPC freezes for seconds or more.
- Remediation: `const lane = lanes.get(id) ?? []; lane.push(c); lanes.set(id, lane);`, plus the `maxItems` from S-02.
- Confidence: high for the complexity. Wall time not measured.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| IPC `export:start` payload | type confusion, NaN/Infinity, `__proto__` keys, path strings | ajv schema `ipc-schemas.ts:71-82` (enums for preset/quality, `absPath`, uuid refId); integer/number types reject NaN/Infinity; `ipc-router.ts:26` sender check | no count caps (S-02, S-03) |
| Project → filter graph (S-01 injection) | `/opt=file`, unknown options, free strings, separators `, ; [ ] : '` `\` | `validate-filter-script.ts:10-13,67-89`; `Object.hasOwn` at `:75,82`; called on every graph at `compile-export.ts:42-46`; values come only from integers/enums (`video-clip-chain.ts:60-73`, `audio-chain.ts:20-28`) | none |
| Graph/args → spawn | `-/opt`, `*_script`, missing whitelists, shell | `ffmpeg-spawn-policy.ts:80-96` at enqueue (`run-job-steps.ts:23-31`, `job-runner.ts:153-154`) and at spawn (`spawn-ffmpeg.ts:25-28`, `shell:false`, minimal env) | none |
| Concat list | absolute/escaped entries, `-safe 0`, other demuxers | list text from indexes only (`compile-export.ts:17,57`); `-f concat` + `concat,mov` (`export-job-spec.ts:19-20`); no `-safe` in src (dev gate rg) | none |
| Output publish (S-03) | output = input (hard link, symlink, case alias), overwrite, TOCTOU | `export-service.ts:46-50,59-88,137-140,152`; grant `resolveAllowed(...,'write')` at `:127`; N-01 `save-target.ts:26-34` | `.part` companion (S-01); exFAT/SMB fallback window (accepted, same uid) |
| Temp dir | symlink race, permissions, cleanup | `mkdtemp` (0700) `:146`; `writeFile` `wx` 0600 `:117,154`; runner cleanup `job-runner.ts:61-64`; `rmdirSync` `:165-170` | no startup sweep (S-04); clear race (S-05) |
| Errors/logs | stderr text or paths to the renderer | `job-errors.ts:44-69` fixed messages + reason; `errorCode` codes only (`error-code.ts:6-9`); redacted tail only in the log | none |
| Lifetime | concurrent exports, blocker leak, quit | `starting` + `hasRunningExport` `export-service.ts:184-191`; blocker released once `export-power-blocker.ts:13-37`; D1 `export-quit-guard.ts:26-43` | orphan after SIGKILL (S-04) |

## Checked, no finding
- New schema entries: `fps.start_time` (`video-clip-chain.ts:64,67`) is `inUs - max(0, inUs - halfFrame)`, which lies in [0, halfFrame]. `fps.eof_action` is the literal `pass`. `trim.end_frame` is `f1 - f0`, a positive integer. Values >1e21 or <1e-6 print in exponent form, and `NUMBER` (`validate-filter-script.ts:12`) rejects them, so the check fails closed.
- `usToFfmpegTime` throws on non-finite input (`time.ts:9-11,30-31`); `run()` catches it as `INTERNAL` (`export-service.ts:174-178`).
- Validator parsing: a quote or backslash only protects a separator. The value then contains it and fails every kind. A label inside a chain (`scale=w=1[x]`) fails the value or name check. `scale@x` and leading whitespace fail the name lookup.
- `fps` is an enum (30/60); preset size comes from `EXPORT_PRESETS`; `QUALITY_MAP[presetId][quality]` keys are enum-validated.
- `-filter_complex` is never `-/filter_complex` or `_script` (`export-job-spec.ts:23`). The dev gate rg was empty, and the policy runs twice.
- Input paths are absolute, normalised and NUL-free (`ffmpeg-spawn-policy.ts:67-71`). The asset path is the canonical grant result (`export-service.ts:102`).
- Raster `refId` is a uuid, so `join(tmpDir, 'raster-<uuid>.png')` cannot traverse.
- `link(2)` and `rename(2)` do not follow a symlink at the destination, so the publish cannot write outside the chosen dir through a planted link. The identity check order (is-input before exists) is right (`export-service.ts:138-140`).
- Error payload: `refused`/`fail` carry `{reason}` only. The JobResultError pass-through is at `job-finalize.ts:21`. The dev's e2e test 3 asserts keys ⊆ {code,message,retryable,details} (not re-run here).
- powerSaveBlocker: released on enqueue throw and on every `finish` via `onSettled` (`job-runner.ts:66-79`).
- Unit tests run in this session: `npm run test:unit -- tests/unit/shared/export-compiler/validate-filter-script.test.ts tests/unit/shared/export-compiler/filter-policy.test.ts` → exit 0, 2 files, 31 tests passed.

## Next steps
1. owner: fullstack-developer. Fix S-01 (unique app-owned part name, drop `rm` of a pre-existing file, update `export-service-temp-files.test.ts:37`). Then S-02 (input cap). Then S-03 to S-05.
2. owner: tester. Add the Verify-with tests above. Re-run `tests/integration/export/output-identity.test.ts` and `tests/unit/main/export`.
3. owner: code-reviewer. Re-review after the fixes. The Risk line can drop to Medium once S-01 is closed, and to Low once S-02 is closed.
4. owner: PM. S-06 belongs to P03 code. Track it as a follow-up.

## Unresolved questions
1. Is P08 built into anything users run (a beta DMG) before P13?
   - Khuyến nghị: treat S-01 as a merge gate anyway. The fix is small and the impact is lost user media.
   - Hệ quả nếu chọn sai: if a build ships with S-01, a user who exports next to a `*.part.mp4` loses that file with no prompt.
   - Độ tin cậy: high.
2. S-01 fix shape: a unique hidden part name, or refuse when `<name>.part.mp4` exists?
   - Khuyến nghị: a unique name (`.<name>.beto-<hex>.part.mp4`). It needs no new error code or UI, and a crash leftover never blocks the next export.
   - Hệ quả nếu chọn sai: with "refuse", users who crashed once get `EXPORT_OUTPUT_EXISTS` until they delete the file by hand. With a unique name and no S-04 sweep, hidden leftovers pile up next to outputs.
   - Độ tin cậy: medium-high.
3. Cap values for S-02 (inputs per pass)?
   - Khuyến nghị: 64 video inputs per segment and 256 audio inputs. Re-tune after the P14 200-clip run; switch to one input per asset if real projects hit the cap.
   - Hệ quả nếu chọn sai: too low refuses legitimate heavily-cut projects. Too high leaves the memory DoS open.
   - Độ tin cậy: medium (not measured above 100 clips).

## Re-audit fix round 1

### Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (no git), files of "## Fix round 1" in `reports/fullstack-developer-261124-p08-export.md` · surface: file-system writes, IPC trust boundary, untrusted project → ffmpeg · env: Electron main on macOS, local tests only
- Verdict: MERGE_WITH_FOLLOWUP. S-01, S-02, S-03 and S-04 are closed. S-05 is closed for one order only (R-02). The S-04 fix adds one new Low (R-01). No floor applies.
- Findings: 0 Critical, 0 High, 0 Medium, 2 Low, 1 hardening note · scanner: 0 findings on 20 files (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/75be244a-1074-4072-abc4-53eb3a9fd13e/scratchpad/p08-reaudit/scan.md`) · gitleaks: not run · npm audit: not run (no lockfile change claimed)
- Unit tests: `npm run test:unit -- tests/unit/main/export tests/unit/main/jobs/{run-job-steps-verify,error-code-shaped,job-errors-segment-frame-count}.test.ts tests/unit/shared/export-compiler/compile-export-input-caps.test.ts` exit 0, 14 files, 89 passed (`.../scratchpad/p08-reaudit/unit2.txt`).
  - The first run failed 8 tests (`.../unit.txt`). Another process was mutating sources in place at the time: `error-code.ts` mtime was 19:16:10, a separate `vitest run` was active, and 5 src files had mtimes later than the dev report. Once that process ended, the files were hash-stable and the re-run was green.
- Top finding: R-02. `cache:clear all` accepted first can still delete the temp dir of an export started during the clear.

### Status of the round-0 findings
| ID | Status | Evidence |
|---|---|---|
| S-01 | Closed | See "S-01 detail" below |
| S-02 | Closed. No bypass found. The per-input cost at 64 inputs was not measured. | `compile-export.ts:44` checks every segment pass and the audio pass after the build, before validation and before any process. Every video lane in a window shares one pass (`video-clip-chain.ts:51,67`), so many tracks count together. Empty lanes are dropped (`:36,51`). Gap `color` sources are filters, not `-i`, and there are at most inputs + layers of them. Windows run one process at a time (`run-job-steps.ts:89`), so many windows cost time, not memory. Audio-only clips count in the audio pass. Mux has at most 2 inputs. Rasters are refused (S-03), so no `image` inputs exist. |
| S-03 | Closed | `export-service.ts:75` refuses before any grant, temp dir or blocker. `writeRasters` (`:63-69`) cannot be reached. |
| S-04 | Closed, new Low R-01 | `index.ts:43` runs the sweep before `registerAllHandlers` (`:46`). The sweep only touches `join(exportTmp, name)` (`export-tmp-sweep.ts:21,29`). `rm` with recursive+force unlinks a symlink entry and does not follow links inside it (unit `test_sweepExportTmp_symlink_entry_is_removed_without_touching_its_target`). |
| S-05 | Partly closed (R-02) | `start()` sets `starting` synchronously before its first await (`export-service.ts:136-137`). `hasRunningExport` covers `starting` and every queued or running export (`:41`; `runner.list()` reads `all`, `job-runner.ts:171`). `cache:clear` asks this at call time (`media-ipc.ts:17`, `export-activity.ts:13-14`; the default parameter is read on each call). Only the order "export first, clear second" is guarded. |

### S-01 detail
- Collision: the name is `.<base>.beto-<12 hex>.part.mp4` (`export-publish.ts:41-43`). The suffix is 48 bits from `crypto.randomBytes`, and production does not pass `partSuffix` (`export-ipc.ts:19`). A taken name is never reused: up to 16 draws are made, then `INTERNAL` (`:42-46`, `export-service.ts:93-94`). `lstat` does not follow a symlink, so a link at the candidate name counts as taken. APFS lookups ignore case and normalization, so `.Trip…` versus `.trip…` also counts as taken. A source clip named `<name>.part.mp4` can no longer match (integration `part-file-safety.test.ts`, per the dev report).
- Long names: I checked an 80 × "ế" name on APFS here. The part name is 268 bytes (108 characters) and was created, because the APFS limit is 255 characters. ASCII names are cut to 120. No failure.
- Who removes the part: `finalizeExportOutput` removes it only after mux exited 0. Mux writes with `-n` (`compile-export.ts:56`), so that file was created by this export. The runner's failure cleanup (`job-runner.ts:65`) runs only when the job fails.
- Residual, accepted: if a foreign file appears at the random name between the `lstat` (`export-service.ts:93`) and the mux spawn, mux refuses it (`-n`) and the cleanup deletes it. This needs a same-uid local process that knows a 48-bit name. The name is not exposed: `list()` returns no paths, and logs carry codes only. Such a process can already delete the user's files. No change needed.
- Publish: `link(2)` and `rename(2)` do not follow a symlink at the destination. The identity check runs again at publish (`export-publish.ts:69`). A refusal removes only the app's own part (`:64-66,88`). After a successful `link`, the extra name is unlinked, and a failure there is only logged (`:83`).

### Frame-count check (M-2)
- Input is trusted. The path is `pass.outputPath` = `<mkdtemp dir>/seg-NNNN.mp4` (`compile-export.ts:40`, `export-job-spec.ts:28`), inside a 0700 app dir. The args are `buildInputArgs` (with whitelists) plus constants (`run-job-steps.ts:13,80`), with `shell:false` through `runProcess`.
- It fails closed:
  - no ffprobe path ⇒ `spawn-error` (`:79`);
  - ffprobe cannot start ⇒ `spawn-error` (`:81`);
  - a non-ok exit or timeout passes through (`:83`);
  - anything except `^\d+$` equal to the plan's count ⇒ `segment-frame-count` (`:85`).
- Output is capped at 64 bytes. The mapping has fixed text plus a reason (`job-errors.ts:49-51`). Production wires `probePath` (`job-runner.ts:117`).

### Logs
- New lines carry codes only: `logCode` (`error-code.ts:15-17`), `{code, step}` (`run-job-steps.ts:71`), `{count}` (`index.ts:44`), and codes in `export-publish.ts`, `export-service.ts` and `export-tmp-sweep.ts`.
- `index.ts:30-31` and `job-runner.ts` still use `errorCode`. Its fallback is the error name, which is not a path. This is accepted under dev ruling 4.

### New findings
#### R-01 [Low] The startup sweep deletes the temp dir of an export running in another BETO instance
- Boundary: second app start → `sweepExportTmp` → recursive `rm` of the first instance's `export-XXXX`.
- Scenario: the user starts a second instance (`open -n -a BETO`, or runs the binary directly) while the first instance exports. The second instance empties the shared `~/Library/Caches/BETO/export-tmp`. The first export then fails at its next step (`FFMPEG_EXIT_NONZERO` or `INTERNAL`).
- Evidence: `src/main/index.ts:43` `const swept = await sweepExportTmp(paths.exportTmp, { log });`. `rg 'requestSingleInstanceLock|second-instance' src/main` is empty.
- Impact: a failed export. No data loss: inputs live outside `export-tmp`, and the part is removed by the first instance's cleanup.
- Remediation: call `app.requestSingleInstanceLock()` at the top of `index.ts`, quit when it returns false, and focus the existing window on `second-instance`. This also protects autosave and the cache, which have the same sharing.
- Verify with: `test_secondInstance_quits_and_keeps_first_export_tmp` (e2e). Arrange: app A with an entry in `export-tmp`. Act: launch app B with the same dirs. Assert: B exits and the entry is still there.
- Confidence: medium. I did not launch two instances. On a double-click, macOS Launch Services normally reuses the running app.

#### R-02 [Low] S-05 in reverse order: an accepted `cache:clear all` still wipes an export that starts during the clear
- Boundary: `cache:clear {scope:'all'}` → `exportTmp` loop, racing `export:start` → `mkdtemp`.
- Scenario: the renderer sends `cache:clear all`. Nothing is running, so `tryClear` passes (`cache-manager.ts:177`). `clear` awaits `scan()` and the per-key removals (`:155-163`). `export:start` arrives during those awaits. `hasRunningExport` is false, because nothing checks whether a clear is running, so the export creates `export-XXXX`. The clear then reaches `readdir(exportTmp)` and `rm` (`:166-168`) and deletes the export's dir. The export fails.
- Evidence: `src/main/cache/cache-manager.ts:168` `await rm(join(paths.exportTmp, name), { recursive: true, force: true });`. `export-service.ts:136` checks only its own activity. The unit test `export-cache-clear.test.ts:38` covers only "export first, clear second".
- Impact: a failed export. Self-DoS only, no data loss.
- Remediation (smallest): drop the `exportTmp` loop from `clear`. After S-04, every entry there is either a live export or a leftover that the next startup sweep removes. Alternative: re-check `hasRunningJobs()` inside `exclusive` right before the loop, and have `export:start` refuse with `JOB_RUNNING` while a clear is in progress.
- Verify with: `test_exportStart_during_cache_clear_keeps_its_temp_dir` in `tests/unit/main/export/export-cache-clear.test.ts`. Arrange: a slow `scan`. Act: `tryClear('all')`, then `start()` before the clear resolves. Assert: the export's temp dir and its files exist after the clear.
- Confidence: high (code path). Not run.

#### Hardening note (not scored)
`sweepExportTmp` and `clear('all')` follow a symlink at `export-tmp` itself, because `readdir` resolves it. If a same-uid process or the user replaces that folder with a link to `~/Movies`, startup empties `~/Movies`. This needs same-uid write access to the cache dir; the dev-only `BETO_CACHE_DIR` override applies only to unpackaged builds (`app-paths-resolve.ts:27`). Optional fix: `lstat(exportTmp)` and skip the sweep unless it is a real directory.

### Next steps
1. owner: fullstack-developer. R-02 (drop the `exportTmp` loop in `clear`, or add the reverse guard). R-01 (single-instance lock). Both can wait for a follow-up ticket.
2. owner: tester. Add the two Verify-with tests.
3. owner: PM. Find which process mutated `src/main/jobs/error-code.ts` and 4 other files around 19:15-19:16 while this audit ran. An in-place mutation run that crashes leaves a mutant in the tree.
4. owner: code-reviewer. The Risk line for P08 security can be Low.

### Unresolved questions
1. R-02 fix shape: remove the `exportTmp` loop from `cache:clear all`, or keep it with a two-way guard?
   - Khuyến nghị: remove the loop. The startup sweep (S-04) already owns leftovers, and fewer deleters means fewer races.
   - Hệ quả nếu chọn sai: if the loop stays without the reverse guard, a clear followed by an export keeps failing that export. If the loop is removed, leftovers from a failed `onSettled` stay until the next start (bytes only).
   - Độ tin cậy: high.
2. R-01: add `requestSingleInstanceLock` now (it touches `index.ts`, outside P08's OWNED list) or in a later ticket?
   - Khuyến nghị: a follow-up ticket before the first build that users run. Two instances also share autosave and the cache index, which goes beyond P08.
   - Hệ quả nếu chọn sai: if it is deferred past release, a user who opens a second window with `open -n` loses a running export, and could hit autosave conflicts that are not assessed here.
   - Độ tin cậy: medium.
3. S-02: are 64 inputs safe for high-resolution sources? The perf run measured about 10 inputs per segment at 1080p.
   - Khuyến nghị: in P14, measure peak RSS for one segment with 64 pieces of a 4K HEVC source. Lower the cap, or add `-threads 1` per input, if RSS exceeds the 2 GB limit.
   - Hệ quả nếu chọn sai: if the cap is too high for 4K, a heavily cut 4K project still causes memory pressure. If it is too low, legitimate edits are refused.
   - Độ tin cậy: medium (inferred, not measured).

### Addendum: fix round 2 (log line in `verifyFrames`)
- `src/main/jobs/run-job-steps.ts:84-89` (mtime 20:18:24):
  - `actual` is a `Number` only when the stdout matches `^\d+$`; otherwise it is left out.
  - The log payload is `{step, expected, actual?}`, numbers only. Neither the path nor the ffprobe text reaches the log.
- The check still fails closed: `undefined !== check.frames` ⇒ `FRAME_COUNT_MISMATCH`.
- The renderer payload has not changed (`job-errors.ts:49-51`, reason only).
- The rename in `export-ui-flow-guards.test.ts` is test-only, so there is nothing to audit.
- `npm run test:unit -- tests/unit/main/jobs/run-job-steps-verify.test.ts` exit 0, 13 passed (`.../scratchpad/p08-reaudit/unit3.txt`).
- Item 6 (logs) still holds after round 2: codes and numbers only. Verdict unchanged: MERGE_WITH_FOLLOWUP.
