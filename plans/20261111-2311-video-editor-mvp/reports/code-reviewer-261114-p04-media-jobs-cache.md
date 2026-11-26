## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean
- Typecheck: pass (`npm run typecheck` exit 0, run by me)
- Lint: pass (`npm run lint` exit 0, run by me)
- Build: not run (told not to; `out/` holds a test-hooks build, and the e2e below ran against it)
- Tests: unit 474/474 (46 files, exit 0) · integration 38/38 (2 files, exit 0) · e2e media 4/4 (exit 0)
- Handoffs: security-auditor (beto-media Origin deviation, S-01/S-04/S-05 spawn policy, timeout cap) · qa-reviewer (Cmd+Q path, multi-import queue order)
- Plan tasks: 9/10, missing: perf (step 11, `tests/perf/media-derived.spec.ts` not written; dev says outside OWNED). Open debt: P01 M8 `derived-store.ts` not touched

## Scope
- Files reviewed: `src/main/{ffmpeg,jobs,cache,media}/**` (all 25 files, incl. jobs-ipc, media-ipc, media-protocol, media-protocol-handler), `src/renderer/features/media-bin/**`, `tests/unit/main/{jobs,media,cache}/**`, `tests/unit/renderer/media-bin/**`, `tests/integration/media/**`, `tests/e2e/media/import.spec.ts`. Read for context: `security/path-guard.ts`, `shared/media-url.ts`, `shared/ipc-schemas.ts`, `settings/settings-store.ts`, `renderer/state/derived-store.ts`, `renderer/features/project/use-close-guard.ts`, `main/index.ts`.
- Base..Head: no git repo, no range. The listed files as they are on disk at 2026-11-14 17:42.
- Pack scanners over the 49 files: security scan 0 findings. Type-safety scan: 10 "empty object {}" hits (all `{}` spread/literal values such as `: {}` in ternaries, not types) and 22 `as` casts; I read them, none hides a shape mismatch. Dropped as false positives. Cast `probe-parser.ts:10` is behind a `typeof` check; `media-protocol-handler.ts:105` `Readable.toWeb(...) as ReadableStream` is the known Node/DOM typing gap.
- Negative controls (scratchpad copy `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad/review/p04/`, repo untouched):
  - C1 remove the watchdog re-arm (`run-process.ts:70`): unit jobs 38/38 still green, integration `import.test.ts` 12/12 still green. See M2.
  - C2 make export count toward the cap of 2: `test_jobRunner_export_kind_runs_before_queued_proxy` goes red. Good tooth.
  - C3 Cmd+Q runtime experiment (spec written only in the copy): dirty project + running 4K proxy + `app.quit()`; result `windows=1 jobsBefore=1 jobsAfter=0`. See H1.

## Critical
none

## High

### H1. `before-quit` cancels every job even when the quit is aborted (Cmd+Q with unsaved edits)
`src/main/jobs/jobs-ipc.ts:20`
```ts
app.on('before-quit', () => void runner.cancelAll());
```
`before-quit` fires before windows are asked to close. `use-close-guard.ts:7-9` says "Cmd+Q goes through the same path because quitting closes the window first": the `beforeunload` handler cancels the close and shows the Lưu/Bỏ/Huỷ modal. If the user picks Huỷ, the app lives on but its jobs are already SIGTERMed.
Verified, not guessed: in a copy, imported the 60 s 4K clip (job running), called `app.quit()` from the main process, waited 1.5 s: window count stayed 1, `job:list` went 1 to 0. The renderer drops `JOB_CANCELLED` silently (`media-bin-model.ts:58`), so the bar just vanishes, no proxy appears, and nothing re-queues until the project is reopened (`MediaBin.tsx:44-46` runs `ensureDerivedForProject` only when `projectId` changes). An export (P08, same runner) would die the same way.
Fix: move the call to `will-quit` (emitted only after all windows closed, quit is certain) or `window-all-closed`/`quit`. Keep it synchronous so SIGTERM goes out before exit. Add an e2e that cancels the quit and asserts the job survives (the control spec in the scratchpad is the starting point). Item 2, 3.

## Medium

### M1. Job timeout has no upper bound and overflows `setTimeout` on a crafted duration (S-04 weakness)
`src/main/ffmpeg/ffmpeg-spawn-policy.ts:30-33`, used at `src/main/ffmpeg/run-process.ts:58`
```ts
const scaled = Number.isFinite(durationUs) && durationUs > 0 ? Math.ceil((4 * durationUs) / 1000) : 0;
return Math.max(120_000, scaled);
...
const wallClock = setTimeout(() => stop('timeout'), o.timeoutMs);
```
`durationUs` comes from the media header via `probe-parser.ts:46-48`, with no ceiling. Measured: `setTimeout(fn, 4e15)` prints `TimeoutOverflowWarning ... set to 1` and fires after 2 ms. So a file declaring more than about 149 h gets its job killed at once with `JOB_STALLED reason='timeout'` (confusing, fails safe). Below that, a file declaring 100 h gets a 400 h wall clock, so the S-04 limit is attacker-controlled; only the 60 s no-progress watchdog is left. `parseProbeJson` also accepts durations that make `Math.round(seconds*1e6)` infinite.
Fix: clamp in `defaultJobTimeoutMs` (for example `Math.min(max(...), 6 h)`) and clamp again in `runProcess` to `2**31-1`; reject or cap absurd durations in `parseProbeJson` (BR-005 says 60 min; policy question Q6). Add tests for 1e12 s and 150 h. Item 1, 4. Handoff security-auditor.

### M2. No test pins the 60 s watchdog re-arm; the stalled reason is not asserted (T2, T5)
`src/main/ffmpeg/run-process.ts:70` `if (parsed.updates.length > 0) armWatchdog();`
Negative control C1: deleting this line leaves all unit and integration tests green. The longest real job in tests is well under 60 s, and the wall-clock test uses `timeoutMs: 1000`. Regression effect: every proxy or export longer than 60 s is killed (the dev found this class once already in the first e2e run). `deps.watchdogMs` is injectable but no test sets it.
Also `test_jobRunner_no_progress_60s_reports_JOB_STALLED` (`job-runner.test.ts:118-129`) asserts only `code` and `retryable`, not `details.reason === 'unknown'`, so the deliberate "stalled is `unknown`, timeout is `timeout`" ruling is unpinned.
Fix: test with `watchdogMs: 400` and a fake that reports every 150 ms for 1.5 s, must finish `done`; and add the `reason` assertion to the stalled test.

### M3. Cache is trimmed only after a derived job finishes; limit never applied at startup or on change
`src/main/cache/cache-manager.ts:132` (`evictToLimit`) is called only from `derived-service.ts:72` (`stored()`). `media-ipc.ts:13` never calls it at startup.
Consequences: a cache over the limit (after a crash, or after the user lowers the limit) stays over until some job completes; `cache:getUsage` can report `bytes > limitBytes` indefinitely. Related to Q5: P03 has landed, and `settings/settings-store.ts:80` exports `readSettings(): Promise<AppSettings>` with `cacheLimitBytes` (line 11, 20 GB default), but `CacheDeps.limitBytes(): number` is synchronous. "Only the lambda changes" (`media-ipc.ts:12`) is therefore not true; it needs an in-memory mirror of the setting or an async `limitBytes`. `.part` and `waveform.pcm.tmp` left by a crash are counted but never swept at startup (dev lists it as a known gap).
Fix: at `registerMediaIpc`, mirror the setting, call `evictToLimit()` once, and call it again when `settings:write` changes `cacheLimitBytes`. Item 4.

### M4. beto-media "no Origin is served": my view (security-auditor rules)
`src/main/media/media-protocol-handler.ts:57-58`
```ts
const origin = request.headers.get('Origin');
if (origin !== null && origin !== deps.appOrigin) return new Response(null, { status: 403, ... });
```
Deviation from the owner-approved text is real and the reason is credible (the e2e passes only with it; `<video crossorigin>` loaded a proxy). My assessment:
- The practical exposure is small. Only windows loaded by the app can request `beto-media://`. Foreign navigation and `window.open` are blocked (`web-contents-hardening.ts:14-22`, the e2e `web-preferences` spec). Every served path still passes `resolveAllowed` plus the extension allow-list plus `O_NOFOLLOW` plus `fstat().isFile()`, so even a request with no Origin gets only what the renderer could already read through IPC grants. The scheme is not registered as an OS protocol client.
- What is lost: the server-side early refusal. What remains: the ACAO is only ever `app://beto`, so Chromium refuses a cross-origin read.
- Unmeasured: the dev measured the Origin header only for the `app://beto` page. Whether a foreign-origin frame would carry `Origin` (making the 403 branch live) or not (making it dead code) has not been tested, and the 403 branch is currently tested only with a synthetic `Request`.
- Opinion: accept as the least bad option, as a documented deviation (amend S-04 rule 5 in the plan and the header at `media-protocol.ts:17-21`), conditional on one measured test that a foreign-origin frame cannot read the response. Not Critical.

### M5. `getDerived` can hand back a proxy of the other fps without saying so
`src/main/media/derived-service.ts:136`
```ts
const found = profile ? (cache.lookup(key, profile) ?? cache.lookup(key, cache.latestProfile(key) ?? profile)) : null;
```
When the requested profile (30 or 60 fps) is not ready, it falls back to the newest proxy on disk, which may be a different fps. The result has no marker of which profile it is (S1: plausible-but-wrong value instead of a visible miss). Preview (P07) mapping frames on a 60 fps timeline against a 30 fps proxy would drift. The dev documents it. Fix: only fall back when `profiles` has no entry for the asset (after restart), or return the profile id with the paths.

### M6. No unit test for the derived-service failure paths, `cancelAll`, or `jobs-ipc`
`derived-service.ts` has no unit file; only the integration happy paths (`test_derived_second_request_hits_cache_no_spawn`, `test_derived_concurrent_requests_share_one_job`). Unpinned: proxy fails, so no thumbs/waveform are queued, the cache lock is released (`onSettled`) and `cache:clear` works afterwards; a job id that died is re-queued (`alive()` at line 51); `cancelAll` stops running and queued jobs and resolves (`job-runner.ts:165-169`, used only in `afterEach`). The `before-quit` wiring (H1) has no test at all.

### M7. Single-row thumbnail sprite will not display for long clips
`src/main/media/derived-jobs.ts:60` `tile=layout=${count}x1`, 90 px high, width follows the aspect: about 160 px per cell for 16:9. The row passes 16384 px (common GPU texture limit) at about 100 s; 10 min is about 96 000 px; the 3600 cap gives about 576 000 px (dev's own number). Also `tile` holds the whole sprite in memory (about 200 MB at the cap) and two such jobs may run together. P09 will draw this from the renderer. Confidence on the exact Chromium decode limit is medium (not measured). See Q2.

## Low

- `src/main/media/derived-service.ts:33,63` `pending` never loses entries (one per key|profile|kind). Tiny, but it is the unbounded map you asked about; `profiles` is capped (line 46, `clear()` at 5000, safe because of the `latestProfile` fallback). Fix: `pending.delete(slot)` in `onSettled`.
- `src/main/media/derived-service.ts:118` `computeFingerprint(path)` runs with no prior `stat`. `importOne` stats first (`media-import-service.ts:29-30`), `verifiedTarget` does not. `open(path,'r')` on a FIFO blocks a libuv thread (needs a read grant on a FIFO, so very unlikely). Open with `O_NONBLOCK` or stat first.
- `src/main/media/media-import-service.ts:27` `resolveAllowed(path,'read')` also grants paths under the app cache dirs (`path-guard.ts:114`, `appReadDirs`). A renderer can import or ensureDerived a file that lives in the proxy folder, which LRU may later delete. Harmless to secrecy; consider refusing `isDerivedPath`.
- `src/main/media/derived-service.ts:107-110` `ensureDerivedAssets` probes sequentially (up to 30 s each, 5000 assets allowed by schema). Only uncached files probe, so mostly fine; consider the same 4-way pool as import.
- Queue order: follow-up thumbnail and waveform jobs are enqueued when the proxy finishes (`derived-service.ts:74-83`), so with 20 files imported they wait behind all 20 queued proxies. AC-010 "thumbs and waveform within 5 s" can fail on multi-import. Give follow-ups priority over queued proxies. qa-reviewer.
- `src/main/jobs/jobs-ipc.ts:20` `cancelAll()` is not awaited and the `.part` removal (`job-runner.ts:70-73`) is async, so a quit can leave `.part` files. Covered by the startup sweep suggested in M3.
- `src/main/cache/cache-index.ts:28-31,38-41` `JSON.parse(...) as {entries?: Entry[]}` and a bare `catch {}` on write: an unwritable index silently drops LRU order (reset to 0 on rescan). Log once. `saveCacheIndex` uses a fixed `.part` name (C1); safe today (single process, synchronous write).
- `src/main/media/derived-service.ts:71,81` `measure()` runs inside `onSuccess`, before `tempPaths` cleanup, so `waveform.pcm.tmp` (about 57 MB/h) is counted in the entry until the next scan. Overcount only.
- `src/main/ffmpeg/spawn-ffmpeg.ts:40` `terminate()` has no caller (YAGNI; P08 may use it, then keep).
- `src/main/jobs/job-runner.ts:165-169` `cancelAll` uses `this.cancel`; breaks if destructured. `run-process.ts:56` `cancel()` after a natural exit leaves a 2 s timer that kills a dead child (no effect).
- Test files over the 200-line cap (V2): `tests/unit/main/jobs/job-runner.test.ts` 241, `tests/integration/media/import.test.ts` 222, `tests/integration/media/protocol.test.ts` 216. Largest src files are fine: `cache-manager.ts` 187, `job-runner.ts` 182 (187 is near the cap; the next addition from M3 will cross it, so split `cache-manager` first).
- Tests use `it.each` with `%s` titles (`protocol.test.ts:48,62`, `derived-jobs.test.ts:30`, spawn-policy test). The repo runs vitest 5.1.0, so the T6 truncation seen on 4.1.x did not show; names print fine.

## Checklist walk (12 items)
1. Correctness: runner logic checked line by line. Cap 2 with export bypass correct (`job-runner.ts:68,131`, control C2). Cancel SIGTERM, 2 s, SIGKILL, `.part` deleted: correct and tested. Watchdog 60 s `JOB_STALLED reason='unknown'` vs wall-clock `reason='timeout'`: correct. ffprobe 30 s gives `MEDIA_PROBE_FAILED reason='timeout'` (`probe.ts:33-36`). `-progress pipe:1 -nostats` added in the runner (`run-process.ts:40`), tested. Findings: H1, M1, M5.
2. Atomicity and races: single-threaded runner, `exclusive()` serialises evict/clear, `busy` locks acquired before enqueue and released in `onSettled`, thumbs lock taken before the proxy lock is released (`onSuccess` runs before `onSettled`). Clean. Minor: Low timer note.
3. Error handling: every post-processing await is caught (`job-runner.ts:79-86`), `send` and `onSettled` guarded, ENOSPC mapped to `DISK_FULL`. Silent catches only in cache index (Low).
4. Data and side effects: timeouts on every spawn (M1 caveat), stderr tail bounded (`TAIL_KEEP*2`, `MAX_LINE`), progress carry capped (`MAX_CARRY`), `collected` capped, `all`/`running`/`queue` drain, `pending` does not (Low). M3, M7.
5. Type safety: boundaries parse `unknown` (probe-parser checks every field, `loadCacheIndex` filters). No `any`. Scanner hits triaged above.
6. Tests: wide and mostly strong (naming `test_[system]_[scenario]_[expected]`, AAA, real ffmpeg in integration, fake bin in unit, no `electron` import in `tests/unit` or `tests/integration/media`: `rg` returned nothing). Gaps M2, M6. T1: fixtures of the runner cover signal, exit, hang, ignore-term, so shape variety is good; probe fixtures include cover art and zero size. T3: CI runs unit, integration and e2e (`.github/workflows/ci-verify.yml:31,64,94`). T4: the `for`/`each` cases are fixed lists, not derived from the code.
7. Integration: contract unchanged (`ipc-contract.ts` v2), channels all registered, `derived-store` consumer exists and its `job:done` listener is started (`renderer/main.tsx:14`). `JobSpec.onSettled` is the only addition. Renderer calls `media:ensureDerived` on project open.
8. Observability: failures logged with kind, exit code, reason, redacted tail; job ids are not in the log lines (`jobErrorFor` logs `kind` only). With 2 parallel jobs a log line cannot be tied to an asset. Suggest adding `jobId` and `assetId`.
9. Code quality: small focused files, one spawn site pinned by a source-scan test, clear comments. The `queue()`/`followUps()` closure in `derived-service.ts` is dense but readable.
10. Task completeness: see Plan tasks line. No TODO/FIXME in scope.
11. First-pass security (S-01, S-04, S-05): argv arrays, `shell:false`, minimal env, `-nostdin`, `stdin: ignore` (`spawn-ffmpeg.ts:27-28`). Inputs must be absolute and normalised (`assertAbsoluteInputPath`); a real file named `-y` imports as a path (integration test). Every `-i` needs both whitelists and the format set is a closed list (`validateFfmpegArgs`); `-/opt` and script options refused. `assertTypedFilterGraph` enforces `^[a-z][a-z0-9_]*$` names, number/size/enum values, no test-only filter; I tried the `/opt=`, positional (`scale=720:-2`), `;` and label cases by reading the regexes: all refused. Stderr reaches the renderer only as code + fixed message + `details.reason` (`job-errors.ts`, `probe.ts`); the log gets at most 20 redacted lines. S-05 ffconcat and HLS tests pass against real ffprobe. Cache paths: key must match 64 hex, profile `^[a-z0-9][a-z0-9-]{0,63}$` (`cache-manager.ts:44-46,72-77`), so no traversal. beto-media: `fromMediaUrl` then `resolveAllowed` then extension allow-list on both requested and canonical, `O_NOFOLLOW|O_NONBLOCK` and `fstat().isFile()`, GET/HEAD only (405), single range with 206/416, `nosniff`, ACAO exactly `app://beto`, abort destroys the stream (fd test). Open points: M1, M4, three Low items.
12. First-pass performance: ffmpeg runs off-thread; main-thread sync work is `statSync` x3 per lookup and one `readdirSync` in `latestProfile` (fine). Sprite memory M7. `persist()` rewrites the whole index synchronously on every `record` (small).

review-lessons: T2 and T5 hit in M2; S1 hits in M5; S2 clean (comments match code, including the updated header in `media-protocol.ts`); C1 noted (Low); G5 none (500-path import is capped by schema); G6: fail-closed everywhere in the spawn and protocol path (tested).

## T-021 and P03 interaction
- `file-identity` is correctly not used here: P04 only reads user files and writes into cache folders whose names come from a 64-hex key plus constants, so no input/output aliasing is possible. The identity check stays an export (P08) duty. One edge: because `resolveAllowed(...,'read')` includes `writeFiles` (`path-guard.ts:111`), importing a path that is a write grant works, and that is what S-03 wants for later export.
- P03: see M3. `readSettings()` already exists, so the "not yet wired" note is outdated, and the wiring is not one lambda.

## Tech debt
- `src/renderer/state/derived-store.ts` (P01 review M8): only `CACHE_MISS` should mean empty (line 32 treats every failure as empty), wrap `toMediaUrl` (lines 35-38), bound `known` (line 19), test with a fake `api`. Still open.
- `tests/perf/media-derived.spec.ts` missing; `tests/perf/` does not exist.
- Startup sweep of `*.part`, `waveform.pcm.tmp` in the cache (M3).
- mp3 still untested (no fixture; LGPL cannot encode it).

## Declined to judge
- Sprite layout for P09 (grid vs single row): a P09/contract decision; I give a view in Q2 but did not measure Chromium limits.
- Packaged-app behaviour of `ffmpegBinDir` (`process.resourcesPath/bin`) and signing/notarisation of vendor binaries: P13, not run.
- Intel fallback `-b:v 4M` (`derived-jobs.ts:52`): no Intel machine, not verified.
- Perf numbers (AC-008 4K 60 s proxy, AC-010 5 s): perf spec not written, no real clips; I did not time anything.
- `concat`/`image2` format whitelists and `-safe 0` use: owned by P08.
- Whether a foreign-origin frame carries an `Origin` header in Electron 45: not measurable from this scope (M4).

## Positive observations
- One spawn site, enforced by a source-scanning test; policy checked again inside `spawnFfmpeg`, so a future caller cannot skip it.
- `RunProcess` separates timers and kill escalation from job semantics; outcome type is a closed union that maps 1:1 to errors.
- Fake binary approach (`fake-ffmpeg.mjs` plus shims) gives real signals, real pids, real escalation in unit tests without Electron.
- Protocol handler is Electron-free and tested with real `Request`/`Response`, including FIFO, symlink, abort and fd count.
- Fingerprint key defined once in `shared/project/fingerprint-key.ts` and reused (no drift).
- The dev reported its Origin deviation and the open gaps honestly; the report's numbers matched what I re-ran.

## Recommended actions
1. Fix H1 (`will-quit` instead of `before-quit`) and add the cancel-quit e2e. Blocks Risk = high.
2. Add the M1 clamp and tests; ask security-auditor about the cap and about M4.
3. Add the M2 tests (watchdog re-arm, stalled reason) and the M6 derived-service failure-path and `cancelAll` tests.
4. At startup and on settings change: mirror `cacheLimitBytes`, call `evictToLimit`, sweep stale `.part`/tmp (M3).
5. Decide the sprite layout before P09 starts (Q2) and the follow-up job priority.
6. Split the three test files over 200 lines; delete `pending` entries on settle; remove or use `terminate()`.
7. Schedule `derived-store.ts` M8 and the perf spec as owned tickets (Q3, Q4).

## Questions for the user

1. Accept the beto-media Origin deviation (no Origin served, foreign or `null` Origin 403)?
   - Khuyến nghị: yes, as a documented deviation, after `security-auditor` rules and one measured test that a foreign-origin frame cannot read the response; amend S-04 rule 5 and the `media-protocol.ts` header.
   - Hệ quả nếu chọn sai: if "403 without Origin" is kept, no proxy plays at all (e2e shows it); if the deviation hides a path for a foreign frame, granted media could be read by a page loaded in a BETO window (today blocked by navigation hardening).
   - Độ tin cậy: cao về dữ kiện của ứng dụng (e2e và code), trung bình về rủi ro với frame ngoài (chưa đo).

2. Keep the single-row thumbnail sprite or move to a grid?
   - Khuyến nghị: do not defer to P09. Switch now to a fixed grid (constant cell size and column count kept in `src/shared`, rows from `durationUs`), file name `sprite-...-v2.png`; no IPC contract bump is needed because `thumbIntervalUs` already exists and the cell size becomes a shared constant.
   - Hệ quả nếu chọn sai: a row wider than 16384 px (beyond about 100 s of 16:9) may fail on GPU upload or cost large memory (576 000 px at the cap); changing later needs a profile bump and a regenerate of the cache.
   - Độ tin cậy: trung bình (kích thước sprite tính từ code, giới hạn giải mã của Chromium chưa đo).

3. Who writes `tests/perf/media-derived.spec.ts`?
   - Khuyến nghị: a follow-up ticket owning `tests/perf/media/**`, run on the M1 8 GB machine with `BETO_REAL_MEDIA_DIR`; thresholds from the spike (4K 60 s proxy at most 21 s, thumbs plus waveform at most 5 s).
   - Hệ quả nếu chọn sai: AC-008 and AC-010 timings stay unmeasured inside the app when P14 starts.
   - Độ tin cậy: cao (dev report và plan step 11).

4. Who fixes `derived-store.ts` (P01 review M8)?
   - Khuyến nghị: a small P01-owned ticket now, before P05/P07 start reading `useDerived`: only `CACHE_MISS` means empty, wrap `toMediaUrl`, bound `known`, test with a fake `api`.
   - Hệ quả nếu chọn sai: any `getDerived` error other than `CACHE_MISS` (for example `INTERNAL`) shows as "no derived files", hiding a real fault; `known` grows with every asset seen.
   - Độ tin cậy: cao (`derived-store.ts:19,32,35-38`).

5. Should `cacheLimitBytes` apply live or at startup?
   - Khuyến nghị: live, through an in-memory mirror updated by the settings write path, plus one `evictToLimit` at startup and one on each change (M3). `readSettings` is async, so do not read it inside the sync `limitBytes()`.
   - Hệ quả nếu chọn sai: startup-only means a lowered limit does nothing until restart; a live setting without an eviction trigger still changes nothing until the next job finishes.
   - Độ tin cậy: trung bình (hành vi mong muốn của người dùng chưa được xác nhận; hiện trạng code đã kiểm tra).

6. Is there a maximum media duration at import (BR-005 mentions 60 minutes)?
   - Khuyến nghị: reject or cap above a fixed ceiling (for example 6 h) in `parseProbeJson` with `MEDIA_UNSUPPORTED`, and clamp the job timeout to 6 h (M1).
   - Hệ quả nếu chọn sai: with no ceiling a crafted header sets the job wall clock freely (or hits the 1 ms overflow); with too low a ceiling a legitimate long recording cannot be imported.
   - Độ tin cậy: trung bình (số ngưỡng là đề xuất của tôi; lỗi tràn setTimeout đã đo).


---

## Re-review 1 (fix round 1)

### Verdict
- Critical issues: 0
- Risk: medium (0 High; H1 closed; new Mediums are test gaps, no logic bug found)
- Secret scan: clean (pack scanner, 66 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, exit 0, run by me)
- Lint: pass (`npm run lint`, exit 0, run by me)
- Build: not run (told not to; `out/` holds a test-hooks build)
- Tests: unit 579/579 (63 files) · integration 46/46 (6 files), both run by me · e2e not run (told not to; tester runs it)
- Handoffs: none new. security-auditor re-audit of S-01..S-06 is the PM's step; I read the fixes against the audit and found no gap (see "Audit cross-check").
- Plan tasks: 9/10, missing: perf spec (step 11 -> T-025, owner decision D12)

### Scope
- Files reviewed: all files listed in the brief (66 files: `src/main/{ffmpeg,jobs,cache,media}/**`, `window/{beto-session,app-protocol,create-main-window,send-to-renderer}.ts`, `security/web-contents-hardening.ts`, `shared/thumbnail-sprite.ts`, unit/integration/e2e tests of those areas, `media-protocol-session.spec.ts`, `renderer-origin.spec.ts`). Read for context: `index.ts`, `ipc/register-all-handlers.ts`, `settings/settings-store.ts`, `logging/logger.ts`, `use-close-guard.ts`, the dev's "Fix round 1" and the audit.
- Base..Head: no git repo, no range; files as on disk 2026-11-14 ~18:30.
- Mutation controls: scratch copy `.../scratchpad/rr1/` (deleted after use); the repo was not edited. 25 single-line mutations, results below. Baseline in the copy: 14 test files / 122 tests green before mutating.
- Type-safety scan: 7 "empty object {}" hits (all `{}` literals in ternaries/spreads, plus `data: {}` in a test) and 16 `as` casts. Read; false positives. No `any`.

### Status of the first-review findings

| Finding | Status | Evidence (mutation = I changed one line in the copy and ran the tests) |
|---|---|---|
| H1 `before-quit` | FIXED | `cancel-on-quit.ts:13` binds `will-quit`; mutate to `before-quit`: 2 unit tests red. Quit-veto e2e `quit-with-jobs.spec.ts` asserts window count 1 and `job:list` > 0, so it is red for the old code and also red if the guard did not veto. Not run by me. Positive path untested: see R1 |
| M1 timeout bound | FIXED | `ffmpeg-spawn-policy.ts:36` cap 6 h, `run-process.ts:60` `Math.min(o.timeoutMs, MAX_TIMER_MS)` (2^31-1 confirmed at `ffmpeg-spawn-policy.ts:23`), `probe-parser.ts:51` refuses > 24 h. Remove the clamp in `run-process`: red (`..._does_not_fire_at_once`). Remove `Math.min(JOB_TIMEOUT_CAP_MS...)`: red. Remove the 24 h check: red |
| M2 watchdog + stalled reason | FIXED | Remove `if (parsed.updates.length > 0) armWatchdog();`: red (`job-runner-limits ... rearm_the_watchdog`). Change stalled reason `'unknown'` to `'timeout'`: red. Dev widened timings to 1.5 s / 3.5 s after a flake; fine |
| M3 cache limit live | FIXED in code, glue untested | `cache-limit-wiring.ts` + `cache-sweep.ts`; drop the startup `evictToLimit`: 3 red; sweep skipped while jobs run: red. `media-ipc.ts:16-17` (live `limitBytes`, the `wireCacheLimit` call) has no test: R1 |
| M4 Origin deviation | RESOLVED by D7 | Session binding replaces the missing control. Handler keeps 403 for a visible foreign Origin: remove it, `test_mediaProtocol_foreign_origin_gets_no_acao` red. e2e `media-protocol-session.spec.ts` covers a default-session window and its worker (not run by me) |
| M5 other-fps proxy | FIXED | Swap the `??` operands in `getDerivedFiles`: red. Residual: Low below |
| M6 failure-path tests | FIXED | `derived-service.test.ts` (8 tests). Mutations red: remove `cancelAll` loop (6 red), queue cap removal (2 red), PCM delete after measure (red), per-profile waveform slot (red). `pending.delete` removal: GREEN, see Low |
| M7 sprite | FIXED | `thumbnail-sprite.ts` grid 160x90, 50 columns, 3600 cells = 8000x6480. `THUMB_MAX_COLUMNS` 50 -> 5000: 2 red. Integration asserts the real sprite size |
| Lows (review) | mostly FIXED | follow-up rank (mutation red), queue cap, FIFO (`O_NONBLOCK` removed from `fingerprint.ts`: red; handler derived-only: red), 200-line test files fixed (largest test 191, largest src `cache-manager.ts` 193). Still open: jobId/assetId in logs, sequential probe (dev lists both) |

### Critical
none

### High
none

### Medium

#### R1. Three one-line wirings that carry the fixes have no test that can fail (T2)
No test imports `jobs-ipc.ts`, `media-ipc.ts` or `send-to-renderer.ts` (`rg -l "jobs-ipc|media-ipc|send-to-renderer|beto-session" tests` returns nothing); they need Electron.
- `src/main/jobs/jobs-ipc.ts:20` `installCancelOnQuit(app, runner, log);` Delete the line: unit, integration and the quit-veto e2e all stay green (the e2e only tests the veto path). So nothing proves that a real quit still cancels the jobs after H1. `registerMainTestHook('jobPids', ...)` (line 18) exists but no e2e uses it.
- `src/main/media/media-ipc.ts:16-17` `limitBytes: () => getSettingsSnapshot().cacheLimitBytes` and `wireCacheLimit(...)`. Replace with a constant or delete: nothing fails, yet D11 ("applied live, evicted at startup") lives exactly there. The wiring unit test uses mocks.
- `src/main/window/send-to-renderer.ts:5-8` main-window-only (ruling 2). Change to broadcast: nothing fails.
Fix: one e2e `quit-cancels-jobs.spec.ts`: clean project (or after "Bỏ"), start the 4K job, read `jobPids` hook, `app.quit()`, wait for the app to exit, assert every pid is dead (`process.kill(pid, 0)` throws). One e2e for D11: `settings:set { cacheLimitBytes: 1 }`, assert `cacheUsage.bytes` drops (hook exists). Optional: a unit test of `sendToRenderer` with a fake window module. Plan item 6.

### Low

- `tests/unit/main/media/derived-service.test.ts:78` says "pending entries are pruned on settle" but removing `derived-plan.ts:64` (`pending.delete(...)`) leaves everything green. `alive()` guards behaviour, so the delete is pure memory hygiene and has no observable (dev says so). Either drop the claim from the comment (S2) or export a `pendingSize()` for a test.
- Ruling 3 (free space needs half the cap) is unpinned (T5): `derived-plan.ts:105` `Math.ceil(cap / 2)` to `Math.ceil(cap / 20)` is green; the tests use 1 MB / 1 KB free, which refuse under any fraction. Add one case with free = 0.4 x cap (refused) and 0.6 x cap (accepted). The check is also point-in-time: 500 queued proxies each pass it against the same free space. The comment at `free-space.ts:4` says it is a cheap guard; fine.
- `derived-service.ts:41` (refuse a cache file as a source in `ensureDerived`) has no test: delete the line, unit and integration green. The import-side twin is tested (`test_mediaImport_a_file_inside_the_cache_folder_is_refused_as_a_source`).
- `derived-service.ts:26-34` one `JobQueueFullError` or `DiskFullError` at asset k returns `fail(...)` for the whole call: refs of assets 1..k-1 (jobs already running) are dropped and assets k+1.. (cached, or audio, which would fit) are skipped. Job events still carry `assetId`, so the bin shows the progress, but the call result lies. Collect per-asset and return the refs plus a flag, or `continue` on disk-full for that asset.
- `cache-manager.ts:119` `sweepStale` checks `hasRunningJobs()` once at its start, then `sweepStaleFiles` runs asynchronously over every key. A job queued during that window (project opens a few seconds after launch; a large cache makes the sweep slower) can lose its `.part`, and `rename` then fails with `INTERNAL`. Window is small. Skip keys that are `busy` (`cache.acquire`) inside the sweep.
- `job-runner.ts:150-154` `cancelAll` snapshots `all` once. A job already past `close` and inside `onSuccess` (`derived-plan.ts:114-115`) enqueues its thumbnail and waveform after the snapshot, so a new ffmpeg can start during `will-quit`. Tiny race; the child is not killed by the exit. Set a `closing` flag in the runner (`enqueue` refuses after `cancelAll`).
- Log lines still pass whole errors, which carry cache paths under the home folder (`logger.ts:12` serialises `message` and `stack`): `job-finalize.ts:20` `{ kind, err }`, `job-runner.ts:59` `{ err }`, `cache-manager.ts:53` `{ err }`. Ruling 6 converted eviction, fingerprint and queue logs only. Cache paths are app-owned, not user media, so Low; apply the errno-only rule to these three for consistency.
- `getDerivedFiles` (`derived-service.ts:62`): after a restart, before the renderer calls `ensureDerived`, `latestProfile` can still return the other fps's proxy; `derived-store` then holds it until `job:done`. Documented ruling; P07 must call `ensureDerived` first or compare `profile`.
- `thumbnailGrid` caps at 3600 cells, but sources up to 24 h are accepted. For a clip over 1 h the sprite covers only the first hour. P09 must clamp the cell index to `count - 1`.
- `jobs-ipc.ts:1` comment "Job events (...) go to every window" is stale (S2): since ruling 2 they go to the main window only.
- Review Lows left open by the dev (listed in "Not done"): `jobId`/`assetId` not in log lines (item 8), sequential probe in `ensureDerivedAssets`. Accepted as debt.
- `cache-manager.ts` is 193 lines; the next addition crosses the 200 cap (V2). Move `usage`/`clear` or the scan into a sibling first.

### Audit cross-check (security-auditor S-01..S-06)
- S-01: `beto-session.ts`, `create-main-window.ts:25`, `app-protocol.ts:22`, `media-protocol.ts:54` all use `betoSession()`; no `defaultSession` registration left (`rg defaultSession src/main` only in `denyAllPermissions`, which now covers both sessions). Permission handlers on both. One window only (`rg "new BrowserWindow" src/main` = 1). Matches the replacement text.
- S-02: `-v error` before `-progress`, `METADATA_LINE` filter; both mutations red.
- S-03: wall clock <= 6 h, `-fs` on proxy and PCM, at-cap output discarded (`job-finalize.ts:12`, mutation `>=` to `>` red), free-space check, 24 h source refusal. Every spawn path goes through `runProcess`; the ffprobe timeout (30 s) is below the clamp.
- S-04: handler serves derived paths only (`media-protocol-handler.ts:73`), mutation red.
- S-05: fingerprint and `verifiedTarget` use the same open flags, `fstat().isFile()`; mutation red.
- S-06: `pending` pruned, queue cap 500, fd cap 64 (503 plus `Retry-After`).
- Auditor note on waveform dedupe per key: done (`derived-plan.ts:53`), mutation red.

### Rulings (the 9) - my view
1. Files outside OWNED: accept; 5 small edits, each tied to D7/D10.
2. `sendToRenderer` main window only: accept. It matches `ipc-router.ts:23` (only the main window may invoke) and the audit text. Untested (R1); stale comment (Low).
3. Half cap: accept the value; add the boundary test (Low).
4. `-fs` hit = failure: accept. Mutation `>=` to `>` is red; the dev's measurement (exit 0, size >= cap) explains why a silent truncated proxy would otherwise pass.
5. `JobQueueFullError` to `JOB_RUNNING`, `DiskFullError` to `DISK_FULL`; import logs only: accept; the partial-result issue is in Low. The dev's Q4 (surface at import) is a UI follow-up, I agree with its Khuyến nghị.
6. Errno-only logging: accept, extend to three more lines (Low).
7. Queue ranks export 0 / follow-ups 1 / proxy 2: accept; mutation red.
8. `crossorigin`: accept; `rg` confirms the bin loads no `beto-media://` URL today.
9. `renderer-origin.spec.ts` one-line edit: accept. The second window now uses `persist:beto`, so the test still reaches the sender check it is named for, and the default-session case is covered by `media-protocol-session.spec.ts`. The file belongs to T-021 (status TESTING); the PM should tell its owner so the one-line change is not reverted or conflicted.

### Tests the dev admitted were "code first" - mutation result
All were checked by single-line mutation (a test written after the code can still be good): timeout cap red, metadata filter red, `-fs` threshold red, sweep-while-running red, startup evict red, PCM-before-measure red, `cancelAll` red, `this`-free `cancelAll` red. Survivors: `pending.delete` (admitted), half-cap fraction, `derived-service.ts:41`. T1: runner fixtures cover signal, hang, ignore-TERM, exit and cap; protocol tests use real `Request`. T4: `it.each` case lists are fixed. T6: no truncation seen on vitest 5.1.0.

### Checklist walk (changed areas only)
1 Correctness: timer clamp, will-quit order, at-cap compare, getDerived fallback checked; no defect. 2 Races: sweep window and `cancelAll` snapshot (Low). 3 Error handling: wiring listener catches sync and async; no empty catch except documented ones. 4 Data: caps, queue 500, fd 64, `-fs`, pruned maps. 5 Types: boundaries unchanged, no `any`. 6 Tests: R1 plus Lows. 7 Integration: no contract change; `thumbnailGrid` shared. 8 Observability: jobId/assetId still missing (Low). 9 Quality: files under 200. 10 Plan: 9/10. 11 Security: audit cross-check above, scanner clean. 12 Performance: sprite memory unchanged (dev Q2, medium confidence, not measured).

### Declined to judge
- Real-Chromium behaviour of an 8000x6480 PNG sprite (dev Q2): not measured; P09 owns it.
- e2e specs `quit-with-jobs`, `media-protocol-session`, `renderer-origin`: read, not run (told not to). Tester runs them.
- Packaged build session binding and `persist:beto` partition on disk: P13, per the PM ruling.
- mp3 and Intel `-b:v 4M`: as in review 1.

### Recommended actions
1. Add the two e2e tests of R1 (real quit kills the pids; lowered limit evicts). Blocks nothing, but they are the only proof of H1's positive path and D11.
2. Pin the half-cap boundary, the `ensureDerived` cache-file refusal and fix or drop the `pending` comment.
3. Make `ensureDerivedAssets` return partial refs; skip busy keys in the sweep; refuse `enqueue` after `cancelAll`.
4. Errno-only logs for the three remaining `{ err }` lines; fix the `jobs-ipc.ts:1` comment.
5. Tell the T-021 owner about the `renderer-origin.spec.ts` edit.

### Questions for the user
none. The dev's open questions: my Khuyến nghị agrees with the dev on Q1 (P13 keeps `persist:beto`, already ruled by the PM), Q2 (accept 160x90 x 50 columns for MVP, confidence medium), Q3 (24 h / 6 h caps), Q4 (surface refusals in a follow-up, T-026-style ticket).


---

## Re-review 2 (fix round 2)

### Verdict
- Critical issues: 0
- Risk: low (0 High, 0 Medium; Lows only)
- Secret scan: clean (pack scanner, 87 files, 0 findings)
- Typecheck: pass (`npm run typecheck`, exit 0, run by me)
- Lint: pass (`npm run lint`, exit 0, run by me)
- Build: not run (told not to; tester is rebuilding `out/`)
- Tests: unit 598/598 (68 files) · integration 52/52 (6 files), both run by me · e2e not run (told not to; tester runs the full suite)
- Handoffs: none
- Plan tasks: 9/10, missing: perf spec (T-025, D12)

### Scope
- Files reviewed: everything in the brief, plus the round-2 additions: `jobs/{error-code,job-errors}.ts`, `job-runner.ts`, `cache-sweep.ts`, `derived-plan.ts`, `derived-service.ts`, `settings-store.ts`, `media-protocol-handler.ts`, `jobs-ipc.ts`; tests `job-runner-limits`, `job-runner-logging`, `derived-service-limits`, `cache-sweep`, `cache-limit-clamp`, `send-to-renderer`, `protocol-access`, `import-limits`; e2e `quit-kills-children`, `cache-limit-setting`, `permissions-denied`.
- Base..Head: no git repo; files as on disk 2026-11-14.
- Mutation controls: scratch copy under the scratchpad (`rr2/`, deleted afterwards); the repo and `out/` were not touched. 45 single-line mutations. Baseline in the copy was green (unit 411/411 in `tests/unit/main`, integration media 52/52).
- File sizes: no file in scope reaches 200 lines. Largest: `cache-manager.ts` 194, `job-runner.test.ts` 191, `job-runner.ts` 184.

### Closure of Re-review 1 and Re-audit 1

| Item | Closed? | Evidence (mutation = one line changed in the copy) |
|---|---|---|
| Review R1 wiring: real quit kills children (`jobs-ipc.ts:21`) | Yes, e2e (not run by me) | Test design checked in the ruling on the shim below. Dev's mutant (delete `installCancelOnQuit`) fails it; the vetoed-quit spec still pins `will-quit` vs `before-quit` |
| Review R1 wiring: live cache limit (`media-ipc.ts`) | Yes, e2e (not run by me) | `cache-limit-setting.spec.ts` lowers the limit to 1 byte via `settings:set` and waits for usage 0. Only `wireCacheLimit` reacts to a settings change, so removing it or making `limitBytes` constant fails it (dev's two mutants) |
| Review R1 wiring: `sendToRenderer` main-only | Yes | `send-to-renderer.test.ts` mocks two windows; asserts main once, other never. Structure is sound; dev's broadcast mutant gave 2 failures |
| `pending` comment and prune | Yes | Remove `pending.delete`: red (`test_derivedService_pending_job_refs_are_removed_when_their_job_settles`) |
| Half-cap boundary | Yes | `cap/2` to `cap`: red (60 percent case); to `cap/20`: red (40 percent case) |
| `ensureDerived` cache-file refusal | Yes | Remove `derived-service.ts` guard: integration red (`..._cache_file_as_source_is_skipped...`) |
| Partial refs on refusal | Yes | throw on first refusal: 4 red; fail when any refusal: 2 red; never fail: 2 red |
| Sweep vs a starting job | Yes | key-level skip off: red; file-level skip off: red; manager predicate off: red |
| `cancelAll` vs follow-ups | Yes | remove `closing` check: red; remove `closing = true`: red |
| `{ err }` logs | Partly | See L1: 2 of 11 call sites pinned |
| `jobs-ipc.ts:1` comment | Yes | now says main window only |
| Audit R1-01 stream slot race | Yes | remove reservation: 2 red (burst test and abort test); remove `finally` release: 2 red (HEAD, 416); remove release on stream close: 2 red; remove release when `open` fails: 2 red. I read every exit of the handler: 404 (open failed, not a file, catch), 416, HEAD, empty range, stream. Release is idempotent (`slotHeld`), so close plus `finally` cannot double-decrement |
| Audit R1-02 permissions / events | Yes | events: above. Permissions e2e not run; see L6 |
| Audit R1-03 free space at start | Yes | start check off: 3 red; flip the branch: 3 red; drop `needsFreeBytes` from the proxy: red; from the waveform: red |
| Audit R1-03 limit ceiling | Yes | remove `Math.min`: 2 red; ceiling 1 TiB to 1 PiB: red. `fromDisk` serves read, write and the startup snapshot (`settings-store.ts:45,49,73`), so there is one clamp for every path |
| Audit R1-04 waveform cap / `pending` / cache-file | Yes | remove the waveform `outputCap`: red; the other two above |

### Critical
none

### High
none

### Medium
none

### Low

- **L1. Only 2 of the 11 `errorCode` call sites are pinned (T2).** Reverting a site to `{ err }` stays green at `job-runner.ts:56,64,79,114`, `cache-manager.ts:54`, `derived-plan.ts:81,107` and `derived-service.ts:65`. Red only for `job-finalize.ts:21` and `cancel-on-quit.ts:16` (and the `errorCode` unit test: message instead of name is red). `app-protocol.ts:31` and `create-main-window.ts:48` need Electron, so no unit test (dev says so). The dev's table is accurate about this ("mutants for finalize and cancel-on-quit logs killed"). Fix with one source-scan test in the style of the single-spawn-site test: no `{ ... err ... }` log meta under `src/main` except an allow-list. Same class, outside OWNED and left alone: `ipc/ipc-dispatch.ts:17` `{ channel, err }` (it logs whatever a handler throws, including `ensureDerived`) and `index.ts:28-29`. Also `errorCode` lives in `jobs/` but `cache-manager.ts:12` imports it; a `logging/` home is cleaner.
- **L2. A follow-up refusal fails the finished proxy.** `derived-plan.ts:126` `followUps()` runs inside the proxy's `onSuccess`. `enqueue` throws `JobQueueFullError` when 500 jobs wait (or `JobRunnerClosedError` once quitting); `queue()` rethrows; `finalizeSuccess` turns it into `job:failed INTERNAL` although the proxy is renamed and recorded. Read, not run; needs more than 500 queued jobs, so rare. Fix: wrap the call as the no-proxy branch does (`derived-plan.ts:103-108`), or let follow-ups bypass `maxQueued` (each one is bounded by the proxy that spawned it). The "keep refs when some follow-ups are refused" branch (`:106`, `refs.length === 0`) has no test either: always-throw mutant is green.
- **L3. Two start-check branches unpinned (T5).** `job-runner.ts:92` `.catch(() => true)` (fail-open when the room check rejects): flipping to `false` is green. In practice dead, `freeBytesAt` never rejects. `:93` `j.cancelled` after the check: removing it is green, but `spawnJob` re-checks `cancelled` (`:117`), so the effect is equivalent. State the fail-open choice in one test.
- **L4. The claim "the renderer then knows to retry" is not true today (S2).** `import-flow.ts:69-70` reads only `if (r.ok)`; on `!r.ok` it does nothing, no retry and no notice. So a refusal never reaches the user, whether the call fails or returns partial `ok`. The new ruling changes no visible behaviour; it only keeps the refs of queued jobs. Correct the comment in `derived-service.ts` (header of `ensureDerivedAssets`) and keep dev Q2 (contract v3 `refused` list) with T-026.
- **L5. Sweep: one await between the busy check and the delete.** `cache-sweep.ts:16-18`: `isBusy(key)` then `await sizeOf(...)` then `rm`. A job that acquires the key in that gap can still lose a `.part` with the same name (stale `.part` and fresh `.part` share a name). Window is microseconds. Check `isBusy` again right before `rm`.
- **L6. Permissions e2e covers the check handler only.** `permissions-denied.spec.ts` uses `navigator.permissions.query`. Deleting `ses.setPermissionRequestHandler(...)` for the beto session (`web-contents-hardening.ts:30`) is not caught by it. Not run by me. Add `Notification.requestPermission()` or `getUserMedia` expecting denial.
- Carried, unchanged and accepted: `cache-manager.ts` 194 lines (split before the next edit, V2); `jobId`/`assetId` still missing from log lines; `getDerived` after a restart can return the other fps's proxy until `ensureDerived` runs; P09 must clamp the sprite cell index (T-025/P09, as instructed).

### Rulings to check

1. **`ensureDerived` returns `ok` with partial refs; fails only when nothing was queued and something was refused.** Accept. The contract has no per-asset field (frozen until v3), the first refusal is logged with its code only, and the cases I mutated (throw on first, fail if any, never fail) are all pinned. One catch: a non-refusal error for asset k still aborts the whole call and drops earlier refs (`derived-service.ts:35` `throw err`); this is the same as before and rare. See L4 for the comment.
2. **The perl shim in `quit-kills-children.spec.ts` is not a test hole.** I read it against the ways it could pass for the wrong reason:
   - The shim does `setsid` (so Playwright's group kill does not reach it), ignores `SIGPIPE` (so a dead parent does not end it) and exits only on `SIGTERM`, which only `cancelAll()` sends. The wall-clock (240 s for a 60 s clip) and the watchdog (it prints progress every 0.2 s) cannot fire inside the test.
   - Precondition: the poll waits for exactly one shim pid and asserts it is alive after `loadCleanProject`, so an empty list cannot pass (T4). The `ps` command match identifies the shim, not the real ffprobe.
   - Assert: waits for the app's `close` event, then polls the pids dead (10 s). Dead because of anything but `cancelAll` is not possible here; the 2 s SIGKILL escalation also comes from `cancelAll`.
   - The vetoed-quit spec still separates `will-quit` from `before-quit`, since a clean quit passes with either event.
   - Caveats, minor: it needs `/usr/bin/perl` and `ps -o command=` (macOS and Linux have both); it tests lifecycle only, not real ffmpeg arguments; `afterEach` SIGKILLs the shim if the test fails. Dev's mutant (delete `installCancelOnQuit`) fails it. Not run by me.
3. **`MAX_CACHE_LIMIT_BYTES` = 1 TiB.** Accept. Defined once (`settings-store.ts:6`), applied in `fromDisk`, so write, read from disk and snapshot all clamp (mutations above). A write above the ceiling is not rejected: it is clamped and the response carries the clamped value, so the UI is not misled. The IPC schema still accepts up to 2^53 until v3. Dev Q1 (is 1 TiB right): agree with the Khuyến nghị, keep it; confidence medium.
4. **No file reaches 200 lines.** Confirmed (largest 194).

### Declined to judge
- The three new e2e specs (`quit-kills-children`, `cache-limit-setting`, `permissions-denied`) and the dev's "73 passed": read, not run (tester's full run).
- Whether Chromium delivers more than 64 concurrent `beto-media` requests (audit R1-01 reach): handler logic is pinned; reach not measured.
- Whether 1 TiB is the product's right ceiling: owner call.

### Recommended actions
1. Optional, one small round: L2 (follow-up refusal must not fail the proxy), L1 (source-scan test for `{ err }` meta), L6 (request-handler assertion), L4 (fix the comment).
2. Fold L3 and L5 into the same round if touched.
3. Tester's full e2e run is the gate for the three new specs. The P04 review chain has no open Critical, High or Medium.

### Questions for the user
none. My answers to the dev's questions: Q1 keep 1 TiB (medium confidence); Q2 yes, a `refused` list in contract v3 with T-026 (high); Q3 yes, one line in the e2e support notes that real ffmpeg cannot prove "cancelled on quit" (high).
