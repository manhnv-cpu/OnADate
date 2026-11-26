## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree, not git; P04 files listed in the T-023 brief (`src/main/{ffmpeg,jobs,cache,media}/**`, `src/main/security/path-guard.ts`, `src/shared/media-url.ts`, `src/renderer/features/media-bin/**`, `tests/{integration,e2e}/media/**`) · surface: authz (renderer → main, beto-media), upload (untrusted media → ffmpeg), PII (user media and metadata) · env: Electron 45.3.0, own FFmpeg 9.0.2 LGPL, macOS arm64, local `out/` test-hooks build
- Verdict: MERGE_WITH_FOLLOWUP. No floor applies. Nothing is exploitable from outside today. Fix S-01 and S-02 in the P04 fix round: both are small, and P07 builds on the protocol.
- Findings: 0 Critical, 0 High, 3 Medium, 3 Low · scanner: 0 findings, 40 files (`$SCRATCH/audit/p04/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (not a git range, no lockfile change in the brief) · `npm run test:integration`: exit 0, 38/38 · `npx playwright test tests/e2e/media --project=e2e`: exit 0, 4/4
- Top finding: S-01. The deviation's rationale is false. Electron 45 does not apply CORS to `protocol.handle` responses. A document of another origin in the same session reads a granted clip in full; on the real build that was 712,091 bytes, with ACAO `app://beto` present. Accept serving requests that carry no Origin, but only with the session-binding control below.
- Not assessed: mp3 demuxer (no fixture). mov `dref` external references (off by default; not probed). Packaged app, fuses and the DevTools menu (P13). `src/main/security/file-identity.ts` (not read). Perf. The media-bin UI beyond a sink grep (0 hits for `innerHTML`/`dangerouslySetInnerHTML`/`eval`).

`$SCRATCH` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad`. All probes are in `$SCRATCH/audit/p04/`:
- `origin/main.cjs`, `main2.cjs`, `main3.cjs`: scratch Electron 45.3.0 apps with the same scheme privileges as `index.ts:19`.
- `real-app-p04.mjs`: the real `out/` build.
- `fifo-dos.mjs`: the FIFO hang (S-05).
- `meta/`: the metadata leak (S-02).
- `longdur/`: the sparse file (S-03).

## Ruling 1: the Origin deviation
Measured, not inferred:

| Request from | Origin seen by the handler | Body readable by a foreign document? |
|---|---|---|
| `fetch()` | none | yes (`type=basic`, status 200, full length) |
| `<video crossorigin>` | none | yes (metadata and playback) |
| `<img crossorigin>` | yes (`app://beto`, `evil://x`) | yes. Canvas `getImageData` returned the pixels in an `evil://x` page and in a `data:` page (`null` origin) |
| dedicated Worker `fetch` | none | yes. **`webRequest` does not see worker requests at all** |
| real build: hidden `BrowserWindow` in `defaultSession` loading `data:` | none | yes: `200 type=basic acao=app://beto len=712091` for the granted clip |

- What follows:
  - ACAO `app://beto` is decorative. No CORS check stops another origin.
  - The original rule ("403 when Origin is missing") was never a real control either. It would only have caught some request kinds.
  - The one real control is: **no foreign document runs in a session where `beto-media:` resolves.**
- Why nothing is exposed today:
  - There is one `BrowserWindow` (`create-main-window.ts:15`).
  - `window.open` is denied, navigation is blocked (`web-contents-hardening.ts:10-21`) and `<webview>` is blocked (`:22`).
  - CSP has `frame-src 'none'` (`src/renderer/index.html:8`).
  - A foreign frame created by our own renderer gives that renderer nothing it does not already have.
- What else could load it:
  - DevTools (the local user, out of scope).
  - Any future window in `defaultSession`: help, updater notes, OAuth, a `WebContentsView`.
  - Workers are covered by session binding but not by a `webRequest` filter.
  - Service workers: not possible. The `app` scheme lacks `allowServiceWorkers`.
- Options compared (all measured in `origin/`):
  - **Dedicated session (recommended).** `session.fromPartition('persist:beto')` + `ses.protocol.handle('app'|'beto-media')`, and the main window gets `webPreferences.session`. Windows in `defaultSession` (`evil://`, `data:`) and their workers got `Failed to fetch`.
  - **`webRequest.onBeforeRequest` filter** on `frame.origin`/`webContentsId`. It cancelled frame requests but **missed worker requests**. Use it only as a second layer.
  - **Per-session URL token.** It works, but `toMediaUrl` (P01 contract) changes and the renderer needs the token over IPC. Keep it as the fallback if the partition breaks something.
  - **`Sec-Fetch-*`/`Referer`.** Not sent to the handler (measured: only `accept`, `user-agent`, `range`, sometimes `origin`). Not usable.

**Replacement text for S-04 rule 5 (phase-04 Security Considerations and `media-protocol.ts:17-21`):**
> CORS/nguồn gọi: mọi response mang `Access-Control-Allow-Origin: app://beto` chính xác + `Vary: Origin`, không bao giờ `*`/`null`. Request có header `Origin` khác `app://beto` (kể cả `null`) ⇒ 403. Request KHÔNG có `Origin` được phục vụ: Electron 45 `protocol.handle` không chuyển `Origin` cho `fetch` và `<video crossorigin>` (đo P04). ACAO KHÔNG phải rào chắn: Electron 45 không áp CORS cho response của `protocol.handle` (đo T-023: tài liệu origin `evil://x` và `null` đọc toàn bộ body, kể cả từ Worker). Rào chắn thật: handler `app` và `beto-media` đăng ký trên session riêng `session.fromPartition('persist:beto')` mà chỉ cửa sổ chính dùng (`webPreferences.session`), KHÔNG đăng ký trên `defaultSession`. Permission handler (`denyAllPermissions`) cài cho cả session đó. `sendToRenderer` chỉ gửi tới cửa sổ chính. Giữ nguyên chặn navigation/`window.open`/webview/frame (AC-039). Test: `test_mediaProtocol_window_in_default_session_cannot_fetch_beto_media`.

## Findings
### S-01 [Medium] beto-media is readable by any document in the default session; the deviation relies on a CORS check Electron does not perform (owner: P04 fix round)
- Boundary: any webContents in `defaultSession` → `beto-media:` handler → read-granted files and the derived cache.
- Scenario:
  1. A later phase opens a second window in the default session, for example P13 release notes from a URL, or a help page.
  2. That page, or a page it navigates to, runs `fetch('beto-media://local/<granted path>')`. It can also use a Worker or `<img crossorigin>` + canvas.
  3. It gets the full bytes. No IPC is involved, so the IPC sender check (`ipc-sender.ts:12`) does not apply.
- Evidence:
  - `media-protocol.ts:45`: `protocol.handle(MEDIA_SCHEME, handler)` registers on the default session.
  - `media-protocol-handler.ts:54-58`: the comment says the rest "is enforced by Chromium, which only lets app://beto read these responses because ACAO is never anything else". Measured false, see Ruling 1.
  - Also on the default session: `create-main-window.ts:23-34` (no `session`), `web-contents-hardening.ts:28-29` (permissions on `defaultSession` only), and `send-to-renderer.ts:6` (job events go to every window).
- Impact: confidentiality of every read-granted original and every cached proxy. This depends on a precondition that does not exist today.
- Remediation:
  - The session binding above: `index.ts:42-43` and `media-protocol.ts:45` move to `ses.protocol.handle`, and `create-main-window.ts` sets `webPreferences.session = ses`.
  - Use a `persist:` partition if the renderer ever uses storage. Today `rg localStorage|indexedDB src/renderer` gives 0 hits.
  - Fix the header comment and the test comment at `protocol.test.ts:181-182`.
- Verify with: `test_mediaProtocol_window_in_default_session_cannot_fetch_beto_media` in `tests/e2e/security/`.
  - Arrange: import a fixture. Through `app.evaluate`, create a hidden `BrowserWindow` without `session` that loads `data:text/html,x`.
  - Act: `executeJavaScript(fetch(<beto-media url of the fixture>))`.
  - Assert: it rejects. The main window still plays the proxy.
- Confidence: high (real build + scratch apps).

### S-02 [Medium] Media metadata (title, comment, GPS location) reaches main.log verbatim through the "redacted" stderr tail (owner: P04)
- Boundary: untrusted media → ffmpeg stderr → `logs/main.log`. That file gets attached to bug reports.
- Scenario: a job fails, for example on an encoder or map error, on a phone clip. The last 20 lines include ffmpeg's `Input #0 … Metadata:` block, and the redaction keeps it.
- Evidence:
  - `run-process.ts:40`: ffmpeg jobs run at the default `info` log level. ffprobe uses `-v error` (`probe.ts:24`), the jobs do not.
  - `ffmpeg-spawn-policy.ts:53-54`: redaction removes quoted spans and paths that start after whitespace, `=`, `(`, `[` or `,` only.
  - `job-errors.ts:30,33` log the tail.
  - Measured with prod proxy args and the real `redactFfmpegStderrTail` (`meta/redact.mts`). The output still contains `title : Nguyen Van A private`, `comment : CCCD 001234567890` and `location : +10.7769+106.7009/`.
- Impact: a team rule is broken (VN PII, CCCD, masked in logs), and so is the logger's own rule (`logger.ts:1` "Never log user text"). GPS location of the user's recordings leaks.
- Remediation:
  1. Add `-v error` to every ffmpeg job in `runProcess`, next to `-progress pipe:1 -nostats`. Measured: the metadata block disappears, `-progress` still emits `out_time_us`, and error lines stay, so `classifyFfmpegStderr` keeps working.
  2. Defence in depth in `redactFfmpegStderrTail`: drop lines matching `^\s+[\w.-]+\s*:\s` (ffmpeg's `key : value` dump).
- Verify with: `test_ffmpegStderr_metadata_lines_title_comment_location_are_dropped` and `test_runProcess_ffmpeg_args_include_loglevel_error` in `tests/unit/main/jobs/ffmpeg-spawn-policy.test.ts`. Arrange: the stderr sample above. Act: redact. Assert: no `Nguyen`, `CCCD` or `+10.7769`.
- Confidence: high.

### S-03 [Medium] A tiny crafted file drives hours of encoding and tens of GB into the cache; the wall-clock limit scales with the duration the file itself declares (owner: P04)
- Boundary: untrusted media → probe duration → `defaultJobTimeoutMs` → proxy/waveform jobs. These start automatically on import and on project open.
- Scenario:
  1. A shared 89 KB `.mp4` holds 2 frames 7200 s apart. `ffprobe` duration = 7201 s.
  2. The proxy (`fps=30` + `-fps_mode cfr`) duplicates frames. Measured: 14x realtime, 10.5 MB after 15 s, so about 8.5 min and about 360 MB for this file.
  3. Declare about 140 h instead: about 10 h of VideoToolbox time and about 25 GB written to `~/Library/Caches` (system volume). Extrapolated, not run.
  4. The 60 s watchdog never fires because progress flows. The limit is 4 × 140 h. LRU only measures after success (`derived-service.ts:70-73`).
  5. An audio track does the same to `waveform.pcm.tmp` (16 kB/s of declared duration).
- Evidence:
  - `ffmpeg-spawn-policy.ts:30-33`: no upper bound.
  - `run-process.ts:58`: `setTimeout(…, o.timeoutMs)`. Above 2^31-1 ms (declared duration > about 149 h), Node clamps to 1 ms, so every such job dies at once with `JOB_STALLED`: fail-safe but wrong.
  - `derived-jobs.ts:54,66`: no `-fs` output cap.
- Impact: availability (CPU, GPU encoder, disk full for other apps) from importing one file. The user can cancel, but jobs restart on the next project open.
- Remediation:
  1. `defaultJobTimeoutMs` = `min(max(120 s, 4 × dur), JOB_TIMEOUT_CAP_MS)` with the cap ≤ 2^31-1. Pick the product value (see questions).
  2. Add `-fs <bytes>` to the proxy and waveform outputs, sized from the duration (for example `dur_s × 1.5 MB + 50 MB`, capped).
  3. Check free space before queueing; at least `-fs`.
  4. Optional: flag `durationUs / sizeBytes` outliers as `MEDIA_UNSUPPORTED`.
- Verify with: `test_defaultJobTimeout_never_exceeds_cap_or_settimeout_max` and `test_proxyArgs_include_fs_cap_scaled_to_duration` (unit). Integration: `test_proxy_sparse_two_frame_file_is_capped_by_fs`. Arrange: a 2-frame/7200 s file. Act: a proxy job. Assert: the job ends, and the output size is ≤ the cap.
- Confidence: high on the mechanism (measured). Medium on the 140 h numbers (extrapolated).

### S-04 [Low] beto-media serves originals and every allow-listed extension under read-granted folders, wider than the phase NFR (owner: P04, decision)
- Evidence:
  - `media-protocol-handler.ts:67-69` accepts anything `resolveAllowed(p,'read')` returns.
  - `path-guard.ts:111-114` includes write grants, `readDirs` (`dialog:pickFolder`, `dialog-ipc.ts:79`) and app dirs.
  - Phase-04 Requirements say "protocol chỉ phục vụ file dưới `appPaths().cache`". The renderer only builds URLs for derived files (`derived-store.ts:35-38`).
  - My P01 S-04 rule 2 allowed grant sets; this narrows it.
- Scenario: the user picks `~` for relink. A compromised renderer then reads every `*.png|jpg|bin|mp4|mov|m4a|wav` under home through beto-media (photos, screenshots).
- Remediation: serve only when `deps.isDerivedPath(canonical)`; a 404 otherwise. Move the range/abort tests to cache files.
- Verify with: `test_mediaProtocol_read_granted_original_outside_derived_dirs_returns_404`.
- Confidence: high on behaviour. Whether P07 needs originals is a question below.

### S-05 [Low] A FIFO in a read-granted folder freezes main through `media:ensureDerived` (owner: P04)
- Evidence:
  - `derived-service.ts:115-118`: `computeFingerprint(path, …)` runs with no `isFile` check.
  - `fingerprint.ts:14`: `open(path, 'r')` blocks on a FIFO (no `O_NONBLOCK`).
  - Probe `fifo-dos.mjs`: 4 such opens fill the libuv threadpool, and a later `readFile('/etc/hosts')` is still pending after 3 s. The process could not even exit (killed).
- Scenario:
  1. A folder extracted from a tar (FIFOs survive extraction) contains `pipe.mp4`.
  2. The user picks the folder for relink.
  3. A compromised renderer sends `ensureDerived` 4 times for that path.
  4. All main fs work hangs: protocol, save, autosave, logs.
- Remediation: in `computeFingerprint`, open with `O_RDONLY|O_NOFOLLOW|O_NONBLOCK` (as in `media-protocol-handler.ts:31`) and `fstat().isFile()` before any read. Apply the same rule in `verifiedTarget`.
- Verify with: `test_ensureDerived_fifo_in_granted_folder_is_skipped_without_blocking`.
- Confidence: high on the mechanism. Reach needs a compromised renderer.

### S-06 [Low] Resource bounds (owner: P04 follow-up)
- `derived-service.ts:33`: `pending` is never deleted.
- `job-runner.ts:141-151`: no cap on queued jobs.
- `ensureDerived` accepts 5000 assets per call. Each asset reads 2 MiB, sequentially.
- Every concurrent beto-media range request holds one fd.
- All of these are bounded by grants and are self-DoS by a compromised renderer.
- Fix: delete `pending` entries in `onSettled`, cap the queue (e.g. 500 → `JOB_RUNNING`), keep the fd per request.

## Rulings on brief items 2-6
2. **Path handling** (real build, `real-app-p04.out`):
   - 404: not-granted sibling, `%252e%252e`, `x%2F..`, `%00`, fullwidth dots, NFC variant of an NFD grant, case variant, host `other`, `/etc/hosts`.
   - `%2e%2e` is collapsed by Chromium before the handler. The result is the granted file itself, so this is not a bypass.
   - Range: huge end clamped (206). Huge start, `-0`, multi-range, `-1-5` and spaces all give 416. `bytes=-1` gives 1 byte.
   - HEAD: 200, no body. POST: 405.
   - Symlink, FIFO and abort fd release are covered by `protocol.test.ts` (passes).
3. **argv**: no renderer value reaches a filter option, a format option, a whitelist or an output path.
   - `projectFps` is the enum `{30,60}` (`ipc-schemas.ts:19`).
   - The cache key is main's own sha256 (`cache-index.ts:6` `^[0-9a-f]{64}$`), and the profile is checked (`cache-manager.ts:17,74`).
   - Inputs are canonical paths (`ffmpeg-spawn-policy.ts:60-70`). Graphs pass `assertTypedFilterGraph` (`derived-jobs.ts:32-35`).
   - `validateFfmpegArgs` runs at enqueue and at spawn (`job-runner.ts:142`, `spawn-ffmpeg.ts:25`).
   - Env is minimal (`spawn-ffmpeg.ts:8`).
   - The renderer cannot pick the cache or output path.
4. **Timeouts and kill**:
   - Probe: 30 s (`probe.ts:25`). Jobs: wall clock + watchdog + SIGTERM→SIGKILL (`run-process.ts:52-64`). `before-quit` cancels all jobs (`jobs-ipc.ts:20`).
   - Gaps: S-03, S-05, S-06.
5. **Stderr**:
   - The renderer gets only code + fixed message + `details.reason` (`job-errors.ts:17-38`, `probe.ts:33-50`). Thrown errors become a fixed `INTERNAL` (`ipc-dispatch.ts:18`).
   - The log is not clean: S-02. Local logs also carry fs error paths (`{ err }`), which is acceptable for local logs.
6. **ensureDerived**: no bypass found.
   - It needs `resolveAllowed(read)`, and the fingerprint is recomputed in main and compared (`derived-service.ts:115-119`).
   - When anything is missing, it re-probes and uses main's kind/probe (`:123-125`). The cached branch uses the renderer's `kind`/`hasAudio` only to look up files and spawns nothing.
   - App dirs and write-granted files are accepted as inputs (a proxy of a proxy): harmless.
   - Residual risk: S-05.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| Other webContents → beto-media | foreign origin, opaque origin, workers, img/video/fetch | ACAO exact `media-protocol-handler.ts:50`; 403 when Origin is visible `:58`; AC-039 hardening `web-contents-hardening.ts:10-22` | S-01 |
| Renderer → beto-media path | traversal, encoding, NUL, Unicode, symlink, FIFO, range, method, fd | `media-url.ts:12-28`, `path-guard.ts:108-116`, `media-protocol-handler.ts:31,36-46,59,69-78,100-104` | S-04 |
| Renderer → media IPC | forged assets, paths, fps, keys | ajv `ipc-schemas.ts:19,35,64-66`; `media-import-service.ts:27-30`; `derived-service.ts:115-125` | S-05, S-06 |
| Media → ffprobe/ffmpeg | demuxer abuse (S-05 of T-014), arg injection, graph injection, hang, size | `ffmpeg-spawn-policy.ts:23-27,60-90`; `typed-filter-graph.ts:13-25`; `run-process.ts:52-64` | S-03 |
| ffmpeg → logs/renderer | stderr echo, PII | `job-errors.ts`, `ffmpeg-spawn-policy.ts:51-57` | S-02 |

## Checked, no finding
- A single spawn site, `spawn(binPath, argv, {shell:false})`, with a minimal env: `spawn-ffmpeg.ts:24-28` (+ `test_spawnPolicy_child_process_is_imported_only_by_spawn_ffmpeg`).
- Every `-i` carries both whitelists; `-/opt` and `*_script` are refused: `ffmpeg-spawn-policy.ts:73-90`.
- Proxies strip metadata (`-map_metadata -1`, `derived-jobs.ts:48`), so no GPS lands in cache files.
- `parseProbeJson` copies no tags. Strings are capped at 64 chars (`probe-parser.ts:15`). JSON is capped at 4 MiB (`probe.ts:13`).
- Import: a not-granted path and a missing path give the same `MEDIA_NOT_FOUND` (`media-import-service.ts:20-30`).
- `getDerived` returns cache paths only, and the key is pattern-checked (`ipc-schemas.ts:66`).
- `cache:clear` is refused while jobs run (`cache-manager.ts:169-171`). The scope is an enum.
- Scanner: 0 findings. Integration: 38/38. E2E media: 4/4.

## Notes for code-reviewer (correctness, not security)
- `derived-service.ts:80`: `waveform.pcm.tmp` and the waveform output are per key, but the dedup slot is per key **and profile**. A 30 fps and a 60 fps `ensureDerived` on the same file run two waveform jobs on the same temp and output files.

## Next steps
1. fullstack-developer (P04 fix round): S-01 (session binding, header and test comments), S-02 (`-v error` + metadata-line drop). Follow-up: S-03, S-05, S-04 (after the decision), S-06.
2. tester: the tests named above, including the e2e in `tests/e2e/security/`.
3. planner/PM: put the replacement S-04 rule 5 text into phase-04 Security Considerations. Add "no second window in `defaultSession` may coexist with beto-media unless session-bound" to P13.
4. code-reviewer: Risk can stay Medium until S-01 and S-02 are closed, then Low.

## Unresolved questions
1. Bind `app`/`beto-media` to a dedicated session in P04 now, or defer until a second window exists?
   - Khuyến nghị: now. It is about 10 lines and no contract change. P07 adds workers and WebGL on top of this protocol, and a `webRequest` filter cannot cover workers later.
   - Hệ quả nếu chọn sai: if deferred, the first help or updater window in P13 can read every granted clip, and nobody will notice because ACAO looks like protection.
   - Độ tin cậy: cao (measured on Electron 45.3.0).
2. Should beto-media serve originals at all (S-04), or only the derived dirs, as the phase-04 NFR says?
   - Khuyến nghị: derived dirs only. P05/P07 use proxies, thumbs and waveforms. If P07 later needs originals, add them as exact read-granted files only, never `readDirs`.
   - Hệ quả nếu chọn sai: too narrow costs one line to widen in P07; too wide exposes photos and other media under any relink folder to a compromised renderer.
   - Độ tin cậy: trung bình (P07 design not written).
3. What hard cap applies to derived jobs and source duration (S-03)?
   - Khuyến nghị: job wall clock ≤ 6 h; `-fs` sized from duration; refuse sources > 24 h with `MEDIA_UNSUPPORTED` (`reason: 'invalid-data'`). BR-005 limits the timeline to 60 min, not the source, so this is a product call.
   - Hệ quả nếu chọn sai: too low rejects real long recordings (livestream VODs); too high leaves the disk-fill path open.
   - Độ tin cậy: trung bình.

## Re-audit 1 (fix round 1)

### Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree, fix round 1 of T-023: `src/main/window/{beto-session,app-protocol,create-main-window,send-to-renderer}.ts`, `src/main/security/web-contents-hardening.ts`, `src/main/{media,ffmpeg,jobs,cache}/**`, `src/shared/thumbnail-sprite.ts`, plus the tests in `tests/unit/main/{jobs,media,cache}`, `tests/integration/media`, `tests/e2e/security/media-protocol-session.spec.ts` · surface: authz (renderer → main, beto-media), upload (untrusted media → ffmpeg), PII (logs) · env: Electron 45.3.0, FFmpeg 9.0.2, macOS arm64, Node v24.15.0
- Verdict: MERGE_WITH_FOLLOWUP. No floor applies. S-01..S-05 are closed, and a mutation proves each one. S-06 is partly closed: the 64-stream cap can be bypassed (R1-01).
- Findings: 0 Critical, 0 High, 0 Medium, 4 Low · scanner: 0 findings, 72 files (`$SCRATCH/audit/p04r1/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile change) · baseline: 18 test files, 154/154 passed (`$SCRATCH/audit/p04r1/baseline.txt`)
- Top finding: R1-01. A burst of requests in one tick gets past the open-stream cap. Measured: 50 requests against a cap of 4 all returned 200.
- Not assessed:
  - Packaged build and fuses (P13).
  - The Chromium-level reach of R1-01: whether a real renderer can deliver over 64 concurrent `beto-media` requests to the handler. The handler logic was measured, the renderer reach was not.
  - Whether the `persist:beto` partition writes Chromium disk-cache copies of protocol responses.

`$SCRATCH` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad`.
- All mutations ran on a scratch copy (`$SCRATCH/audit/p04r1/repo`, symlinked `node_modules` and `vendor`). The mutation driver is `$SCRATCH/audit/p04r1/tools/mutate.py`.
- After every mutation the file was copied back from the repo. The final `diff -r -q <repo>/src <copy>/src` printed nothing (identical).
- The repo was not edited. The repo's `out/` was not rebuilt. The e2e build happened only inside the scratch copy, 3 times (baseline, S1a, S1b).

### Closure of S-01..S-06 (each mutation run against the named tests)
| Finding | Mutation in scratch copy | Result |
|---|---|---|
| S-01 | baseline build | 2/2 passed |
| S-01 | S1a: `beto-session.ts:9` returns `session.defaultSession` | killed: 2 failed (`Received: "loaded"` and readable proxy) |
| S-01 | S1b: also `protocol.handle(MEDIA_SCHEME, handler)` on the default session in `media-protocol.ts:54` | killed: `test_mediaProtocol_window_in_default_session_cannot_fetch_beto_media` failed |
| S-02 | A: drop `-v error` (`run-process.ts:41`) | killed |
| S-02 | B: drop the `METADATA_LINE` filter (`ffmpeg-spawn-policy.ts:59`) | killed |
| S-03 | C: drop the 6 h cap (`ffmpeg-spawn-policy.ts:36`) | killed |
| S-03 | D: drop the `MAX_TIMER_MS` clamp (`run-process.ts:60`) | killed |
| S-03 | E: drop the 24 h refusal (`probe-parser.ts:51`) | killed |
| S-03 | F: drop proxy `-fs` (`derived-jobs.ts:64`) | killed |
| S-03 | F2: drop waveform `-fs` (`derived-jobs.ts:77`) | killed |
| S-03 | G: drop the at-cap discard (`job-finalize.ts:12`) | killed (unit and real-ffmpeg integration) |
| S-03 | H: drop the free-space check (`derived-plan.ts:105`) | killed |
| S-03 | G2: waveform `outputCap` not passed (`derived-plan.ts:94`) | **survived** (R1-04) |
| S-04 | I: drop `!deps.isDerivedPath` (`media-protocol-handler.ts:73`) | killed |
| S-05 | J: drop `O_NONBLOCK` (`fingerprint.ts:14`) | killed (the FIFO test hit its 1.5 s limit) |
| S-05 | J2: drop `O_NOFOLLOW` | killed |
| S-05 | K: drop the `isFile` check (`fingerprint.ts:22`) | killed |
| S-06 | L: drop the queue cap (`job-runner.ts:138`) | killed |
| S-06 | M: drop the stream cap (`media-protocol-handler.ts:74`) | killed, but see R1-01 |
| S-06 | N: drop the `pending` prune (`derived-plan.ts:64`) | **survived** (the dev flagged it) |
| Fix-round extra | O: drop the listener try/catch | killed |
| Fix-round extra | P: log `{ err }` in the listener (`cache-limit-wiring.ts:13`) | killed |
| Fix-round extra | Q: drop the cache-file refusal in ensureDerived (`derived-service.ts:41`) | **survived** (harmless, see R1-04) |

Holes the brief asked about:
- **Sessions.**
  - The only `new BrowserWindow` is `create-main-window.ts:16`, with `session: betoSession()` at `:25`.
  - `protocol.handle` appears only at `app-protocol.ts:22` and `media-protocol.ts:54`, both on `betoSession()`.
  - `rg` finds 0 `WebContentsView`, `BrowserView`, `utilityProcess`, `fromPartition` (outside `beto-session.ts`), or `protocol.handle` on the default session.
  - `<webview>`, `window.open` and navigation stay blocked (`web-contents-hardening.ts:10-22`).
  - Service workers cannot register (`app` lacks `allowServiceWorkers`).
- **beto-media path escape.** Probe `$SCRATCH/audit/p04r1/race/escape.mts`, using the real `path-guard.ts`, `derived-dirs.ts` and handler, with a relink folder granted. All 7 cases returned 404:
  - a symlinked file and a symlinked dir inside `proxies/`
  - raw `..`, `%2E%2E`, `..%2F` encoding
  - the sibling prefix `proxies-x/`
  - the granted original
- **`-fs` and timer arithmetic.**
  - `proxyOutputCap` and `waveformPcmCap` take non-finite and negative durations to the floor and are capped at 20 GiB (`derived-jobs.ts:22-26`).
  - `defaultJobTimeoutMs` caps at 6 h (`ffmpeg-spawn-policy.ts:34-37`). The wall clock is clamped to 2^31-1 (`run-process.ts:60`).
  - The thumbnail grid is capped at 3600 cells (`thumbnail-sprite.ts:17-21`).
  - A small `format.duration` with long streams only gets smaller caps, so it fails closed.
  - No overflow found.
- **Settings listener.**
  - `cache-limit-wiring.ts:13` logs the errno code only.
  - `settings-store.ts:80,103` logs `'settings listener threw'` with no meta.
- **`{ err }` still logged.**
  - Locations: `app-protocol.ts:31`, `job-runner.ts:51,59,74,99`, `job-finalize.ts:20`, `cancel-on-quit.ts:14`.
  - `logger.ts:14` serialises only `name`, `message` and `stack`, so `spawnargs` (which holds the source path) is never written.
  - What these messages can carry:
    - `app-protocol.ts:31`: the app-bundle path.
    - The job errors: cache paths, a sha256 key under `~/Library/Caches/BETO`, which reveals the macOS username.
    - No media file name or metadata.
  - Consistent with ruling 5 of the first audit (local fs paths acceptable). Not a finding.

### Findings
#### R1-01 [Low] The 64-stream cap of beto-media can be bypassed by a same-tick burst (residual of S-06)
- Boundary: renderer → `beto-media:` handler → file descriptors in main.
- Scenario:
  1. A compromised renderer issues N `fetch(beto-media://local/<proxy>)` calls in one task and never reads the bodies.
  2. Each handler call checks `openStreams >= maxOpen` before its first `await`. The counter is only incremented after `open` and `stat` resolve, so every call sees the same old value.
  3. N fds stay open until abort. A large enough N reaches `EMFILE`, after which main cannot open projects, autosave or logs.
- Evidence: the check is at `media-protocol-handler.ts:74`, after which comes `await open(...)` at `:76`. The counter is incremented only at `:107`, `openStreams += 1`.
  - Measured with `$SCRATCH/audit/p04r1/race/race.mts` (real handler, `maxOpenStreams: 4`): a burst of 50 returned `{"200":50}`. The 51st, sent afterwards, returned 503.
  - The existing test (`protocol-access.test.ts › test_mediaProtocol_open_stream_limit_answers_503...`) sends its requests one after another, so it does not catch this.
- Impact: availability of main, self-DoS by a compromised renderer. No data exposure.
- Remediation:
  1. Reserve the slot synchronously right after the check: `openStreams += 1` before `await open`.
  2. Release it on every exit that does not return a stream: 404, 416, HEAD, length 0 and `catch`, for example with a `release` flag in a `finally`.
  3. Keep the release on stream `close`.
- Verify with: `test_mediaProtocol_burst_in_one_tick_never_opens_more_than_the_stream_limit` in `tests/integration/media/protocol-access.test.ts`.
  - Arrange: a cap of 4 and one derived file.
  - Act: `Promise.all` of 50 requests.
  - Assert: at most 4 return 200, the rest return 503. After cancelling the bodies, a new request gets 200.
- Confidence: high on the handler logic. Medium on reach (assumes Chromium delivers more than 64 concurrent custom-scheme requests; not measured).

#### R1-02 [Low] Two S-01 companion controls have no test: permission denial on `persist:beto`, and main-window-only events
- Evidence:
  - `web-contents-hardening.ts:29` lists `betoSession()`. `send-to-renderer.ts:6-8` sends only to `getMainWindow()`.
  - `rg -i 'permission|getUserMedia|geolocation|notification' tests/e2e` and `rg 'sendToRenderer' tests` find no test of either.
- Scenario: a refactor drops `betoSession()` from the list. That is plausible: a reader might think `defaultSession` covers everything. Electron then falls back to its default handler, which approves permission requests. The untrusted renderer then gets camera, microphone and notifications without a prompt. No test goes red.
- Remediation:
  - E2E `test_permissions_main_window_session_denies_notifications_and_media`: in the main page, `navigator.permissions.query({name:'notifications'})` returns `'denied'`, and `getUserMedia` rejects.
  - Unit test: `sendToRenderer` with two windows reaches only the main one.
- Confidence: high on the gap. Medium on Electron's default grant behaviour (from the Electron docs, not re-measured here).

#### R1-03 [Low] The free-space check is a snapshot at enqueue, and `cacheLimitBytes` has no upper bound (residual of S-03)
- Evidence:
  - `derived-plan.ts:105` checks `hasRoomFor(cap/2)` when a job is queued. Up to 500 queued proxies (`job-runner.ts:42`) all pass against the same free-space figure.
  - `settings-store.ts:21` and `ipc-schemas.ts:50` accept any integer ≥ 0 for `cacheLimitBytes`. A renderer can set 2^53 and switch off eviction (`cache-manager.ts:144`).
- Scenario:
  1. A compromised renderer sets the limit very high.
  2. It sends `ensureDerived` for many distinct read-granted sources.
  3. Each finished proxy stays on disk, and the system volume fills until ffmpeg hits `ENOSPC`.
  - Each job is still bounded (`-fs` ≤ 20 GiB, ≤ 6 h), and `ENOSPC` fails the job cleanly.
- Impact: disk full on the system volume. Needs a compromised renderer and many granted sources.
- Remediation:
  1. Re-check `hasRoomFor` when a derived job starts (`pump`/`start`), not only at enqueue.
  2. Optionally clamp `cacheLimitBytes` to a product maximum in both validators.
- Verify with: `test_jobRunner_derived_job_started_without_room_fails_DISK_FULL_and_spawns_nothing`.
- Confidence: medium (logic read; not run end to end).

#### R1-04 [Low] Three fix-round behaviours survive mutation (test gaps, no exploit)
- `derived-plan.ts:94`: waveform `outputCap`. With it removed, a PCM truncated at `-fs` becomes a short waveform silently. `-fs` still bounds the disk use, so this is correctness, not security. Test: a waveform job whose PCM reaches the cap fails `MEDIA_UNSUPPORTED`.
- `derived-plan.ts:64`: `pending` prune. Already flagged by the dev. Test: `pending` size via a test hook, or a long run of settle cycles that leaves no growth.
- `derived-service.ts:41`: the cache-file refusal in ensureDerived. Harmless (a proxy of a proxy, ruling 6 of the first audit). It pins the D8 intent. Test: `test_ensureDerived_cache_file_as_source_is_skipped_and_spawns_nothing`.

### Checked, no finding
- Session binding and its e2e test: both mutations (S1a, S1b) were caught. Evidence: `$SCRATCH/audit/p04r1/e2e-{base,s1a,s1b}.txt`.
- `denyAllPermissions()` runs before `createMainWindow()` (`index.ts:40,46`) and covers both sessions (`web-contents-hardening.ts:29`).
- `-v error` comes before `-progress` on every ffmpeg job (`run-process.ts:41`). Probe keeps `-v error`.
- The 403 on a foreign Origin carries no ACAO (`media-protocol-handler.ts:62`).
- FIFO and symlink handling in the fingerprint (`fingerprint.ts:14,18-22`).
- Sweeps are limited to `KEY`-named dirs and the `STALE` pattern (`cache-sweep.ts:7,14-16`). The renderer cannot plant files there.
- Scanner: 0 findings across 72 files.

### Next steps
1. fullstack-developer: R1-01 (reserve the slot before the first `await`). R1-02 and R1-04 tests. R1-03 start-time free-space check.
2. tester: the tests named in R1-01..R1-04.
3. code-reviewer: Risk can be Low for P04 security. Nothing here blocks merge.

### Unresolved questions
1. Fix R1-01 in P04, or defer it to P07 (which adds the heavy beto-media consumers)?
   - Khuyến nghị: fix it now. It is a 5-line change in one file plus one test, and P07 will raise the number of concurrent media requests.
   - Hệ quả nếu chọn sai: if deferred, a P07 bug or a compromised renderer can exhaust fds and freeze main without a crash report. Fixing now costs about 30 minutes.
   - Độ tin cậy: cao on the logic, trung bình on real reach.
2. Should `cacheLimitBytes` have a product maximum (R1-03)?
   - Khuyến nghị: yes. Clamp it in `settings-store.ts` and `ipc-schemas.ts`, for example to 1 TiB. Also re-check free space at job start; that is the stronger control.
   - Hệ quả nếu chọn sai: too low annoys power users with large disks. No cap leaves eviction switchable off by a renderer.
   - Độ tin cậy: trung bình (product call).
