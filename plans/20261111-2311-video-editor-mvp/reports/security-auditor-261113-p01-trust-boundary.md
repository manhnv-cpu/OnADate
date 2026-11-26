## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (untracked, no git range) · P01 shell: path guard, IPC router, window/CSP, preload, dialog, beto-media stub, paths, test hooks, CI · surface: authz, PII (local user files), upload (drop), secrets (none) · env: Electron 45.3.0, macOS 15 arm64, Node v24.15.0, unpackaged local build only
- Verdict: BLOCK. Floor applied: authorization missing on a path to personal data. A renderer loaded from `file://` reads any user-readable file without going through the path guard (S-01). Nothing ships before P13, so BLOCK here means: fix S-01 and S-02 in P01 before P03/P04 build on this origin and this guard.
- Findings: 0 Critical, 2 High, 3 Medium, 4 Low · scanner: 0 findings, 76 files (`$SCRATCH/audit/scanner.md`) · gitleaks: not run (not installed) · npm audit: not run (not in the allowed command list) · unit 123/123 pass · e2e 14/14 pass
- Top finding: S-01. Under the `file://` origin, `fetch('file:///etc/hosts')` returns the file from the real BETO renderer, and so does a file under $HOME. `<img>`/`<video>`/`<script>`/`import()` load any `file:` URL (canvas and `texImage2D` are readable).
- Not assessed: P03+ handlers (all channels except `dialog:*` are stubs that return INTERNAL). Packaging/signing (no electron-builder config exists yet). `showDirectoryPicker`/`<input type=file>` used as a path source for `registerDroppedFiles` (not probed).

`$SCRATCH` = `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad`. Side effect: `npm run test:e2e` rebuilt `out/` with `BETO_TEST_HOOKS=1`. Right now `node tests/support/assert-no-test-hooks.ts` exits 1 on `out/`, so the gate works. Run `npm run build` before using `out/` for anything other than tests. `dist` rebuilds before it checks, so `dist` is safe.

## Verified fixes (fix round 1)
| Claim | Evidence | Result |
|---|---|---|
| Dangling symlink | `path-guard.ts:26-46` lstat+readlink loop; probe `allowed/dangling -> outside/nope.txt` gives `null` | fixed |
| TOCTOU, return a canonical path | `path-guard.ts:59-68` `resolveAllowed`; `dialog-ipc.ts:63-64` stats the canonical string | fixed (API). Stale doc: `media-protocol.ts:12` still says `isAllowedPath()` |
| Dev URL in packaged builds | `renderer-url.ts:4` returns undefined when packaged; used for both loading and trust (`renderer-dev-url.ts:6`, `create-main-window.ts:8,34`) | fixed |
| `%2F..` in media URLs | `media-url.ts:26`. Probes rejected: `..%2F..%2Fetc`, `//etc`, `%2e%2e`, `%00`, `%5C`, host `LOCAL` | fixed |
| `..` in `isTrustedUrl` | `trusted-sender.ts:21`. Probes rejected: `/../`, `%2e%2e`, `renderer-evil`, `file://evilhost`, `blob:file:`, `about:srcdoc`, `%2F..` | fixed |

## Findings
### S-01 [High] The `file://` renderer origin reads any local file and bypasses the path guard (owner: P01 now, fuse in P13)
- Boundary: untrusted renderer → Chromium `file:` loader → user files (`~/Documents`, `~/.ssh`, other projects).
- Scenario: the renderer is compromised (a malicious media file hits a Chromium decoder bug, or a future HTML sink renders SRT/project text). It runs `await (await fetch('file:///Users/<u>/<any file>')).text()`. No IPC call is made, so `resolveAllowed` never runs. The renderer can then plant the data in a project it saves through `project:save`, or in an export the user shares. CSP blocks network exfiltration today.
- Evidence: `src/main/window/create-main-window.ts:35-36` `win.loadFile(target)` (page origin `file://`). `src/renderer/index.html:8` CSP `default-src 'self'; script-src 'self'; img-src 'self' ...`, where `'self'` under `file://` admits every `file:` URL. Measured against the real built app (`$SCRATCH/audit/real-app-probe.mjs`): `fetch file:///etc/hosts` read 213 bytes, and `fetch file://$HOME/AI-Workspace/src/OnADate/package.json` read 2041 bytes. Measured in a scratch app with the same webPreferences and CSP (`$SCRATCH/audit/el/`): img from another dir `loaded+readable`, video `texImage2D ok`, `<script src=file:...>` executed, `import('file:...mjs')` executed, XHR read, external CSS applied. Blocked: `beto-media:`/`blob:`/`data:` scripts, iframes (`frame-src`). Electron grants these extra `file:` privileges by default (fuse `GrantFileProtocolExtraPrivileges`).
- Impact: confidentiality of every file the user can read. The P01 promise that "the renderer only touches what the user picked" does not hold for reads.
- Remediation (P01): serve the renderer from a privileged custom scheme, e.g. `app://beto/`. Register it with `registerSchemesAsPrivileged({scheme:'app', privileges:{standard:true, secure:true, supportFetchAPI:true}})`. Its `protocol.handle` serves only canonical paths under `out/renderer` (reuse `canonicalPath` and check the prefix). Then `'self'` = `app://beto`, `isTrustedUrl` compares the exact origin, and `loadURL('app://beto/index.html')`. P13: flip fuse `GrantFileProtocolExtraPrivileges=false`. Until both land, the `file:` scheme stays readable. Interim option: `protocol.handle('file', …)` that denies paths outside `out/renderer`.
- Verify with: `test_rendererOrigin_fetch_file_url_outside_app_is_blocked` in `tests/e2e/security/web-preferences.spec.ts`. Arrange: launch the app. Act: `page.evaluate(() => fetch('file:///etc/hosts'))`. Assert: rejects.
- Confidence: high (reproduced on the real build).

### S-02 [High] `canonicalPath` returns a path that still contains a symlink when a symlink target has `missing/..` (owner: P01 now)
- Boundary: renderer path in IPC → `resolveAllowed` → `open()` on the returned string.
- Scenario: an allowed directory contains `evil -> /Users/u/Library/LaunchAgents` and `L -> missing/../evil/x.plist`. The directory can come from `dialog:pickFolder`, or from an archive the user extracted (zip/tar keep symlinks). `resolveAllowed('<dir>/L')` hits ENOENT on `missing` and returns the lexical join `<dir>/evil/x.plist`. That string is inside the allowed directory, so it passes. `open()` then follows `evil` outside the directory.
- Evidence: `src/main/security/path-guard.ts:30` `return resolve(join(next, ...pending));`, where `pending` can hold `..` that came from a readlink target (`:46`). Repro `$SCRATCH/audit/pg.mts`: the direct path `evil/secret.txt` gives `null`. Via `L` it returns `.../allowed/evil/secret.txt` and `readFileSync` gives `SECRET`. Via `W -> missing/../evil/new-file.txt` the write lands in `outside/new-file.txt` (`PWNED`).
- Impact: read and write outside every grant. A write into `~/Library/LaunchAgents` or a shell rc file means code execution at the next login.
- Remediation: in the ENOENT branch, `if (pending.includes('..')) return null;` (fail closed). Alternative: keep walking the rest lexically and stop resolving only after the first missing component when no `..` follows.
- Verify with: `test_pathGuard_symlink_target_with_missing_then_dotdot_is_rejected` in `tests/unit/main/path-guard.test.ts`. Arrange: create the two links above. Act: `resolveAllowed(dir/L)`. Assert: `null`.
- Confidence: high on the mechanism. Medium on reach: it needs pre-planted symlinks, because no IPC channel lets the renderer create links.

### S-03 [Medium] Grants are too broad and do not separate read from write (owner: P01 guard API, before P03 consumes it)
- Scenario A: `index.ts:35` `allowDirectory(paths.userData)` makes Electron/Chromium state (`Preferences`, `Local State`, `Local Storage/`), `settings.json`, `logs/` and the recent list addressable by renderer paths. Once `project:save` lands, a compromised renderer can overwrite `settings.json` or Chromium `Preferences`.
- Scenario B: `dialog-ipc.ts:33` grants for `openMedia` live in the same set as save targets. `project:save`/`export:start` with `outputPath` = an imported original would overwrite the user's source video.
- Scenario C: `dialog-ipc.ts:56` `pickFolder` (relink) on `~` grants recursive write to the whole home for the session. The sets never shrink (`clear()` is not wired).
- Remediation: split the grants into `allowRead(file|dir)` (openMedia, openProject, drop, pickFolder) and `allowWrite(exactFile)` (saveProject, saveExport), with `resolveAllowed(p, 'read'|'write')`. App dirs: grant only `autosave/`, `proxies/`, `thumbs/`, `waveforms/`, `export-tmp/`, never the `userData` root. Main-owned files (settings, logs, recent) are never addressed by a renderer path. Clear grants on project close. Per channel, require an extension (`.json` for project, `.mp4`/`.srt` for export, matching the dialog's `ext`).
- Verify with: `test_pathGuard_read_grant_does_not_allow_write`. Arrange: `allowRead(f)`. Act: `resolveAllowed(f,'write')`. Assert: `null`.
- Confidence: high (design; no write handler exists yet).

### S-04 [Medium] The beto-media design in the header is unsafe under the `file://` origin and needs explicit P04 rules (owner: P04)
- Evidence: `src/main/media/media-protocol.ts:9-12`. Item 3 suggests `Access-Control-Allow-Origin` for a `file://` page. That page sends `Origin: null`, and `ACAO: null` (or `*`) would also match any opaque-origin document (sandboxed iframe, `data:`). Item 4 names `isAllowedPath` (boolean, check-then-use) instead of `resolveAllowed`. With S-03 unfixed, the handler could serve `userData/Local Storage` and other Chromium state.
- P04 must enforce:
  1. `fromMediaUrl` → `resolveAllowed(p,'read')` → open the returned string with `O_RDONLY|O_NOFOLLOW`, `fstat().isFile()`, otherwise 404. Use the same 404 for missing and denied paths.
  2. Serve only from grant sets plus the derived dirs.
  3. GET/HEAD only.
  4. Range: accept a single `bytes=a-b|a-|-n` only. Reject multi-range. Clamp to size. 206 + `Content-Range` + `Accept-Ranges: bytes`. 416 with `Content-Range: bytes */size`.
  5. `Content-Type` from an extension allow-list (video/mp4, video/quicktime, audio/mp4, audio/mpeg, audio/aac, audio/wav, image/png, image/jpeg, application/octet-stream for waveform bins) plus `X-Content-Type-Options: nosniff`. Never `text/html` or JS. `script-src` already excludes `beto-media:` (measured: blocked).
  6. CORS: after S-01, `Access-Control-Allow-Origin: app://beto` exactly, plus `Vary: Origin`. `<video crossorigin="anonymous">` so `Origin` is always sent. Deny when `Origin` is absent or foreign. Never `*`/`null`.
  7. Destroy the read stream on `request.signal` abort (fd leak / DoS).
  8. Cache-Control `no-store` for originals.
- Verify with: `test_mediaProtocol_unallowed_path_returns_404`, `test_mediaProtocol_range_beyond_size_returns_416`, `test_mediaProtocol_foreign_origin_gets_no_acao`, `test_preview_webgl_upload_from_beto_media_succeeds`.
- Confidence: high (design review; the handler is a 501 stub at `:27`).

### S-05 [Medium] FFmpeg is built with every demuxer, protocol and filter: a crafted "video" can pull other local media into an export (owner: P02 build flags, P04/P08 args)
- Scenario: the user imports `clip.mp4`, which is really an HLS playlist (FFmpeg probes content, not the extension) listing `file:///Users/u/Movies/private.mov` segments. Proxy generation and export decode and embed that private file. The `movie=`/`amovie=` filters can also read files if any user string ever reaches the filtergraph.
- Evidence: `scripts/ffmpeg/configure-flags.txt` has `--disable-network` (line with `--disable-network`) but no `--disable-demuxers`/`--disable-protocols`/`--disable-filter=movie,amovie`.
- Remediation and P04/P08 requirements:
  1. Build (P02): `--disable-demuxers --enable-demuxer=mov,mp3,aac,wav,image2,png_pipe` (plus what proxies need), `--disable-protocols --enable-protocol=file,pipe`, `--disable-filter=movie,amovie`.
  2. Runtime (P04/P08): per input `-protocol_whitelist file -format_whitelist mov,mp3,aac,wav`. `spawn(absFfmpegPath, args, {shell:false})` with no shell and no string concat. Every input is the canonical absolute path from `resolveAllowed` (schema `^/`, so no leading `-`). Pass `-i file:<path>` when a name could look like a protocol. Add `-nostdin -hide_banner`. Set an explicit `-f mp4` for output so a crafted extension cannot select a muxer.
  3. Filtergraph: built only from numbers, input indices and a filter-name allow-list. Text is already rasterised to PNG (`export:start.rasters`). Write it via `-/filter_complex <file>` into `mkdtemp(exportTmp)` with mode 0600. Escape per FFmpeg's two-level rules if a string is ever needed.
  4. Output: write `<name>.part` with `wx` in the target dir, then rename. `-n` unless `overwrite`. Kill on cancel (SIGTERM, then SIGKILL after a grace period), with a wall-clock timeout.
  5. `media:relinkSearch`: walk with `lstat`, do not follow symlinks, cap depth and count.
- Verify with: `test_ffmpegArgs_input_named_dash_y_is_passed_as_path`, `test_mediaImport_hls_playlist_named_mp4_is_rejected`.
- Confidence: medium (HLS reads of local segments depend on the FFmpeg 9 `allowed_extensions` defaults; not reproduced because there is no binary in this run).

### S-06 [Low] Residual TOCTOU and non-regular files (owner: P03/P04)
- `resolveAllowed` returns a string, and another local process can swap a component before `open()`. The renderer cannot create links, so this is outside the renderer threat model.
- `dialog-ipc.ts:33,40` register dialog picks without `isRegularFile`. Probe: a FIFO named `pipe.mp4` inside an allowed dir resolves as allowed. A sync read on it would hang main.
- Fix: open with `O_NOFOLLOW` (`O_NONBLOCK` for probing), `fstat` → `isFile()`, and compare `dev/ino` with `lstat(canonical)`.
- Hard links: indistinguishable by design, and the renderer cannot create them. No action.

### S-07 [Low] The sender check trusts any frame under `out/renderer`; `will-frame-navigate` is not handled (owner: P01)
- `ipc-router.ts:19` checks only `senderFrame.url`. `web-contents-hardening.ts:19-20` covers the main frame only.
- Today subframes are blocked by CSP `frame-src 'none'` (measured), and the preload does not run in subframes (`nodeIntegrationInSubFrames` is unset).
- Fix: also require `event.senderFrame?.parent === null` and `event.sender === mainWindow.webContents`. Add `contents.on('will-frame-navigate', blockForeignNavigation)`.

### S-08 [Low] Stale guidance and leftover API (owner: P01)
- `media-protocol.ts:12` says `isAllowedPath`; it should be `resolveAllowed`.
- `path-guard.ts:98` still exports the boolean `isAllowedPath`, which is used only by a test hook (`index.ts:42`). Drop the export or keep it test-only so P03+ cannot check one string and use another.

### S-09 [Low] CI actions are pinned by tag, not SHA (owner: P13)
- `.github/workflows/ci-verify.yml:23,24,44,45,62,63,71` `@v4`.
- `permissions: contents: read` (`:8-9`) and no secrets are fine.
- Pin to commit SHAs before any release job gets signing secrets.

## P13 hardening requirements (not P01 defects)
Fuses (`@electron/fuses`, asserted in `verify:dist`):
- `RunAsNode=false`
- `EnableNodeOptionsEnvironmentVariable=false`
- `EnableNodeCliInspectArguments=false`
- `EnableEmbeddedAsarIntegrityValidation=true` + `OnlyLoadAppFromAsar=true` (asar on, `ElectronAsarIntegrity` in Info.plist)
- `GrantFileProtocolExtraPrivileges=false` (closes the rest of S-01)
- `EnableCookieEncryption=true`

Signing and runtime:
- Hardened runtime, notarised. Entitlements limited to `cs.allow-jit`: no `allow-dyld-environment-variables`, no `disable-library-validation`.
- `ffmpeg`/`ffprobe` and `Resources/lib/*.dylib` signed with the same Team ID and hardened runtime.
- Spawn FFmpeg with a minimal env (no `DYLD_*`).

Gates:
- `check:test-hooks` stays in `dist` (verified: exits 1 on the current e2e-built `out/`).
- No electron-builder config exists yet (`package.json` has no `build` key).

## Threat model
| Boundary | Threats considered | Controls found | Gaps |
|---|---|---|---|
| Renderer → IPC | Spoofed sender, internal channel, payload abuse | `ipc-router.ts:19`, `preload/index.ts:9,29`, ajv strict `ipc-schemas.ts:17,20,44`, `ipc-dispatch.ts:11-19` | S-07 |
| Renderer → files via IPC | Traversal, symlink, dangling, case/NFD, FIFO, scope | `path-guard.ts:12-68`, `dialog-ipc.ts:60-66` | S-02, S-03, S-06 |
| Renderer → files via loader | `file:`/`blob:`/`data:`/`beto-media:` loads | CSP `index.html:8` | S-01 |
| Renderer → navigation/windows | `window.open`, navigation, webview, permissions | `web-contents-hardening.ts:10-28` (will-navigate to `file:///etc/hosts` fired and was prevented by the untrusted-URL rule) | S-07 |
| Main → FFmpeg (future) | Arg injection, demuxer abuse, graph injection | Docs `SYSTEM_ARCHITECTURE.md:87` (arg array, graph in file) | S-05 |
| Build/CI | Test hooks shipped, supply chain | `assert-no-test-hooks.ts:7-21`, `ci-verify.yml:8-9,35-36` | S-09, P13 list |

## Checked, no finding
- webPreferences `sandbox/contextIsolation/!nodeIntegration/webSecurity/!webviewTag` at `create-main-window.ts:20-31`. The e2e asserts them (14/14 pass).
- The preload exposes only `invoke/on/registerDroppedFiles`. In the real app, `invoke('dialog:registerDropped')` gives `unknown channel`, and a forged `new File([...], '/etc/passwd')` gives `paths: []` (`preload/index.ts:19-25,40`).
- Drop of a directory, FIFO or device is rejected by `isRegularFile` (`dialog-ipc.ts:22-28,64`).
- Case and NFD variants are deny-only on APFS (`$SCRATCH/audit/pg.mts`): fail-closed, never a bypass.
- `suggestedName` cannot carry `/` (`ipc-schemas.ts:20,41-42`), and `ext` is an enum.
- Dev CSP relaxation applies only to `serve` (`electron.vite.config.ts:13-20`).
- App path env overrides are ignored when packaged (`app-paths-resolve.ts:27`).
- `denyAllPermissions` covers the default session (`web-contents-hardening.ts:26-28`).
- No `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function` in `src/` (rg: 0 hits).

## Next steps
1. fullstack-developer (P01): S-01 (custom `app://` scheme, CSP/`isTrustedUrl` update), S-02 (one-line fail-closed plus test), S-03 (read/write grants, narrow app dirs), S-07, S-08.
2. tester: add the tests named above, plus the e2e `fetch file:` probe as a permanent AC-039 check.
3. P02 owner: demuxer/protocol/filter allow-list in `configure-flags.txt` (S-05).
4. P04/P08 owners: copy the S-04/S-05 requirement lists into the phase files.
5. code-reviewer: re-review after the fixes. Risk can drop to Medium once S-01 and S-02 are closed.

## Unresolved questions
1. Move the renderer to `app://beto` in P01, or defer to P04?
   - Khuyến nghị: P01 now. P04's CORS value, P07's WebGL upload and `isTrustedUrl` all depend on the origin. Changing it later reworks three phases.
   - Hệ quả nếu chọn sai: if deferred, P04 ships `ACAO: null`/`*` against a `file://` page, and full-disk read stays open until P13's fuse.
   - Độ tin cậy: high.
2. Split the path guard into read and write grants before P03 (an internal API, not part of the frozen IPC contract)?
   - Khuyến nghị: yes, with `resolveAllowed(p, mode)`.
   - Hệ quả nếu chọn sai: every P03-P11 handler has to retrofit the mode; until then, any picked media file is an overwrite target.
   - Độ tin cậy: high.
3. Restrict FFmpeg demuxers in the build (P02) or only at runtime (`-format_whitelist`)?
   - Khuyến nghị: both. The build allow-list is the hard control; the runtime whitelist covers ffprobe paths.
   - Hệ quả nếu chọn sai: runtime-only depends on every spawn site remembering the flags; build-only may break a proxy pipeline that needs an extra demuxer (caught by the P02 fixtures).
   - Độ tin cậy: medium. FFmpeg 9 HLS `allowed_extensions` defaults were not measured here.

## Re-audit 1 (2026-11-13, after "Fix round 2")
- Verdict: **PASS WITH CONDITIONS.** Both Highs are closed, reproduced closed on the real build. The open items belong to later phases (P02/P04/P08/P11/P13) and are conditions on those phases, not on P01.
- Runs:
  - `npm run test:unit`: 148/148, exit 0.
  - `npm run test:e2e`: 18/18, exit 0.
  - Final `npm run build`: exit 0. `assert-no-test-hooks`: exit 0, so `out/` is a production build again.
  - Pack scanner: 0 findings, 79 files.
- Probes, all in `$SCRATCH/audit/`:
  - `real-app-probe2.mjs`: renderer origin and the `app://` handler, on the real build.
  - `real-app-probe3.mjs`: IPC sender checks.
  - `re1/probe.mts`: copies of `path-guard.ts`, `app-origin.ts` and `app-file-resolver.ts`, with only the import extensions rewritten.

| ID | Status | Evidence |
|---|---|---|
| S-01 | **fixed** | `href app://beto/index.html`. `fetch file:///etc/hosts` and a `$HOME` file: "Failed to fetch". `<img>`/`<video>`/`<script>`/`import()` of `file:` all blocked. `location='file:///etc/hosts'` is prevented; the href stays `app://beto`. P13 fuse `GrantFileProtocolExtraPrivileges=false` is still required as depth. |
| S-02 | **fixed** | `path-guard.ts:35`. Probes `missing/../evil` (read and write), `a/b/../../evil` and `evil/../../outside` all return `null`. `allowWrite` on such a path throws. |
| S-03 | **fixed** | `path-guard.ts:104-111`. A read grant asked for write gives `null`. So do a recursive read dir asked for write and a symlink alias to a read-granted file asked for write. `userData` is not granted (`index.ts:39`). Extensions are re-checked (`dialog-ipc.ts:35,42,47,52,66`). `clearGrants` runs on window close (`create-main-window.ts:38-41`). |
| S-04 | **partial (P04)** | Requirements are recorded in `media-protocol.ts:3-25` (exact ACAO `app://beto`, never `*`/`null`). The handler is still a 501 stub, so nothing is verifiable until P04. |
| S-05 | **not fixed (P02/P08)** | `configure-flags.txt` still has no demuxer/protocol/filter allow-list. Out of this round's scope. |
| S-06 | **partial (P03/P04/P11)** | A FIFO in a read dir still resolves (`re1`: `true`). The fstat/isFile rule is in the P04 header only. A write grant whose name later becomes a symlink: `resolveAllowed` now returns `null`, but a caller holding the grant-time string would follow the link. Writes need `O_NOFOLLOW`/`wx` + rename in P03/P11, which is not recorded in any phase file yet. |
| S-07 | **fixed** | `ipc-router.ts:20-28`. Main window: the call reaches the handler (stub INTERNAL). A second window loading `app://beto` with the same preload gets `untrusted sender`. An iframe of `app://beto` is blocked by `frame-src`. `will-frame-navigate` is handled (`web-contents-hardening.ts:21`). |
| S-08 | **fixed** | The boolean `isAllowedPath` is removed. The header names `resolveAllowed(p,'read')`. |
| S-09 | **not fixed (P13)** | Actions are still pinned by `@v4` tag. |

`app://` handler attack results:
- **404:**
  - `../`, `%2e%2e`, `..%2F`, `%5C`, `%00`, `//`, `%2F`, `..%252F`
  - `app://beto/main/index.js`, `../main/index.js`
  - directories; extensionless, `.mp4` and `.env` files; FIFO
  - a symlink to a file or directory outside `out/renderer`
  - `app://evil`, `app://localhost`, `app://beto.` (via main `net.fetch`; the renderer gets "Failed to fetch")
- **405:** POST.
- **Headers:** `nosniff` on every response; MIME comes only from the allow-list.
- **Same file, no impact:**
  - Query and fragment are ignored.
  - Case variants are the same APFS file inside the root.
  - `app://beto:8080` and `app://u:p@beto` return 200 from the renderer: Chromium drops port and credentials for this standard scheme. The resolver rejects them when the parts are present (`re1`), so it is the same origin and file.
- A symlink inside `out/renderer` that points to another renderer file is served. It stays inside the root, so this is acceptable.

New findings:
- **N-01 [Low] Overwrite confirmation can be skipped (owner: P03/P11).**
  - Cause: `ensureExtension` (`allowed-extensions.ts:12-14`, used at `dialog-ipc.ts:47,52`) appends `.json`/`.mp4` after the save panel returns. The OS overwrite prompt applied to the name without the extension, so an existing `<name>.<ext>` gets a write grant without confirmation.
  - Related: an export target may equal a read-granted input. Allowed only with the macOS Replace prompt, but the input is then overwritten while it is being read.
  - Fix: in the handler (P03 `project:save`, P11 `export:start`), refuse when the appended path already exists unless `overwrite` is set, and refuse an output that equals any read-granted input.

Conditions (planner/PM: add these to the phase files):
1. P04: implement and test the `media-protocol.ts` S-04 list.
2. P02/P08: S-05 allow-lists and spawn rules.
3. P03/P11: S-06 write rules plus N-01.
4. P13: fuses (including `GrantFileProtocolExtraPrivileges=false`), S-09, and a re-check of `rendererDir()` resolving inside the asar.
5. P03: call `clearGrants()` on project close.

### Re-audit 1 questions
1. Is P01 PASS WITH CONDITIONS acceptable when S-05 (FFmpeg allow-lists) has no owner recorded in the P02/P08 phase files yet?
   - Khuyến nghị: yes, but only after the planner adds the S-05 list to P02 and P08 before P04 starts spawning FFmpeg.
   - Hệ quả nếu chọn sai: proxies and exports run on a full-demuxer build, and a crafted file can pull other local media into a shared export.
   - Độ tin cậy: medium.
