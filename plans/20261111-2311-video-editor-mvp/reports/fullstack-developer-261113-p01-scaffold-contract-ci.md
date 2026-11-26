## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261113-p01-scaffold-contract-ci.md
- Phase: phase-01-scaffold-shared-contract-ci · Plan: plans/20261111-2311-video-editor-mvp · Status: **completed** for all code; two doc/infra items need the owner (see "Còn lại")
- Tasks (T-009): scaffold + scripts: done · shared kernel (steps 2-7): done · main/preload + AC-039: done · shell/glob/i18n: done · Q3 `registerDroppedFiles`: done in code, doc row NOT written (docs/ is outside OWNED) · CI: done (macOS job disabled by design)
- Typecheck: `npm run typecheck` exit 0 · Tests: `npm run test:unit` exit 0 (14 files, 101 passed, 0 failed); `npm run test:e2e` exit 0 (13 passed) · Lint: `npm run lint` exit 0
- RED evidence: see section "RED evidence"
- Contract: `src/shared/ipc-contract.ts` (v1, 31 channels + 6 events), `ipc-error-codes.ts`, `ipc-schemas.ts`, `project/project-types.ts`, `project/project-schema{,-defs}.ts`

## Đã thay đổi
All paths relative to `/Users/nguyenvanmanh/AI-Workspace/src/OnADate`.

Root config: `package.json` (+`package-lock.json`), `tsconfig.json`, `tsconfig.node.json`, `tsconfig.web.json`, `electron.vite.config.ts`, `vitest.config.mts`, `playwright.config.ts`, `eslint.config.mjs`, `.gitignore`, `.nvmrc` (=24), `.github/workflows/ci-verify.yml`.

Shared (`src/shared`): `ipc-contract.ts`, `ipc-error-codes.ts`, `ipc-schemas.ts`, `app-error.ts`, `time.ts`, `dnd-mime.ts`, `media-url.ts`; `project/{project-types,project-schema,project-schema-defs,project-constraints,timeline-index,fingerprint-key}.ts`.

Main/preload: `src/main/index.ts`; `window/{create-main-window,send-to-renderer}.ts`; `ipc/{ipc-dispatch,ipc-router,register-all-handlers}.ts`; `security/{path-guard,trusted-sender,web-contents-hardening}.ts`; `paths/app-paths.ts`; `logging/logger.ts`; `test-hooks/{main-test-hooks.ts,globals.d.ts}`; `dialog/dialog-ipc.ts` (all `dialog:*`, real); stubs `app/app-ipc.ts project/project-ipc.ts settings/settings-ipc.ts media/media-ipc.ts media/relink-ipc.ts jobs/jobs-ipc.ts subtitle/subtitle-ipc.ts export/export-ipc.ts update/update-ipc.ts`; `media/media-protocol.ts` (stub, spike learnings in header comment); `src/preload/index.ts`.

Renderer: `index.html`, `main.tsx`, `api.ts`; `app/{AppShell.tsx,Toolbar.tsx,Panel.tsx,toolbar-action-types.ts,toolbar-registry.ts,builtin-toolbar-actions.ts,app.css,locales/{vi,en}.json}`; `state/{project-store,playback-store,derived-store}.ts`; `i18n/i18n.ts`; `test-hooks/{register-test-hooks.ts,globals.d.ts}`; `features/inspector/{InspectorPanel.tsx,inspector-section-types.ts,inspector-registry.ts}`; placeholders `features/{project,media-bin,timeline,preview,export,relink,about}/index.tsx`.

Tests: `tests/support/project-builder.ts`; `tests/unit/shared/{time,ipc-contract,project-schema,project-constraints,timeline-index,media-url}.test.ts`; `tests/unit/main/{path-guard,app-paths,logger,ipc-dispatch,trusted-sender}.test.ts`; `tests/unit/renderer/{i18n,registries}.test.ts`, `tests/unit/renderer/state/project-store.test.ts`; `tests/e2e/support/{launch-app.ts,window-api.d.ts}`; `tests/e2e/security/web-preferences.spec.ts`.

Beyond the OWNED list from the brief but listed by the phase file (followed the phase file): `src/renderer/{index.html,main.tsx,api.ts}`, placeholder `src/renderer/features/{project,media-bin,timeline,preview,export,relink,about}/index.tsx` (those directories belong to P03/P04/P05/P06/P07/P08/P13; the owning phase replaces the body), `src/main/dialog/dialog-ipc.ts`, `src/main/media/relink-ipc.ts`.

Dependencies added (all exact-pinned; npm audit --omit=dev: 0 vulnerabilities):
- dependencies: electron 45.3.0, react 19.3.1, react-dom 19.3.1, ajv 8.20.0, ajv-formats 3.0.1, immer 11.2.10
- devDependencies: electron-vite 6.0.0, vite 8.3.8, @vitejs/plugin-react 6.3.0, vitest 5.1.0, @playwright/test 1.65.0, typescript 6.0.3, eslint 10.14.0, @eslint/js 10.0.1, typescript-eslint 8.72.2, eslint-plugin-react-hooks 7.1.1, globals 17.14.0, @types/node 24.19.2, @types/react 19.3.0, @types/react-dom 19.3.0
- NOT added: electron-builder, electron-updater (P13 owns `electron-builder.yml`, updater; `npm run dist` therefore fails until P13), ffmpeg-static (GPL), jsdom (installed then removed, unused).
- Dev-only advisory seen at install: moderate `minimatch` DoS through eslint/typescript-eslint; `npm audit --omit=dev` is clean.

## Đã kiểm chứng
| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | eslint clean (also covers P02's `scripts/**/*.mjs` via node globals in my config) |
| `npm run typecheck` | 0 | node + web tsconfig |
| `npm run test:unit` | 0 | 14 files, 101 passed, 0 failed |
| `npm run test:integration` | 0 | "No test files found, exiting with code 0" (`passWithNoTests`) |
| `npm run test:e2e` | 0 | 13 passed (AC-039 spec) |
| `rm -rf out && npm run build` then `rg -l __betoTest out/` | build 0; rg exit 1 = prints nothing | also `rg -l "__beto(Main)?Test\|__TEST_HOOKS__" out/` prints nothing; the `BETO_TEST_HOOKS=1` build does contain both hooks (main + renderer) |
| `npm run test:golden` | 1 | "Error: No tests found" until a golden spec exists (P09). Same for `test:perf`. Playwright has no `passWithNoTests` config option |
| CI replay in a scratch copy: `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci` → lint → typecheck → test:unit, with `node_modules/electron/dist` deleted | all 0 | proves the ubuntu job needs no Electron binary |
| `electron-vite dev` for 15 s | n/a | main + preload built, dev server up on :5173, app started, `logs/main.log` written. Renderer rendering in dev mode not asserted |
| YAML validity of `ci-verify.yml` | ok | `ruby -ryaml -e 'YAML.load_file(...)'` parses; jobs `verify`, `macos`; `macos.if == false`. No actionlint available, no GitHub run (nothing pushed) |
| Type-safety scan (changed `.ts/.tsx`) | 2 | no CRITICAL left after fix; remaining are `Object.keys` / `{}` false positives, one deliberate `raw as IpcChannels[C]['req']` in `ipc-dispatch.ts` (schema-proven), `as never` in negative tests |
| `git status --short` | n/a | no media/build artefacts listed (`out/`, `node_modules/`, `test-results/`, P02's `tests/fixtures/media/generated/*.mp4` are ignored). Pre-existing ` M` on docs/database/requirements/PROJECT_STATUS.md are not mine |

Behaviour covered:
- Contract: channel/event/error-code sets equal `docs/API_CONTRACT.md` (parsed from the doc) and the keys of `ipcRequestSchemas`.
- Time: round-trip exact for 0..108000 frames @30 and 0..216000 @60; `usToFfmpegTime` is integer-arithmetic, 6 decimals.
- Project schema: float µs, missing/newer `schemaVersion`, aspect/size mismatch, unknown field rejected.
- Constraints: overlap incl. non-adjacent, crossfade overlap == duration, transition > half clip, fade, ref/type, source range, zero length, > 60 min.
- Store: violation → `VALIDATION_ERROR` + unchanged state; 150-step undo/redo; history cap 200; dirty follows saved position; selection dropped when entity disappears.
- Security: path-guard (symlink escape, `..`, NUL, relative), trusted-sender, router validation/INTERNAL without leaking message, `beto-media` URL parsing (rejects `..`, `%2e%2e`, other host/scheme).
- E2E (real Electron, `_electron`): sandbox/isolation/no-node on all windows, only `invoke/on/registerDroppedFiles` exposed, no `require/process/ipcRenderer`, unknown channel and invalid payload → `VALIDATION_ERROR`, `window.open` and navigation blocked, CSP violations fire for inline script and `https:` fetch, dialog stubs register paths, **a real on-disk `File` passes through `registerDroppedFiles` and is allowed by the guard**, env overrides redirect userData/cache, internal channel `dialog:registerDropped` not callable from renderer.

### RED evidence
- `time.test.ts`: `Error: Cannot find package '@shared/time'` before `time.ts` → 8 passed after.
- `ipc-contract.test.ts` (`test_ipcContract_channel_names_match_api_contract_doc`): `Cannot find package '@shared/ipc-contract'` → 3 passed.
- `project-schema.test.ts`: `Cannot find module '../../support/project-builder'` → 8 passed. Honest note: `project-schema*.ts` were drafted before this test (RED was on the missing builder). Teeth proven by mutation: `integer` → `number` made `test_projectSchema_float_time_field_rejected` fail, restored.
- `project-constraints.test.ts`, `timeline-index.test.ts`, `project-store.test.ts`, `media-url`, `path-guard`, `app-paths`, `logger`, `ipc-dispatch`: each failed with "Cannot find module/package" before its implementation → pass after.
- AC-039 e2e: `npm run test:e2e -- tests/e2e/security/web-preferences.spec.ts` exit 1 before step 8 (`Build failed with 1 error`, no `src/main/index.ts`) → 13 passed after.
- Mutation checks: disabling `setWindowOpenHandler` deny and `will-navigate` block made `test_window_open_and_navigation_are_blocked` fail (restored); `t()` returning `''` for a missing key made `test_i18n_missing_key_returns_key` fail (restored).
- Honest gap: renderer shell (step 10: `i18n`, registries, `Toolbar`, `InspectorPanel`) and the main/preload code were written before their unit tests; for these RED was proven by mutation, not by a failing run before the code. The e2e spec was RED first.

## Chưa kiểm chứng
- `macos` CI job never ran (`if: false`); `npm run fixtures:gen`, `ffmpeg:build`, `ffmpeg:check-license` aliases not run (P02 in flight); `npm run dist` / `verify:dist` not run (electron-builder not installed, `scripts/release/` is P13).
- No GitHub Actions run of `verify`; only the local replay above.
- Real Finder drag-and-drop gesture (only `<input type=file>` files with real paths were exercised through `registerDroppedFiles`).
- `derived-store.ts` (`refreshDerived`, `useDerived`, `job:done` listener) has no test: it needs a main-side `media:getDerived` (P04). Typechecked and linted only.
- Visual rendering of the shell (no screenshot taken); WebGL/`beto-media` Range behaviour (stub answers 501; P04).
- `npm run dev` renderer under the relaxed dev CSP not asserted.
- macOS 13 and M1 8 GB not tested.

## Còn lại
1. **`docs/API_CONTRACT.md` update (outside OWNED, needs the doc owner).** Proposed diff; `test_ipcContract_channel_names_match_api_contract_doc` passes both before and after because it allows exactly `dialog:registerDropped` to be absent from the doc:
```diff
 | `dialog:pickFolder` | — | `{ path: string \| null }` | — |
+| `dialog:registerDropped` (internal, preload only; not callable through `window.api.invoke`) | `{ paths: string[] }` | `{ paths: string[] }` (only existing regular files are registered) | — |
@@ Conventions / Transport
+`window.api` also exposes `registerDroppedFiles(files: File[]): Promise<Result<{ paths: string[] }>>`: the preload resolves each File with `webUtils.getPathForFile` and calls `dialog:registerDropped`.
@@ Changelog
+| 2026-11-13 | 1 (frozen) | Freeze at P01. Added `registerDroppedFiles` + internal channel `dialog:registerDropped` (Q3, owner-approved 2026-11-12). |
```
   Plan step 11 and "PM ghi ngày freeze vào Changelog" depend on this; I did not touch `docs/`.
2. Other phases may replace the placeholder `features/*/index.tsx`, the stub `*-ipc.ts` and `media-protocol.ts`.
3. P13 must add `electron-builder`/`electron-updater` and `electron-builder.yml` before `npm run dist` works.
4. P09/P14 must add golden/perf specs; until then `test:golden` and `test:perf` exit 1 ("No tests found").
5. Enable the `macos` CI job after P00 step 18 (delete `if: false`).

## Rulings
- Ruling: `vitest.config.mts` (not `.ts`) · because the package is CommonJS (needed so electron-vite emits a CJS sandboxed preload) and Vitest warned "ESM syntax in CJS package" for `.ts` · cost if wrong: rename file, adjust tsconfig/eslint glob.
- Ruling: `playwright test --project=e2e` (with `=`), same for golden/perf, instead of `--project e2e` · because `--project` is variadic: `npm run test:e2e -- tests/e2e/...` (the phase's own step 9 command) was parsed as a second project name and failed "Project(s) ... not found" · cost if wrong: none functionally, the script text differs by one character from the phase.
- Ruling: `dialog:registerDropped` is callable only from preload; `window.api.invoke('dialog:registerDropped')` returns `VALIDATION_ERROR` · because any renderer-supplied path would otherwise bypass the path guard entirely (security) · cost if wrong: none (the Q3 API `registerDroppedFiles` is unchanged).
- Ruling: unregistered channels answer `INTERNAL` "not implemented yet" (typed `Result`, never a rejected promise) · because stubs must not fake data and `ipcMain.invoke` on a missing handler throws · cost if wrong: a phase forgetting to register its channel gets a clear error instead of silence.
- Ruling: `tsconfig.node.json` includes the DOM lib · because Playwright `page.evaluate` callbacks in `tests/e2e` reference `window`/`document`; main code using DOM globals would still fail at runtime · cost if wrong: add a separate e2e tsconfig, outside the exact `typecheck` script.
- Ruling: `fingerprintKey = sha256("<sizeBytes>:<headTailSha256>")` in `src/shared/project/fingerprint-key.ts` · because INDEX_STRATEGY says `sha256(sizeBytes + headTailSha256)` without a separator · cost if wrong: P04 cache folder names change; P04 must import this function, not re-implement.
- Ruling: audio list of `activeItemsAt` = audio-track clips plus video-track clips with `audioEnabled` and `probe.hasAudio`, minus muted tracks · because FR-021/ADR-004 leave this open · cost if wrong: P07/P11 adjust one filter in `timeline-index.ts`.
- Ruling: hidden video/text/subtitle tracks are excluded from `activeItemsAt` · because a hidden track must not render in preview · cost if wrong: one filter.
- Ruling: constraint `ZERO_LENGTH` for `sourceIn == sourceOut`, text duration ≤ 0, cue end ≤ start; `SOURCE_RANGE_INVALID` for `in < 0`, `in > out`, `out > asset duration`; `fadeToBlack/fadeFromBlack` longer than the clip → `TRANSITION_TOO_LONG` · because the doc lists the rules but not which code each maps to · cost if wrong: remap codes in `project-constraints.ts`, tests name the codes.
- Ruling: project dialog filters use extension `json` · because the project extension (`.vproj.json`) was "brand pending" in DATABASE_DESIGN · cost if wrong: P03 changes two filter lines.
- Ruling: store checks constraints only (no Ajv in the renderer) · because main already validated on open and the renderer bundle stays Ajv-free (verified: 0 `ajv` hits in `out/renderer`) · cost if wrong: add a schema check in `apply`.
- Ruling: renderer CSP is strict in the built `index.html` (`style-src 'self'`, no inline) and only the dev server plugin relaxes `script-src`/`connect-src` · because React sets styles via CSSOM; e2e proves inline script is blocked and the app still renders · cost if wrong: a feature using `<style>`/inline attributes must move to CSS files.
- Ruling: ESLint config adds node globals for `scripts/**/*.{js,mjs}` · because `npm run lint` (`eslint .`) failed on P02's `.mjs` files with `'process' is not defined` · cost if wrong: none, P02 files untouched.
- Ruling: `.nvmrc` = `24`, CI uses `ELECTRON_SKIP_BINARY_DOWNLOAD=1` on ubuntu · because Electron's Node is 24 and unit/lint need no binary (replayed locally) · cost if wrong: remove the env var.
- Ruling: added two dependency-free internals not in the phase list: `src/shared/project/fingerprint-key.ts`, `src/main/security/trusted-sender.ts`, `src/main/security/web-contents-hardening.ts`, `src/renderer/app/{Panel.tsx,builtin-toolbar-actions.ts,toolbar-registry.ts}`, `features/inspector/inspector-registry.ts` · because they keep files < 200 lines and make the glob plumbing unit-testable · cost if wrong: delete/merge.

## Notes for later phases
- `tests/e2e/support/launch-app.ts` exports `launchApp`, `stubDialog` (contract) plus `closeApp` (removes the temp dirs) and `callMainHook`. It deletes `ELECTRON_RUN_AS_NODE` (spike learning).
- Test hooks registered now: main `appPaths`, `allowPath`, `isAllowedPath`; renderer `getProjectState`, `loadProject`, `getPlaybackState`.
- Plug points: `features/*/toolbar-actions.ts` (default `ToolbarAction[]`), `features/*/inspector-section.tsx` (default `InspectorSection`), `features/*/locales/{vi,en}.json` (keys namespaced per feature; a duplicate key throws at load; vi/en key parity is tested).
- `beto-media` privileges are registered now (`standard, secure, supportFetchAPI, stream, corsEnabled`); the handler returns 501. Spike items for P04 (manual 206 Range, same-origin or CORS for `texImage2D`) are in the header of `src/main/media/media-protocol.ts`.
- Renderer bundle is not minified by electron-vite defaults (≈600 kB, mostly React); revisit in P13/P14.

## Câu hỏi chưa giải quyết
1. Ai cập nhật `docs/API_CONTRACT.md` (hàng `dialog:registerDropped`, mô tả `registerDroppedFiles`, dòng Changelog freeze 2026-11-13)? Khuyến nghị: PM/doc owner áp dụng diff ở mục "Còn lại" ngay, rồi ghi ngày freeze; test contract vẫn xanh trước và sau. Hệ quả nếu chọn sai: tài liệu và code lệch nhau, phase sau đọc doc sẽ không thấy kênh nội bộ; nếu để lâu thì "freeze" chưa được ghi chính thức. Độ tin cậy: cao.
2. `texImage2D(video)` cần cùng origin hoặc CORS, mà renderer chạy từ `file://`. Chọn A (giữ trang `file://`, trả `Access-Control-Allow-Origin` từ `beto-media` + `crossorigin="anonymous"`) hay B (phục vụ cả trang từ scheme `beto-media`)? Khuyến nghị: A, P04/P07 xác minh bằng upload WebGL thật; scheme đã có `corsEnabled: true`. Hệ quả nếu chọn sai: nếu A không qua được WebGL taint thì phải đổi sang B, tức là sửa `create-main-window.ts` và CSP (P01 files) sau freeze. Độ tin cậy: trung bình.
3. Nên bật `minify` cho renderer trong `electron.vite.config.ts` ngay bây giờ (bundle ~600 kB chưa nén)? Khuyến nghị: để P13 quyết cùng cấu hình đóng gói, vì đo hiệu năng khởi động chưa cần. Hệ quả nếu chọn sai: chỉ là kích thước/ thời gian tải bản phát hành, sửa một dòng. Độ tin cậy: cao.
4. `test:golden` và `test:perf` thoát mã 1 khi chưa có spec (Playwright không có `passWithNoTests` trong config). Chấp nhận đến P09, hay đổi script thêm cờ `--pass-with-no-tests`? Khuyến nghị: chấp nhận (không ai gọi chúng trước P09; CI không chạy). Hệ quả nếu chọn sai: một job CI tương lai gọi chúng sớm sẽ đỏ giả. Độ tin cậy: trung bình.

---

## Fix round 1 (code-review findings, 2026-11-13)
Source: `code-reviewer-261113-p01-scaffold-contract-ci.md`. All edits inside OWNED; `scripts/**`, `vendor/**`, `ffmpeg-build.yml`, docs, plan files untouched. No git.

### Đã thay đổi
| Finding | Change |
|---|---|
| H1 dangling symlink | `src/main/security/path-guard.ts`: `canonicalPath()` now walks component by component with `lstat` + `readlink` (cap 40 hops, loop/error → `null`, fail closed). Missing components are kept as plain names only when the link chain ends in ENOENT. |
| M2 canonical path | `path-guard.ts` adds `resolveAllowed(p): string \| null` and `canonicalPath`; `allowPath`/`allowDirectory` return the canonical path; `isAllowedPath` is a thin wrapper. `dialog-ipc.ts` hands back and registers canonical paths; `dialog:registerDropped` canonicalises, `stat`s and registers that same string. |
| M1 renderer URL | New `src/main/window/renderer-url.ts` (pure `resolveRendererDevUrl(isPackaged, env)`) and `renderer-dev-url.ts` (`rendererDevUrl()`); `create-main-window.ts` uses it for both the loader and `trustedOrigins()`. |
| M3 hook gate | New `tests/support/assert-no-test-hooks.ts` (Node, no rg/grep; exits 1 on a leak, 2 if `out/` is missing). npm `check:test-hooks`; `dist` now runs it after `electron-vite build`; CI `verify` runs `npm run build` + `npm run check:test-hooks`. |
| M4 e2e CI | `ci-verify.yml`: new `e2e` job (`macos-15`, `needs: verify`, `npm ci` + `npm run test:e2e`), enabled. FFmpeg job renamed `integration`, still `if: false` with the P00 step 18 comment. |
| test:scripts | `package.json`: `"test:scripts": "node --test 'scripts/**/*.test.mjs'"`; added to `verify`. All 33 script tests are binary-free (checked: no `vendor/ffmpeg` use), no env guard needed. |
| M5 | `ipc-dispatch.test.ts`: full valid `export:start` payload (`makeProject()`), good `Uint8Array` accepted, `[1,2,3]` rejected, error details name `/rasters/0/png`. |
| M6 | `ipc-contract.test.ts`: `APPROVED_ADDITIONS_NOT_YET_IN_DOC` removed; new `test_ipcContract_dialog_registerDropped_is_documented` and `test_ipcContract_retryable_codes_match_api_contract_doc` (parses the 3rd column, one flag per code). |
| M7 | `media-url.ts`: decoded segments containing `/` or `\`, `.`/`..`, empty segments (`//`) and a root-only URL are rejected. |
| LOW | `time.ts`: non-finite input throws `RangeError` in every function, `-0` normalised. `preload/index.ts`: `Array.isArray` guard returns `VALIDATION_ERROR`. `trusted-sender.ts`: compares the normalised `new URL(url).href` (a real hole: `renderer/../../x` passed the prefix check). `timeline-index.test.ts`: wall-clock 50 ms test replaced by a read-counting test (1994 reads vs bound 8000; quadratic would be ≥ 40000). |
| Found while replaying CI | `app-paths.ts` and the new renderer-url module imported `electron` at top level; electron 45's `index.js` tries to download the binary on import, so unit tests were not hermetic (they only passed on CI-sim because the download succeeded). Split into electron-free `paths/app-paths-resolve.ts` + `window/renderer-url.ts`; unit tests import those. |
| M8 | **Deferred to P04, not changed** (`derived-store.ts`: only `CACHE_MISS` should mean "empty", wrap `toMediaUrl`, prune `known`, add a test with a stubbed `api`). |

Test files added/changed: `tests/unit/main/{path-guard,renderer-url,trusted-sender,ipc-dispatch,assert-no-test-hooks,app-paths}.test.ts`, `tests/unit/shared/{media-url,time,ipc-contract,timeline-index}.test.ts`, `tests/e2e/security/web-preferences.spec.ts`. Config: `package.json`, `tsconfig.web.json` (excludes the Node-only gate script), `ci-verify.yml`.

### Đã kiểm chứng
| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | node + web |
| `npm run test:unit` | 0 | 16 files, 123 passed, 0 failed |
| `npm run test:scripts` | 0 | 33 tests, 33 pass |
| `npm run test:e2e` | 0 | 14 passed |
| `rm -rf out && npm run build` | 0 | `rg -l "__beto(Main)?Test\|__TEST_HOOKS__" out/` prints nothing (rg exit 1); `check:test-hooks` exit 0 |
| `ci-verify.yml` parse | ok | Ruby YAML load: jobs `verify` (ubuntu), `e2e` (macos-15, no `if`), `integration` (`if: false`) |
| CI `verify` replay in a scratch copy: `ELECTRON_SKIP_BINARY_DOWNLOAD=1 npm ci` → lint → typecheck → test:unit → test:scripts → build → check:test-hooks, with `node_modules/electron/index.js` replaced by `throw` | all 0 | proves the ubuntu job needs no Electron binary and unit tests never import electron |
| `check:test-hooks` on a `BETO_TEST_HOOKS=1` build / missing `out/` | 1 / 2 | lists `out/main/index.js` and the renderer chunk / "no build output" |

RED → GREEN per finding (RED = failing run before the fix, from one unit run: 11 failed, 104 passed, plus 2 failed files):
- H1: `test_pathGuard_dangling_symlink_pointing_outside_is_rejected`, `..._dangling_symlink_to_missing_directory_then_child_is_rejected`, `..._symlink_loop_fails_closed` red → green (the "dangling link staying inside the allowed dir stays allowed" case was green before and after).
- M2: `test_pathGuard_resolveAllowed_returns_canonical_path_so_callers_use_what_was_checked`, `test_pathGuard_allowPath_returns_canonical_path` red → green; e2e `test_dialog_openMedia_registers_chosen_paths_with_path_guard` now expects the canonical `/private/tmp/...` path and passes.
- M1: `tests/unit/main/renderer-url.test.ts` failed (module missing) → 3 passed.
- M3: `assert-no-test-hooks.test.ts` failed (module missing) → 5 passed; gate verified on clean, test and missing builds (exit 0 / 1 / 2).
- M5: mutation, not red-first (test already passed on the old payload shape only vacuously): replacing the `instanceof` keyword by `{}` in `ipc-schemas.ts` makes the new test fail; restored.
- M6: `retryable` test passes on the current code (it pins an already-true property); stale allowance removed, so deleting the doc row now fails the test.
- M7: `test_mediaUrl_fromMediaUrl_encoded_slash_or_backslash_in_segment_throws`, `..._empty_segment_double_slash_throws`, `..._root_only_throws` red → green.
- LOW time: `test_time_non_finite_input_throws_instead_of_producing_garbage`, `test_time_negative_zero_is_normalised_to_positive_zero` red → green. trusted-sender `..` test red → green. Preload guard: with the `Array.isArray` line removed the e2e `test_preload_registerDroppedFiles_non_array_returns_VALIDATION_ERROR_instead_of_throwing` fails; restored → passes.
- electron-import hermeticity: in the scratch copy with `electron/index.js` throwing, `test:unit` was red (`app-paths.test.ts`, `renderer-url.test.ts` failed) → green after the split (123 passed).

### Chưa kiểm chứng
- The workflow has not run on GitHub; the `e2e` job on `macos-15` and the ubuntu `verify` job are validated only by YAML parse and the local replay (ubuntu itself not exercised, local replay ran on macOS).
- The CI YAML uses no `grep`/`rg`: the hook gate is the Node script, so the "which tool" question does not arise.
- `readlink`/`lstat` behaviour on Linux paths is covered by the same unit tests, but they were only run on macOS.
- M8 behaviour (deferred), the real Finder drag gesture, and the untrusted-sender branch of `ipc-router.ts` (only the pure `isTrustedUrl` is tested) are still unverified.
- `O_NOFOLLOW` opening of files by later handlers (reviewer M2 follow-up) is not implemented; it belongs to the code that opens files (P03/P04/P11).

### Còn lại
- **Deferred LOWs (not done, per instruction):** move playback tests to `playback-store.test.ts`; `it.each` name interpolation in `media-url.test.ts`; rename e2e test "…without_reaching_main" or spy on `ipcMain`; untrusted-sender e2e; PascalCase component file names vs kebab-case rule; actions pinned by tag not SHA; `.gitignore` is `vendor/ffmpeg/` not `vendor/`; DOM lib in `tsconfig.node.json`; `project-constraints.ts` per-clip array copy; unused `clear()`/path revoke on project close; write the fingerprint separator into `database/INDEX_STRATEGY.md` (docs, not mine).
- **M8** to P04.
- Record in the P03/P04/P11 phase files that handlers must use `resolveAllowed()`'s return value (and open with `O_NOFOLLOW`): plan files are read-only for me, so this needs the planner/PM.
- Dispatch `security-auditor` on path guard, dialog/registerDropped and the `beto-media` scheme before P04 serves files (reviewer handoff).
- Unit-tested modules must stay electron-free: any new module a unit test imports must not import `electron` at top level (electron 45 downloads the binary on import).

---

## Fix round 2 (security audit S-01, S-02, S-03, S-07, S-08, L1, L3)

### Đã thay đổi
- **S-01 (HIGH) renderer no longer on `file://`.** Packaged renderer is served from the privileged scheme `app://beto` (standard, secure, supportFetchAPI). New files: `src/main/security/app-origin.ts` (exact-origin check: protocol `app:`, host `beto`, no port/credentials), `src/main/window/app-file-resolver.ts` (electron-free; plain segments only, canonical target must stay inside the canonical renderer dir so symlinks out are refused, regular files only, extension MIME allow-list, no `octet-stream` fallback), `src/main/window/app-protocol.ts` (`protocol.handle('app')`, GET/HEAD only, `nosniff`, 404 for everything refused). `create-main-window.ts` loads `app://beto/index.html` (dev server URL only when unpackaged). `trusted-sender.ts` now trusts exactly `app://beto` plus the dev origin; `file:` is never trusted. Both schemes are declared in ONE `registerSchemesAsPrivileged` call in `index.ts` (`media-protocol.ts` exposes `mediaSchemeRegistration()`).
- **S-02 `missing/..` bypass.** `path-guard.ts`: when the rest of a path does not exist and still contains `..` (can only come from a symlink target), `canonicalPath` returns null (fail closed). `allowWrite` on such a path throws.
- **S-03 grants split by mode.** `path-guard.ts` API: `allowRead` (one file), `allowWrite` (one exact file), `allowReadDirectory` (recursive, read), `allowAppDirectory` (read-only, survives `clearGrants`), `resolveAllowed(p, 'read'|'write')`, `clearGrants()`. Old `allowPath`/`allowDirectory`/`isAllowedPath` removed. `dialog-ipc.ts`: openMedia/drop → read grant only for `MEDIA_EXTENSIONS`; openProject → read, `.json` only; saveProject/saveExport → write grant for that exact file with extension forced (`allowed-extensions.ts`); pickFolder → recursive read. userData is NOT granted; only `proxies`/`thumbs`/`waveforms` are app read dirs. autosave and export-tmp are main-owned and need no renderer grant. `clearGrants()` runs on main window `closed`.
- **S-07 sender check.** `security/ipc-sender.ts` `isTrustedIpcSender({url, isMainFrame, isMainWindowContents})`; `ipc-router.ts` requires `senderFrame.parent === null`, `event.sender` equal to the main window's webContents (`window/main-window.ts`) and a trusted URL. `web-contents-hardening.ts` also denies `will-frame-navigate` (uses `event.url`).
- **S-08.** Boolean `isAllowedPath` gone; test hook is now `resolveAllowed(path, mode)`. `media-protocol.ts` header rewritten as the P04 requirement list (S-04: canonical path, `O_NOFOLLOW`+fstat, Range 206/416, MIME allow-list, exact CORS origin `app://beto`, abort, scheme flags, tests to add). `project-ipc.ts` stub comment tells P03 to call `clearGrants()` on project close.
- **L1.** `ci-verify.yml`: `test:scripts` moved from `verify` to its own ubuntu job `scripts`. **L3:** covered by the path-guard comment and the `missing_then_dotdot` test.
- No change to the IPC contract (channels, schemas, `window.api` surface). `index.html` CSP unchanged (`'self'` now means `app://beto`).

### Đã kiểm chứng
| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | node + web projects clean |
| `npm run test:unit` | 0 | 19 files, 148 passed |
| `npm run test:scripts` | 0 | 58 passed (see note) |
| `npm run test:e2e` | 0 | 18 passed |
| `rm -rf out && npm run build` (run last) | 0 | production build |
| `npm run check:test-hooks` | 0 | "no test hooks in …/out" |
| `ci-verify.yml` parse (Ruby YAML) | ok | jobs: verify, scripts, e2e, integration (`if: false`) |
| type-safety scan on 14 changed files | - | 1 LOW (existing `ErrnoException` cast) |

Note: the first `test:scripts` run failed 2 tests (`build-ffmpeg-lgpl.test.mjs`, "syntax error near unexpected token" in `build-ffmpeg-lgpl.sh` line 83). Those files are P02-owned and were being edited at that moment (mtime 22:24); `bash -n` passed seconds later and the re-run gave 58/58. Not mine, not touched.

RED → GREEN:
- RED before any fix: unit 20 failed / 107 passed; e2e 7 failed / 11 passed (`/tmp/red2-e2e.txt`). GREEN: unit 148/148, e2e 18/18 (`/tmp/final2/e2e.txt`).
- Audit probe `real-app-probe.mjs` (unchanged, real app): RED `href file:///…/out/renderer/index.html`, `fetch(file:///etc/hosts)` = "read 213 bytes", repo `package.json` "read 2041 bytes". GREEN `href app://beto/index.html`, both fetches "blocked Failed to fetch". Output: `<scratchpad>/fix2/probe-app-RED.txt` and `probe-app-GREEN.txt`.
- Audit probe `pg.mts` (adapted copy `<scratchpad>/fix2/pg-adapted.mts` to the new API and `.ts` imports): RED `L -> missing/../evil/secret.txt` resolved and read "SECRET", write wrote "PWNED" outside. GREEN both `null`; control `null`; all `file://` URLs untrusted. Case/NFD variants and FIFO still resolve: case is APFS behaviour, FIFO is a P04 item (S-04 list: fstat isFile).
- Named tests: `test_pathGuard_symlink_target_with_missing_then_dotdot_is_rejected`, `test_rendererOrigin_is_app_scheme_not_file`, `test_rendererOrigin_fetch_file_url_outside_app_is_blocked`, `test_rendererOrigin_app_protocol_serves_only_the_renderer_dir`, `test_ipc_from_a_second_window_with_trusted_url_is_rejected_as_not_main_window`, plus the resolver, trusted-sender, ipc-sender and allowed-extensions unit files.
- One test I wrote was wrong (expected `allowWrite` to return on an unresolvable path; it throws). Fixed the test to expect the throw (stricter).

### Chưa kiểm chứng
- GitHub Actions has not run the new `scripts` job (YAML parse only). The ubuntu CI replay in `ci-sim/` was not repeated this round.
- Packaged `.app` (electron-builder) not built or run: `app://` serving was tested only from `out/` in unpackaged Electron. `__dirname/../renderer` inside an asar is unverified.
- Dev-server mode (`npm run dev`) not exercised after the origin change.
- Playback/media over `beto-media` still a stub; its CORS and Range rules are requirements, not tests.
- Real Finder drag gesture and a real macOS save dialog extension behaviour are untested (dialog stubbed).
- Linux/Windows path behaviour of the guard (only macOS run).

### Còn lại
- P03 must call `clearGrants()` on project close (no close channel in IPC v1) and grant a project's media with `allowRead` on open; P04 must implement the S-04 list in `media-protocol.ts`. Plan files are read-only for me, so the planner/PM must add these to the phase files.
- `main-window.ts` holds a single main-window reference; a second app window would need an explicit allow-list.
- Audit items outside this round (S-04 media handler, S-05/S-06 if any) are untouched.

### Câu hỏi chưa chốt
1. Should the project file extension be `.json` only, or a dedicated `.beto.json`? (`PROJECT_EXTENSIONS` is `['json']`; DATABASE_DESIGN leaves it open.) Khuyến nghị: keep `.json` until the DB design fixes it, change one constant after. Hệ quả nếu chọn sai: users could open any `.json` as a project (rejected by schema validation, so only UX harm) or a dedicated extension could hide valid files in the dialog. Độ tin cậy: 70%.
2. Should the media extension list (`mp4, mov, m4v, mp3, m4a, aac, wav`) be widened (e.g. `mkv`, `webm`)? Khuyến nghị: keep the list matching the P00 spike's supported formats. Hệ quả nếu chọn sai: supported files rejected by dialog and drop (visible, one-line fix) or unsupported containers reach FFmpeg. Độ tin cậy: 60%.
3. Is clearing grants only on window close acceptable until P03 wires project close? Khuyến nghị: yes. Hệ quả nếu chọn sai: grants from a closed project stay valid until the window closes (read of previously picked files only). Độ tin cậy: 75%.

---

## Fix round 3 (re-review 2 LOWs L5-L9 + re-audit N-01)

### Đã thay đổi
- **N-01.** New `src/main/dialog/save-target.ts` (electron-free) `checkSaveTarget(panelPath, ext, {isInput})`. `dialog-ipc.ts` runs every save/export result through it before `allowWrite`:
  - If `ensureExtension` changed the name and the extended path already exists (lstat, dangling symlink counts), no grant and `fail('EXPORT_OUTPUT_EXISTS', ..., {reason: 'exists'})`.
  - saveExport only: a target equal to an exact read grant (`isReadInput`, new in `path-guard.ts`; true only for exact read grants that are not write-granted, so a relink folder or a re-export to the same output is not blocked) gets `EXPORT_OUTPUT_EXISTS` with `{reason: 'is-input'}`.
  - Unresolvable target: `IO_PERMISSION_DENIED`. No new error codes.
- **L5.** `trusted-sender.ts`: a dev URL is trusted only when both it and the page are `http:`/`https:` with a host; `file:`/`data:`/`blob:`/`about:`/`ftp:` dev URLs trust nothing (their origin is the opaque `"null"`).
- **L6.** `app-file-resolver.ts` exports `segmentsFromPathname(pathname)`; the two vacuous end-to-end `..` cases (the URL parser collapses them, and the inside-dir check catches the rest) are replaced by 9 direct cases, one per rule. The old end-to-end cases remain as a weaker "never serves outside the renderer dir" check.
- **L7.** MIME lookup uses `path.extname` (no `includes('.')` hack); `.map` removed from the MIME table; any requested segment or canonical basename starting with `.` is refused (also a visible symlink to a dotfile).
- **L8.** `web-preferences.spec.ts` 208 → 150 lines; origin/second-window tests moved to `renderer-origin.spec.ts` (66); new `save-dialog-grants.spec.ts` (85).
- **L9.** The frozen contract has no field for skipped files (`res: {paths}`) and `IpcEvents` has no toast-like event, so files dropped for their extension or type are only logged (`log.warn`: channel, count, extensions; never names). Contract untouched.

### Đã kiểm chứng
| Command | Exit | Result |
|---|---|---|
| `npm run lint` | 0 | clean |
| `npm run typecheck` | 0 | clean |
| `npm run test:unit` | 0 | 20 files, 170 passed |
| `npm run test:e2e` | 0 | 25 passed |
| `npm run test:scripts` | 0 | 89 passed (more tests than last round: P02 files grew) |
| `rm -rf out && npm run build` (last) | 0 | production build |
| `npm run check:test-hooks` | 0 | "no test hooks in …/out"; `rg -l "__betoTest\|__betoMainTest\|__TEST_HOOKS__" out` prints nothing (exit 1) |
| type-safety scan, 5 changed src files | - | dialog-ipc 0 findings; 1 existing LOW (`ErrnoException` cast) |

RED → GREEN:
- Unit RED before code: `save-target.test.ts` (module missing), `test_pathGuard_isReadInput_...` (`isReadInput is not a function`), `test_trustedSender_dev_url_with_opaque_origin_scheme_is_never_trusted_L5` (true, expected false), 9 `segmentsFromPathname` cases + plain-pathnames test (function missing), dotfile and `.map` tests (resolver returned a file). GREEN: 170/170.
- E2E RED (`/tmp/red3-e2e.txt`): 3 failed / 22 passed: `saveExport_appended_extension_hitting_existing_file`, `saveExport_target_equal_to_read_granted_input`, `saveProject_appended_extension_hitting_existing_file`. GREEN: 25/25 (`/tmp/final3/e2e.txt`).
- L6 mutation check: deleting `segment === '..' ||` from the resolver makes 3 tests fail (dot-dot, percent-encoded, mixed-case); restored, 27/27 pass. Output: `<scratchpad>/fix3/mutation-dotdot.txt`.
- Regression pins that pass on old and new code on purpose: `saveExport_new_name_gets_extension_and_exact_write_grant`, `saveExport_panel_confirmed_existing_name_with_extension_is_granted`, `saveProject_may_overwrite_the_project_that_was_opened`, `openMedia_drops_files_with_other_extensions`, `mime_comes_from_the_last_extension_only`.

### Chưa kiểm chứng
- The `log.warn` of L9 is not asserted by any test (the logger writes to a file under the app's logs dir; behaviour only checked indirectly through the filtered return value).
- Real macOS save panel behaviour (the Replace prompt on the typed name) is simulated by stubbing `dialog.showSaveDialog`.
- The dev-server path (`http:` origin) is covered by unit tests only, not by running `npm run dev`.
- Earlier gaps stand: GitHub Actions never ran, no packaged `.app` run.

### Còn lại
- saveProject does not reject a target equal to a read-granted file: the opened project is read-granted and saving back to it is the normal flow (ruling below). If P03 grants project media with `allowRead` it relies on the `.json` forced extension to keep media and project paths disjoint.
- P03/P11 should still enforce `overwrite`/input rules in `project:save` and `export:start` themselves; the dialog check is the first layer only. Plan files are read-only for me.
- Ruling: input-collision check applies to `dialog:saveExport` only · because the opened project file holds a read grant and re-saving it must work · cost if wrong: a project save could overwrite an exact read-granted `.json` that is not the opened project (e.g. an imported subtitle `.json`, none exist in v1).
- Ruling: error code `EXPORT_OUTPUT_EXISTS` for both `exists` and `is-input`, also for saveProject · because no other code in the frozen table means "target already there" · cost if wrong: renderer copy says "export" for a project save; distinguish via `details.reason`.
- Project extension stays `.json` as instructed.

### Câu hỏi chưa chốt
1. Should the renderer be told about files skipped for extension (L9), which needs a contract change (`skipped: string[]` in `dialog:openMedia`/`registerDropped` responses)? Khuyến nghị: yes in a contract v1.1 before P03/P05 build the import UI, because silent drops will look like a bug. Hệ quả nếu chọn sai: users drop a `.mkv`, see nothing happen, and file bugs; adding the field later is additive and cheap. Độ tin cậy: 65%.
2. Is `EXPORT_OUTPUT_EXISTS` acceptable for the saveProject collision, or should a project-specific code be added to the API contract? Khuyến nghị: keep it, no new code. Hệ quả nếu chọn sai: only the message wording is off; changing it needs a contract edit that P03 would then rely on. Độ tin cậy: 70%.
