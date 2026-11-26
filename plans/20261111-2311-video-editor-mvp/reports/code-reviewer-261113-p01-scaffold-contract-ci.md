## Verdict
- Critical issues: 0
- Risk: high
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: pass (`npm run build`, exit 0; `rg -l "__beto(Main)?Test|__TEST_HOOKS__" out/` prints nothing, rg exit 1)
- Tests: 101/101 unit (14 files, `npm run test:unit` exit 0); e2e not run (outside the allowed commands; developer reports 13/13, unverified by me)
- Handoffs: security-auditor (builds file paths from renderer input, dialogs, path guard, protocol scheme)
- Plan tasks: 6/6, missing: none in code. Caveats: the `macos` CI job (e2e) is `if: false`; plan step 12 "workflow xanh" was never observed on GitHub; `.gitignore` ignores `vendor/ffmpeg/`, not `vendor/` as the plan says.

## Scope
- Files reviewed: package.json, tsconfig*.json, electron.vite.config.ts, vitest.config.mts, playwright.config.ts, eslint.config.mjs, .gitignore, .nvmrc, .github/workflows/ci-verify.yml, src/** (95 files), tests/** (excluding fixtures/media/generated), docs/API_CONTRACT.md `registerDropped` lines (37, 131). The "diff" is untracked files: `git status` in the repo shows an existing .git with `M` entries on docs, but the P01 files are untracked, so there is no base range. `HEAD_SHA: working tree`, all files treated as new.
- Not reviewed: scripts/ffmpeg, scripts/fixtures, licenses, vendor, ffmpeg-build.yml, spike (P02 scope).
- Pack scanners: security scan 0 findings (95 files). Type-safety scan 6 high + 4 low, all dismissed after reading: `Object.keys(...)` and `{}` initialisers are false positives; `ipc-dispatch.ts:15` cast is schema-proven; `main.tsx:12` cast is test-hook only; e2e `as never` is deliberate negative input.
- Reproductions: scratch scripts in `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/2dd55e4c-74bb-406c-a792-b2192f513b8b/scratchpad/pg/` (`run.mts` path guard, `mu.mts` media-url/time), run with `node --experimental-strip-types`. No source edited.

## Critical
None.

## High

### H1. Path guard accepts a dangling symlink inside an allowed directory (symlink escape for new files)
`src/main/security/path-guard.ts:11-20`
```ts
function canonical(p: string): string {
  ...
    try { return join(realpathSync(existing), ...rest.reverse()); }
    catch { const parent = dirname(existing); ... rest.push(existing.slice(parent.length)...); existing = parent; }
```
`realpathSync` throws ENOENT for a symlink whose target does not exist, so the loop treats the link name as a plain missing file and returns `realpath(parent)/linkname`, which sits inside the allowed dir. A later `open(path, 'w')` follows the link and creates the file outside.
Reproduced: allowed dir `A`, `A/dangling -> outside/new-file.txt`: `isAllowedPath('A/dangling')` = ALLOWED, `A/dangling/x` = ALLOWED (a real symlink to an existing dir, `A/dirlink/foo`, and `A/hostslink -> /etc/hosts` are correctly denied). The file header (line 3) promises "a symlink inside an allowed directory cannot lead outside it". Exposure: export folder from `dialog:pickFolder`, relink folder, cache/userData (symlink planted by an extracted archive or another local process). Exports (P11) write `.part.mp4` here.
Fix: in the catch branch, `lstatSync(existing)`; if it is a symlink, `readlinkSync` and resolve against its dirname, then loop (cap 40 hops, deny on loop/overflow). Add `test_pathGuard_dangling_symlink_pointing_outside_is_rejected` (T1: the existing symlink test only covers a link to an existing dir).

## Medium

### M1. `ELECTRON_RENDERER_URL` is honoured in packaged builds and becomes a trusted IPC origin
`src/main/window/create-main-window.ts:7` and `:33`
```ts
return { devServerUrl: process.env.ELECTRON_RENDERER_URL, ...
const dev = process.env.ELECTRON_RENDERER_URL;
```
The developer gated `BETO_*_DIR` on `!app.isPackaged` but not this variable. A packaged BETO launched with the variable set loads any URL with the preload attached, and `isTrustedUrl` (`trusted-sender.ts:12`) treats that origin as trusted for every channel and for navigation. Needs control of the launch environment, so Medium, but it is the exact class the focus list names.
Fix: one helper `rendererDevUrl = () => (app.isPackaged ? undefined : process.env.ELECTRON_RENDERER_URL)` used by both sites; add a unit test with injected `isPackaged` like `resolveAppPaths`.

### M2. `isAllowedPath` returns a boolean, so callers check one path and use another (TOCTOU)
`src/main/security/path-guard.ts:39-48`. The contract signature is frozen as `isAllowedPath(p): boolean`; handlers (P03+) will check the string and then `open()` the same string. A symlink swapped between check and use defeats the realpath work. The `registerDropped` handler already does check-then-use (`dialog-ipc.ts:68-69`, `statSync` then `allowPath`).
Fix (additive, no contract break since the guard is main-internal): export `resolveAllowed(p): string | null` returning the canonical path, document that handlers must operate on the returned path, and open with `O_NOFOLLOW` where the final component must be a regular file. Record this requirement in the P03/P04/P11 phase files.

### M3. Nothing automated proves a production build has no test hooks
`electron.vite.config.ts:8-9`, `.github/workflows/ci-verify.yml` (verify job never builds), `package.json` `dist`. The plan's check (`rg -l __betoTest out/`) is manual; the e2e only asserts hooks are present in the test build (`web-preferences.spec.ts:140`). If `BETO_TEST_HOOKS=1` leaks into the shell of a release build, hooks ship (`registerMainTestHook('allowPath', ...)` lets any caller of the main global widen the guard). I ran the check once: clean today.
Fix: add `npm run build` plus `! rg -l "__beto(Main)?Test|__TEST_HOOKS__" out/` to the ubuntu `verify` job (build needs no Electron binary) and to the `dist` script; fail the build when `BETO_TEST_HOOKS` is set and `NODE_ENV=production`.

### M4. AC-039 e2e is not gated by any CI job (ruling on "macOS job disabled by design": half accepted)
`.github/workflows/ci-verify.yml:36-38` (`if: false`). The stated reason (VideoToolbox on macos-15 unverified) applies to FFmpeg integration, not to `test:e2e`, which needs no FFmpeg (`web-preferences.spec.ts` only needs Electron). Today a regression of `sandbox`, the window-open handler or the internal-channel block merges green.
Fix: split an `e2e` job (macos-15, or ubuntu + `xvfb-run`) that is enabled now; keep only `integration`/`fixtures:gen` behind the P00 step 18 condition.

### M5. Test with no teeth: `test_ipcDispatch_export_start_rasters_must_be_binary`
`tests/unit/main/ipc-dispatch.test.ts:51`
```ts
dispatchRequest('export:start', { rasters: [{ refId: 'x', png: [1, 2, 3], width: 1, height: 1 }] }, ...)
```
The payload has no `project`, `presetId`, `quality`, ... so it fails with VALIDATION_ERROR on missing required properties whatever the `instanceof` keyword does (T1/T2). Deleting the keyword leaves it green. Same shape: `test_ipcDispatch_missing_required_field...` is fine, this one is not.
Fix: build a full valid `export:start` payload (use `makeProject()`), assert OK with `new Uint8Array(...)` and VALIDATION_ERROR with `[1,2,3]`, and assert the error text names `/rasters/0/png`.

### M6. Contract test keeps a stale allowance and pins less than the contract
`tests/unit/shared/ipc-contract.test.ts:11,42`. `APPROVED_ADDITIONS_NOT_YET_IN_DOC = ['dialog:registerDropped']` is now stale (doc row exists at API_CONTRACT.md:37). It would keep the test green if someone deleted that doc row (T5). Also not pinned: `RETRYABLE_CODES` against the doc `retryable` column (I checked by hand: they match today), request/response shapes, and the `Lỗi` column.
Fix: delete the allowance; add `test_ipcContract_retryable_codes_match_api_contract_doc` parsing the third column.

### M7. `media-url` helper is documented as rejecting `..` but does not reject an encoded slash
`src/shared/media-url.ts:16-23`. Reproduced: `fromMediaUrl('beto-media://local/a/..%2F..%2Fetc/passwd')` returns `/a/../../etc/passwd`; `//etc/passwd` and `/a//b` also pass. The per-segment check compares decoded segments to `'..'`, and `..%2F..%2Fetc` is one segment. Not exploitable alone only because `media-protocol.ts:12` also demands `isAllowedPath`, whose `resolve` normalises. The existing test (`media-url.test.ts:27-30`) covers literal and `%2e%2e` forms only (T1).
Fix: reject any decoded segment containing `/` or `\\`, and empty segments after the leading one; add those three URLs to the test.

### M8. `derived-store` turns every error into "cache miss" and is untested
`src/renderer/state/derived-store.ts:32`
```ts
if (!result.ok) return set(asset.id, undefined); // CACHE_MISS: nothing generated yet
```
`VALIDATION_ERROR` or `INTERNAL` (today every call returns INTERNAL "not implemented yet") is indistinguishable from "nothing generated" (S1). `toMediaUrl(d.proxyPath)` throws on a relative path inside `void refreshOne(asset)` (unhandled rejection), and `known` (line 19) never shrinks.
Fix: treat only `error.code === 'CACHE_MISS'` as empty; otherwise log/keep the previous value; wrap `toMediaUrl`; drop entries when the asset leaves the project. Add a test with a stubbed `api`.

## Low
- `src/shared/time.ts:12-14,21-27`: `usToFrame(-1000, 30)` returns `-0` (verified `Object.is(...,-0)`), `usToFfmpegTime(NaN)` returns `"NaN.000NaN"` with no error (S1). Guard with `Number.isFinite` and `+ 0`. Time rounding itself matches ADR-003 and the exhaustive round-trip tests hold.
- `src/main/security/trusted-sender.ts:18`: `startsWith(prefix)` is safe for normalised frame URLs, but no test covers `..` or `%2e%2e` in the URL; add one.
- `src/preload/index.ts:39`: `files.map` throws a TypeError if the renderer passes a non-array, breaking the "never throws" Result convention. Add `Array.isArray(files)` guard.
- `src/main/ipc/ipc-router.ts:19-22`: no test pins the untrusted-sender branch (only the pure `isTrustedUrl`). Extract and test, or add an e2e with a `data:` frame.
- `tests/e2e/security/web-preferences.spec.ts:48`: title says "without_reaching_main" but nothing asserts it; rename or spy on `ipcMain`.
- `tests/unit/shared/timeline-index.test.ts:125` `test_timelineIndex_build_200_clips_under_50ms` is a wall-clock assertion on shared CI runners (flaky risk). Keep as a generous bound (500 ms) or make it an op-count check.
- `tests/unit/renderer/state/project-store.test.ts:144-160` holds playbackStore tests under a misleading file name; move to `playback-store.test.ts`.
- `tests/unit/shared/media-url.test.ts:6` uses `it.each` with an interpolated `%s` name (T6); prefer a `for` loop.
- PascalCase component files (`AppShell.tsx`, `Toolbar.tsx`, `Panel.tsx`, `InspectorPanel.tsx`) conflict with the kebab-case rule in development-rules.md; the plan prescribed them, so decide once.
- `.github/workflows/ci-verify.yml`: actions pinned to `@v4` tags, not SHAs.
- `.gitignore` ignores `vendor/ffmpeg/` rather than `vendor/` (plan line 114); fine if P02 commits other vendor files, otherwise align.
- `tsconfig.node.json` adds the DOM lib to the whole main/preload/shared project (ruling accepted for the e2e callbacks), so main code using `window`/`document` typechecks and fails at runtime. A separate `tests/e2e/tsconfig.json` chained after the two scripts would be tighter.
- `src/main/dialog/dialog-ipc.ts:30-72` (62 lines) and all files are under the 200-line cap (largest: `project-types.ts` 168, `timeline-index.ts` 155). `src/renderer/api.ts:10` reads `window.api` at import; fine.
- `src/shared/project/project-constraints.ts:76` copies the lane array per clip (`[...(lanes.get(..) ?? []), c]`, O(n^2)); harmless at 200 clips but runs on every `apply`.

## Tech debt
- `src/main/security/path-guard.ts`: `files`/`dirs` sets only grow; add `revoke`/`clear` on project close (the `clear()` exists but is unused outside tests: dead code until wired).
- `fingerprint-key.ts` uses `"<size>:<hash>"`; `database/INDEX_STRATEGY.md` says `sha256(sizeBytes + headTailSha256)`. Write the separator back into the doc so P04 does not diverge.
- `src/renderer/features/*/index.tsx`, `src/main/*/…-ipc.ts` stubs: expected placeholders, owned by later phases.

## Declined to judge
- Electron fuses, ASAR integrity, `ELECTRON_RUN_AS_NODE` handling in the packaged app: P13 scope (no electron-builder yet).
- Whether CSP `'self'` under `file://` admits arbitrary `file:` URLs for `<img>`/`<video>` (Chromium treats `file:` loosely for `'self'`): needs a live probe in Electron; not measured. Low impact while `connect-src` blocks network exfil, but P04 should test it.
- Real Finder drag-and-drop gesture through `registerDroppedFiles`: developer exercised `<input type=file>` only; I did not run e2e.
- `corsEnabled` + `file://` page and WebGL taint (developer question 2): P04/P07 decision.
- Rulings on audio-list semantics, hidden-track exclusion, `ZERO_LENGTH`/`SOURCE_RANGE_INVALID` mapping, `json` dialog filter, store without Ajv: product decisions inside the plan's silence; I found them reasonable and cheap to reverse.

## Rulings judged
- Accepted: `vitest.config.mts`; `--project=e2e`; `dialog:registerDropped` preload-only (verified: preload `INTERNAL_CHANNELS` + isolated world means the renderer cannot reach it; the e2e would fail if the guard were removed because `/etc/passwd` is a regular file; main cannot tell worlds apart, so the preload is the only gate, noted in the security-auditor handoff); INTERNAL for unregistered channels; strict built CSP with dev-only relaxation (`apply: 'serve'`); ESLint node globals for `scripts/**`; `.nvmrc` 24 + `ELECTRON_SKIP_BINARY_DOWNLOAD`.
- Rejected / amended: "macOS job disabled by design" (M4); the unconditional dev-URL handling is not covered by any ruling (M1).
- Quality of the RED evidence: the developer states code was written before tests for project-schema, shell, main/preload. For the security-relevant parts the e2e was RED first and mutation checks are reported; my checks above found the gaps that mutation checks missed (dangling symlink, encoded slash, vacuous rasters test).

## Positive observations
- webPreferences complete and asserted on every window (`create-main-window.ts:19-30`, spec line 12); hardening applied via `web-contents-created` for all contents, `will-navigate` + `will-redirect` + `will-attach-webview`, deny-all permissions.
- Ajv strict mode with `additionalProperties: false` everywhere, absolute-path pattern, array caps; dispatcher never throws and does not leak handler messages.
- Contract lists checked at compile time (`CONTRACT_LISTS_ARE_EXHAUSTIVE`) and against the doc at test time; channel, event and error-code sets match API_CONTRACT.md (verified by reading both).
- Dependencies exact-pinned (electron 45.3.0), no ffmpeg-static, no unused jsdom; `BETO_*_DIR` override gated on `!isPackaged` with tests for packaged/relative cases.
- Test names follow `test_[system]_[situation]_[expected]` throughout.

## Recommended actions
1. Fix H1 (dangling symlink) with a failing test first; then M2 (return the canonical path) before P03 starts using the guard.
2. Gate `ELECTRON_RENDERER_URL` on `!app.isPackaged` (M1).
3. Add the build-and-grep test-hook gate to CI and `dist` (M3); enable an e2e CI job now (M4).
4. Repair tests with no teeth: M5, M6, M7 test cases, path-guard dangling/case cases; add `Array.isArray` guard in the preload.
5. Dispatch `security-auditor` on path guard, dialog/registerDropped, and the `beto-media` scheme before P04 serves files.
6. Fix M8 and the Low items at the owner's pace; write the fingerprint separator back to INDEX_STRATEGY.md.

---

## Re-review 1 (after Fix round 1, 2026-11-13)

### Verdict
- Critical issues: 0
- Risk: medium (only because M8 stays open by the owner's deferral to P04; no new High or Critical)
- Secret scan: clean (re-scan not repeated; no new secret-bearing files, `.github`, tests and src changes read)
- Typecheck: pass (exit 0)
- Lint: pass (exit 0)
- Build: pass (exit 0); `npm run check:test-hooks` exit 0 on the clean build
- Tests: 123/123 unit (16 files, exit 0); `test:scripts` 33/33 (exit 0, P02 tests run only because the coordinator allowed the script); e2e not run by me (PM reports 14/14)
- Handoffs: security-auditor (already running in parallel)
- Plan tasks: 6/6, missing: none. CI workflow still never run on GitHub.

### Original findings
| Id | Status | Evidence |
|---|---|---|
| H1 dangling symlink | **Fixed** | `path-guard.ts:12-49` walks with `lstat`/`readlink`, 40-hop cap, null on error. Re-ran my repro plus new cases against the new code: `dangling`, `dangling/x`, `chain` (link to dangling link), `dotdot` (`missing/../../outside/x`), `rel-out/x` (relative link out), `sub/deep/f` (link out one level down) all denied; `rel-in/f` (relative link staying inside), `sub/new.mp4`, `sub/../sub/new` allowed with canonical output. |
| M1 dev URL in packaged build | **Fixed** | `renderer-url.ts:3-6` returns undefined when packaged; `renderer-dev-url.ts` is the single reader, used by `create-main-window.ts:8,34` (loader and `trustedOrigins`). `rg ELECTRON_RENDERER_URL src` finds only `renderer-url.ts`. `app.isPackaged` is readable before `ready`, so the startup `installWebContentsHardening(trustedOrigins())` call is safe. The split opens no gap: the electron-importing wrapper is two lines with no logic. |
| M2 TOCTOU / canonical path | **Partially fixed** | `resolveAllowed`/`allowPath`/`allowDirectory` return the canonical string; `dialog-ipc.ts:44-70` returns and registers canonical paths; `registerDropped` canonicalises, stats and registers the same string. Residual (Low, by design): no handler uses `resolveAllowed` yet and `O_NOFOLLOW` is not implemented; the rule "operate on the returned path" is not recorded in the P03/P04/P11 phase files (plan files are the planner's/PM's to edit). |
| M3 hook gate | **Fixed** | Mutation done by me: `BETO_TEST_HOOKS=1 npm run build` then `npm run check:test-hooks` exits 1 and lists `out/main/index.js` and `out/renderer/assets/index-*.js`; clean build exits 0; missing dir exits 2. `dist` and CI `verify` both run it (`package.json:27`, `ci-verify.yml` last two steps). I rebuilt clean afterwards. Unit test covers three marker forms and the missing-dir case. |
| M4 e2e in CI | **Fixed** | `ci-verify.yml`: `e2e` job on `macos-15`, `needs: verify`, no `if`; `integration` keeps `if: false`. Not yet observed running on GitHub. |
| M5 vacuous rasters test | **Fixed** | `ipc-dispatch.test.ts:52-69`: full valid payload, `Uint8Array` accepted, array rejected, error names `/rasters/0/png`, handler called once. Teeth are real: all other fields are valid so only `instanceof` can reject. |
| M6 contract test | **Fixed** | Stale allowance removed; `registerDropped` documented-test added; `test_ipcContract_retryable_codes_match_api_contract_doc` parses per-code flags from column 3 with a length assertion and a non-trivial floor. |
| M7 media-url | **Fixed** | Re-ran: `..%2F..%2Fetc/passwd` and `//etc` now throw; normal `file%20x.mp4` still decodes. |
| M8 derived-store | Deferred to P04 by the owner; unchanged, not re-raised. |

### LOWs
- Fixed: `time.ts` (non-finite throws `RangeError`, `-0` normalised via `+ 0`; read the code); preload `Array.isArray` guard (`preload/index.ts:39`); `trusted-sender.ts` now compares the normalised `new URL(url).href`; I verified `file:///App/out/renderer/../../x` and `%2e%2e` variants are rejected while `a/../index.html` is trusted; wall-clock test replaced by a deterministic read counter (`timeline-index.test.ts:125`, bound 8000 vs about 40000 quadratic).
- Not fixed (deferred by the developer, accepted): router untrusted-sender test, e2e title "without_reaching_main", playback tests in `project-store.test.ts`, `it.each` names, PascalCase files, tag-pinned actions, `.gitignore` `vendor/`, DOM lib in `tsconfig.node.json`, per-clip array copy, `clear()` unused, fingerprint separator doc.

### Checks requested
- Electron-free split: unit tests import only `app-paths-resolve` and `renderer-url`; `rg "from 'electron'"` in `src/main` lists only modules not imported by unit tests (`app-paths.ts`, `renderer-dev-url.ts`, window/dialog/router/index/hardening/media-protocol/send-to-renderer). Unit run is green. I did not re-run the "electron throws" replay; that is the developer's evidence.
- `isTrustedUrl`: sound (see M-table; unparsable URL returns false; dev-server origin compared by `URL.origin`).
- CI jobs: `verify` (lint, typecheck, unit, scripts, build, hook gate; no Electron binary needed per developer replay), `e2e` (macOS), `integration` (disabled). YAML read by me; not run on GitHub.

### New findings
**Low**
- L1 `ci-verify.yml` `verify` job runs `test:scripts`, which executes P02-owned `scripts/**/*.test.mjs`. If a P02 test later needs the FFmpeg binary, P01's `verify` goes red for a P02 reason. Fix: give P02 its own job or an env guard when P02 lands.
- L2 `dialog:*` now return canonical paths (`/tmp/x` becomes `/private/tmp/x`), and those strings will be persisted as `originalPath`. Make sure relink/open compare by fingerprint or canonical form, not raw string equality (note for P03/P08).
- L3 `path-guard.ts:30`: for a missing component followed by `..` that came from a symlink target, `resolve(join(...))` collapses lexically while the OS would answer ENOENT. Not exploitable (callers open the returned path, and the real open of the original would fail), but add a comment and a test (`link -> missing/../../x`, my repro `dotdot` is denied only because it ends outside).
- L4 `tests/support/assert-no-test-hooks.ts` is a product-pipeline gate (used by `dist`) living under `tests/support/` and relying on Node type stripping (`node x.ts`); fine on Node 24 per `engines`, but move it beside the other scripts when convenient.

### Recommended actions
1. Planner/PM: record in the P03, P04, P11 phase files that handlers must use the return value of `resolveAllowed()` and open with `O_NOFOLLOW` (closes the M2 residual).
2. Watch the first real GitHub run of `verify` and `e2e` (never executed).
3. Carry M8 and the deferred LOWs into P04/P03 task lists; consider L1-L3 then.

---

## Re-review 2 (after Fix round 2, 2026-11-13)

### Verdict
- Critical issues: 0
- Risk: medium (one Medium design finding for P03, plus M8 still deferred; no High)
- Secret scan: clean (changed files are main-process TS and tests; no credentials; first-round scan not repeated)
- Typecheck: pass (exit 0)
- Lint: pass (exit 0)
- Build: pass (exit 0, run last); `npm run check:test-hooks` exit 0
- Tests: 148/148 unit (19 files, exit 0); e2e not run by me (PM reports 18/18); `test:scripts` not run (P02 files are being edited)
- Handoffs: security-auditor (running in parallel, exploits re-verified there)
- Plan tasks: 6/6, missing: none (CI workflows still never run on GitHub)

### Status of earlier open items
| Item | Status |
|---|---|
| M2 residual (use the returned canonical path) | Code side **fixed**: `resolveAllowed(p, mode)` returns the canonical path, every dialog handler returns and grants it, and the only other caller is the test hook. The `O_NOFOLLOW` requirement now sits in the `media-protocol.ts` header and a `project-ipc.ts` comment; plan files still do not carry it (planner/PM). |
| L1 (P02 tests in `verify`) | **Fixed**: separate `scripts` job (ubuntu); `e2e` is `needs: verify`, `integration` stays `if: false`. YAML read, not run on GitHub. |
| L3 (`missing/..`) | **Fixed**: `path-guard.ts:35` returns null; test `..missing_then_dotdot..` covers read, write and the `allowWrite` throw. |
| L2, L4, M8 | Unchanged (L2 still valid, M8 deferred by the owner). |

### Contract check
IPC v1 unchanged in round 2: `src/shared/ipc-contract.ts` and `docs/API_CONTRACT.md` have mtimes before this round (20:15 and 20:32), `IPC_CONTRACT_VERSION = 1`, the contract unit tests pass, and the e2e still asserts `window.api` keys `invoke/on/registerDroppedFiles`. The new path-guard API is main-internal. Behaviour change that the doc does not mention: `dialog:*` now returns only files with allowed extensions (silently dropping others) and a read-only vs write grant; the doc rows for `dialog:openMedia`/`openProject` still read as "returns the picked paths". Not a contract break, but worth one sentence in the doc.

### Findings (new, ranked)

**Medium**
- M9 `path-guard.ts:78-119`, `dialog-ipc.ts:42` (design gap that P03 will hit): a project opened with `dialog:openProject` gets a READ grant only, `project:save` needs a WRITE grant, and `recent:list` entries have no grant source at all. As coded, Ctrl+S on an opened project and re-opening from the recent list are both denied unless the user goes through a dialog each time. The same applies to atomic-write siblings (`<path>.tmp`, `<out>.part.mp4`): `resolveAllowed(`${out}.part`, 'write')` is null by design (test `allowWrite_grants_that_exact_file`). Fix: record in the P03/P11 phase files that main (not the renderer) derives sibling names from the granted canonical path and opens them with `O_EXCL|O_NOFOLLOW`; that `project:open` calls `allowWrite` on the validated project path (user picked it, writing it back is intended); and that `recent:list` entries are checked against main's own list rather than against a dialog grant. Add a handler-level test when P03 lands.

**Low**
- L5 `trusted-sender.ts:14`: `parsed.origin === new URL(origins.devServerUrl).origin`. Verified in Node: `file:///x`, `data:...`, `blob:null/x`, `app://beto/x` all have `origin === 'null'`, so a non-http `ELECTRON_RENDERER_URL` (unpackaged only) would trust every opaque-origin page. Fix: in `renderer-url.ts` accept only `http:`/`https:` URLs, and compare only when `origin !== 'null'`; add a test.
- L6 `tests/unit/main/app-file-resolver.test.ts` traversal cases 0 and 1 (`app://beto/../secret.txt`, `app://beto/%2e%2e/secret.txt`) are vacuous for the resolver's own `..` rule: the URL parser collapses both to `/secret.txt` before `segmentsOf` sees them (verified in Node), and `renderer/secret.txt` does not exist, so they would stay green with the `..` check deleted (T2). Cases 2, 4, 5 do hit the rule. The e2e `traversal`/`encoded` fetch has the same limit (collapses to `/main/index.js`, 404 inside the renderer dir). Real protection is the parser plus the canonical-inside check, which is fine; either drop the two cases or export `segmentsOf` and test it directly.
- L7 `app-file-resolver.ts:67-68`: extension taken with `target.split('.').pop()` plus a `target.includes('.')` guard, on the full path. It works (a dotted directory yields a non-MIME string) but is hard to read; use `path.extname`. It also serves dotfiles (`.hidden.js`) and `.map`/`.txt`; harmless today, restrict if source maps ever ship.
- L8 `tests/e2e/security/web-preferences.spec.ts`: 208 lines, over the 200-line cap (V2). Split origin/protocol tests into `renderer-origin.spec.ts`.
- L9 `dialog-ipc.ts:35,42`: files with a non-allowed extension are filtered silently, so a user who picks `.mkv` gets an empty list with no message. Return a count or an error the UI can show when P05 builds import.
- L10 `ipc-router.ts:22`: `senderFrame?.parent === null` is untested at router level (only the pure `isTrustedIpcSender`); the e2e second-window test covers the `sender` identity branch, not the sub-frame branch.

### Questions answered by reading (no action needed)
- Traversal in `app-file-resolver.ts`: plain segments only, canonical target must be inside the canonical renderer dir (symlink out refused, inside allowed), regular files only, extension allow-list with no `octet-stream` fallback; both unit and e2e tests pass. 404 for every refusal, 405 for non GET/HEAD, `nosniff`.
- `isAppUrl` is exact (protocol `app:`, host `beto`, no port or credentials). In Node `new URL('app://beto:80').port` is `'80'`, so the port check does reject; `app://BETO` hostname is not lowercased by Node but Chromium normalises standard-scheme hosts, and the `'beto'` comparison is strict.
- `ipc-sender`: untrusted when `senderFrame` is null (`undefined === null` is false) or the main window is gone.
- Dev flow: with `ELECTRON_RENDERER_URL` set (unpackaged) the window loads the dev server and `app://` is unused; not exercised after the change (developer says so too).

### Needs a packaged-app check (P13, not verifiable now)
`canonicalPath(rendererDir)` calls `lstatSync`/`statSync` and `readFile` on paths inside `app.asar`; Electron patches `fs` for asar, but `lstat` on the archive path and `readFile` from `node:fs/promises` there are unproven. Add to P13: launch the packaged `.app` and assert `location.origin === 'app://beto'` and `fetch('app://beto/index.html')` is 200. Also update `docs/SYSTEM_ARCHITECTURE.md`: renderer origin is now `app://beto`, so the P04/P07 CORS decision from the first review (question 2, "keep `file://` page") is superseded; the `beto-media` handler must send `Access-Control-Allow-Origin: app://beto` as its header already says.

### Positive
- Grants split by mode with a never-cleared app-dir set and a `clearGrants()`; every dialog handler returns the canonical string; dropped files are canonicalised before the stat and the grant.
- `app://` is registered in one `registerSchemesAsPrivileged` call; `main-window` identity check and `will-frame-navigate` close the sub-frame and second-window routes, each with a test.
- New tests have clear names and RED evidence; path-guard test file at 172 lines, source files all under 200.

### Recommended actions
1. Planner/PM: write M9 and the `O_NOFOLLOW`/sibling-file rules into P03, P04 and P11; add the asar check to P13 and the origin note to `SYSTEM_ARCHITECTURE.md`.
2. Fix L5 (http(s)-only dev URL) with a test; fix L6 so the two vacuous cases do not give false confidence.
3. Split the e2e spec (L8); tidy L7 and L9 when touching those files.
