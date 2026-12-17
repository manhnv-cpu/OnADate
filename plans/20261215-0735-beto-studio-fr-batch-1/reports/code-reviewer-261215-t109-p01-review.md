## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner: 22 files, 0 findings; read by hand: no secrets, no `.env`, no tokens)
- Typecheck: pass (`npm run typecheck` rc 0, run by me)
- Lint: pass (`npm run lint` rc 0, run by me)
- Build: not run (out/ is shared; the out-lock was held by another e2e run. `out/main/cli.js` exists and I executed it twice; developer reports `gate:release:unlocked` rc 0)
- Tests: 32/32 run by me (`npm run test:unit -- tests/unit/main/cli` 29/29, `node --test scripts/cli/beto-cli.test.mjs` 3/3). Integration (8) and full unit suite: not run by me (integration builds nothing but needs the lock; full suite known flaky under load per developer)
- Handoffs: security-auditor (NOT blocking P01: fits phase 02 step 10 as planned, with the extra scope list below)
- Plan tasks: 9/9 done (s1-s9), missing: none. Caveat: s9 "no Dock window" was verified by code only; the visual/golden `visibleWindows: 0` check is phase 02

## Scope
- Base..Head: `git diff 830307a` (working tree) + untracked files from `git ls-files --others --exclude-standard`. Base 830307a, branch feat/t109-cli-p01.
- Files reviewed: electron.vite.config.ts, package.json, src/main/media/media-import-service.ts, src/renderer/text-rasterizer/font-registry.ts, src/shared/text-overlay/font-catalog.ts, src/main/cli/* (8 files), scripts/cli/* (2), tests/unit/main/cli/* (6), tests/integration/cli/cli-import.test.ts. All new files are untracked (review-lessons V3): `git add` them before any commit or clean-clone build.
- Track B check: no Track B file touched. All 5 edited/new shared paths are in the Track A ownership row. `font-registry.ts` edit is within Track A (listed) and behaviour-preserving (same 3 ids, same order, `Record<FontId, ...>` makes the file map exhaustive). The CLI only reads Track B files (see M3 for the one coupling).

## Critical
none

## High
none

## Medium
**M1. Temp userData folder is leaked on every run (verified).** `src/main/cli/cli-main.ts:26` `const scratch = mkdtempSync(join(tmpdir(), 'beto-cli-'));` and `:43-44` `rmSync(scratch, { recursive: true, force: true }); app.exit(result.exit);`. After my 2 runs (usage error, missing file) plus the developer's smoke, `$TMPDIR` holds 9 + my 2 empty `beto-cli-XXXXXX` dirs (mtime 23:43 = developer smoke; mine appeared on each of my runs; I removed my 2 with `rmdir`). The dir is empty, so `rmSync` ran and something recreated it (most likely Chromium re-creating userData during `app.exit`; cause not proven). Agents will call the CLI many times: unbounded growth in `/var/folders/.../T`. Fix: remove the dir at the last moment (`process.on('exit', ...)` or `app.on('will-quit')`) and assert in a test that no `beto-cli-*` dir remains after a run; if Chromium still recreates it, point userData at a fixed per-user cache dir that is reused and cleaned by age instead.

**M2. The security property of the launcher and the cli-main glue have no automated test.** `scripts/cli/beto-cli.test.mjs:12-19` only asserts `buildLaunch` returns `[entry, '--', ...argv]` (pure array; T2: it stays green if Electron ignores `--`). `userArgs()` (`cli-main.ts:31-34`, both "Electron keeps/drops `--`" branches), exit codes through the launcher, and scratch cleanup are tested only by the developer's manual smoke. I confirmed by hand: `validate --remote-debugging-port=9222` reaches `parseArgs` as a user option (`Unknown option '--remote-debugging-port'`, rc 2), so the protection works today; nothing keeps it working. Fix: one launcher test (under the out-lock, in the integration or scripts suite) that spawns the real launcher with `--remote-debugging-port=9222 --inspect=0` after the command and asserts exit 2 USAGE, no listener on 9222, and no leftover temp dir (also covers M1).

**M3. Cross-track coupling on `createNewProject` and a cast that hides it.** `src/main/cli/cli-import.ts:7` imports a renderer-folder file into the main bundle; `cli-import.ts:35-37` `settingsAspects().includes(value) ? (value as NewProjectOptions['aspect']) : null`. Today `NewProjectOptions.aspect` is `'16:9' | '9:16'` (`create-new-project.ts:8`) and `createNewProject` computes `vertical = o.aspect === '9:16'` (`:25`). When Track B P03 adds 4:3/1:1/4:5 to the schema, `settingsAspects()` will list them, the cast keeps compiling, and if `createNewProject` is not updated for each, the CLI silently creates a wrong project (the `import --aspect 4:3` path). Fix: add a forward guard test `for (const a of settingsAspects()) expect(createNewProject({name:'x', aspect: a as ..., fps:30}).settings.aspect).toBe(a)` plus a `validateProjectDocument` ok check; it is green now and goes red at the first bad B merge. Also keep the plan's note: if B moves `createNewProject` to `src/shared`, update the import here.

**M4. Capabilities tests are vacuous when an enum is missing (T4).** `tests/unit/main/cli/cli-capabilities.test.ts:36-39` `expect(caps.trackKinds).toEqual(enumOf('Track', 'kind'))` (and asset/transition/effect). Both sides use the same "enum or []" lookup, so if a schema def is renamed both are `[]` and the test passes while `capabilities` tells agents there are no track kinds. Only `aspects` has `length > 0` (`:58`). Fix: assert `length > 0` for each of the four lists and for `presets`, `fonts`.

## Low
- **L1. `--fps` is silently ignored for an existing project** (S1/S3). `cli-import.ts:40-44` returns the loaded project unchanged; `--aspect` on an existing project is a usage error (`:42`) but `--fps 60` is accepted and dropped, because `parseFps` (`cli-args.ts:32-35`) defaults to 30 so the command cannot tell "not passed" from "30". An agent passing `--fps 60` to an existing 30 fps project gets exit 0 and no change. Fix: keep `fps` undefined when not passed and treat it like `--aspect`.
- **L2. Extension check is on the typed path, the write goes to the canonical path.** `cli-import.ts:57` `hasExtension(cmd.project, PROJECT_EXTENSIONS)` vs `:60` `deps.allowWrite(cmd.project)` (canonicalises symlinks) then `saveProjectFile(target, ...)`. A dangling `x.beto.json -> somewhere/other.name` would create a project JSON at the link's target. Same user, so a low-privilege hazard; fix is one more check `hasExtension(target, PROJECT_EXTENSIONS)`.
- **L3. Unresolvable project path with `--aspect` throws.** `readProjectForCli` returns `PROJECT_FILE_NOT_FOUND` for `canonicalPath === null` (`cli-validate.ts:90-91`; symlink loop, NUL byte), `loadOrCreate` treats it as "missing, create it" (`cli-import.ts:45,51-53`), then `deps.allowWrite` throws (`path-guard.ts` `must`). Result: unhandledRejection, exit 1 `INTERNAL` instead of exit 2. Read from code, not run. Fix: try/catch around `allowWrite`, return a usage result.
- **L4. `import` can take a file from the app's derived caches as a source.** `media-import-service.ts` `isDerivedPath` defaults to `() => false` for the CLI (documented at `:27-28`). The app refuses such files. Harmless today (no secret in the caches); the CLI can build the cache dirs from `appPaths()` without the CacheManager singleton if parity is wanted.
- **L5. Failure code guessed from the typed name.** `cli-import.ts:67` `hasExtension(file, MEDIA_EXTENSIONS) ? 'MEDIA_NOT_FOUND' : 'MEDIA_UNSUPPORTED'`; `vetPaths` checks the extension of the canonical target (`vet-media-paths.ts:33`). `a.mp4 -> notes.txt` is reported `MEDIA_NOT_FOUND / no-such-file`. Misleading, not unsafe.
- **L6. Log location ignores `BETO_USER_DATA_DIR`.** `cli-main.ts:25` `join(app.getPath('userData'), 'logs', 'cli')` while the app resolves via `appPaths()` (`app-paths-resolve.ts:30`). With the override set (dev/tests) CLI logs go into the real BETO folder. Also two concurrent CLI runs rotate/append the same `main.log` (logger has no lock; C1/C2 class, 5 MB rotation window only). No path or user text is logged (`log.info('beto-cli done', { exit })` only).
- **L7. `npm run cli` stderr/stdout are not guaranteed pure JSON.** `package.json:31` wraps the launcher in `with-out-lock.mjs`: when the lock is held it prints `[out-lock] waiting for ... held by pid ...` to stderr before the CLI's own JSON line (seen in my run), and the lock is held for the whole CLI run, so parallel agent calls serialise and a dev build blocks them. npm's own `> beto@0.1.0 cli` banner on stdout: not run (the contended run hit the 180 s timeout and I stopped it). See Question 2.
- **L8. `out/main/cli.js` ships in the .app** (`electron-builder.yml:10` `files: [out/**/*, package.json]`). Unreachable as an entry in a packaged asar app, but dead code with a wrong `REPO_ROOT`. Decide in phase 02 (exclude or keep, record in the audit).
- **L9. No startup-switch guard in `cli-main.ts`** while `index.ts:16-24` runs `blockedStartupSwitches` first. Fine while the launcher always inserts `--` and only runs from the repo build; the guard is needed if someone starts `electron out/main/cli.js` directly with switches before `--`. Include in the P02 audit.
- Scanner hits dismissed: `cli-capabilities.ts:54` "Object type" is the `Object.values(...)` call, not a weak type; the `as` casts in tests and `cli-validate.ts:76` (schema just accepted it), `cli-import.ts:36` (see M3), `media-import-service.ts:45` (pre-existing) are not findings on their own.

## Security first pass (answers to the brief)
- **Launcher argv: sound.** `scripts/cli/beto-cli.mjs:15` `[entry, '--', ...argv]`, `spawn(..., { shell: false })` (`:38`), no string concatenation, `ELECTRON_RUN_AS_NODE` dropped (`:19-22`). I ran `validate --remote-debugging-port=9222`: Electron did not consume it, `parseArgs` reported it as an unknown user option, exit 2. A user arg cannot become a Chromium switch because it always sits after `--` (see M2 for the missing automated proof). Env passes through unchanged (same-user trust).
- **Path handling: sound for the claim "reads named inputs, writes the project".** Media goes through `vetMediaPaths` (`cli-import.ts:65`), the app's own function, not a fork (regular file, extension, grant); the project is canonicalised and write-granted once (`:60`); `readRegularFile` uses O_NOFOLLOW; `saveProjectFile` validates, refuses to overwrite a newer schema, writes atomically. Strictly the process also writes a log file under BETO userData and a temp userData (M1); say so in the P02 audit scope. Findings L2, L3, L4 above.
- **Error output:** `validate` drops the JSON parser message (it quotes content), ajv messages carry no data, `failed[].path` echoes only the user's own argument, `uncaughtException/unhandledRejection` print `errorCode()` only (`cli-main.ts:75-76`). No leak found.
- **Temp userData:** mkdtemp is mode 0700, but not cleaned (M1).
- **security-auditor now or later:** later is acceptable. No network, IPC, auth, or new privilege; nothing ships to users from this phase (CLI runs from the repo build). Wait for phase 02 step 10, but extend its scope to: M1 temp dir, L2/L3 path grants, L4, L8, L9, the log location, and the `--` automated test (M2).

## Correctness vs AC and contracts
- A1-1 import = app import: pass. `importMediaFile` is the app's own per-file function (`media-import-service.ts:32`), `importMedia` still passes the cache check (`:52-53`); the integration test compares the saved asset with `importMedia` output except `id` (`cli-import.test.ts:50`).
- A1-2 validate: pass. It does not fork the rules: `migrateToCurrent`, `projectAjv` + `PROJECT_SCHEMA_ID`, `checkProjectConstraints`, `parseJson`, `readRegularFile` are the app's own (`cli-validate.ts:5-11`). It re-sequences the three layers only to get all ajv errors with path/entityId; `cli-validate.test.ts:98-107` asserts ok/not-ok agreement with `checkProjectDocument` on 6 docs. Residual drift risk: if the app's `checkProjectDocument` gains a 4th layer, the CLI will not follow; the agreement test covers only the current shapes.
- A1-4 capabilities: pass; every list read from the app's modules, no literal copies.
- A1-5: pass by construction (no BrowserWindow, `app.dock?.hide()`), visual proof deferred to P02 golden.
- **Exit codes:** 0 ok, 1 invalid content, 2 usage/missing file: confirmed by tests (`cli-validate-command.test.ts`) and by my runs (unknown option rc 2, missing file rc 2 with `{"code":"PROJECT_FILE_NOT_FOUND"}`). Too-large file reports exit 1 (content) by design (`cli-validate.ts:97`). `import` partial failure: project is saved with the successful assets and exit is 1 (report lists both); all failed: exit 1, project untouched.

## Tests
- Not tautological for validate/args/import: exact-object assertions on `{code, entityId, path}`, bytes-unchanged checks after failure (`cli-import.test.ts:92,119`), PARSE_ERROR test asserts file content is not echoed (`cli-validate.test.ts:87`). RED-before-code evidence is in the developer report; I did not rebuild the negative control (not run).
- They use `CURRENT_SCHEMA_VERSION`, no schema-version literal (`cli-validate.test.ts:6,66,102`, `cli-capabilities.test.ts:30`). The only literals are `'9.9.9'`-style fake app versions and `'9:16'`/`'16:9'` aspects in import tests (fine today; Track B widening does not break them).
- Gaps: M2, M3, M4. T1: fixtures in the import integration test share one shape per file kind (video/audio/corrupt/ghost/txt); no symlink, directory, or duplicate-path case exists (L2/L5 are not caught).
- T3: confirm `tests/integration/cli` and `scripts/cli/*.test.mjs` are picked up by `npm run test:integration` and `npm run test:scripts` (developer shows scripts 285 and integration 8 passing, so both pick them up).

## Tech debt
- `cli-import.ts:7` main imports from `src/renderer/features/project` (see M3); target: `src/shared` after both tracks merge (already in the plan's Deferred list).
- Duplicate-import policy: importing the same file twice in two calls appends two assets (no fingerprint dedupe in the CLI); only dedupes within one call (`cli-import.ts:63,70`).

## Declined to judge
- Whether `render` should default `--preset`/`--quality` (developer made both required); FR-001 text is silent. Owner call, phase 02.
- Whether `validate` should also check that the project's asset files exist (the app reports `missingAssetIds` as a non-error at open). Not in AC A1-2; set aside.
- Flaky `tests/unit/main/project/recent-round3.test.ts` N-02 (50 ms threshold) under load: pre-existing, not touched by this diff; I did not run the full suite to reproduce it.
- Docs (`DEVELOPMENT_GUIDELINES.md`, CAPABILITIES): the plan assigns them to docs-manager after phase 02.

## Positive observations
- Reuse over fork: `vetMediaPaths`, `saveProjectFile`, `importMediaFile`, the app's schema/constraint modules; capabilities reads enums and limits from their sources.
- `constraint-field-paths.ts` is one small table keyed by `ConstraintCode` with a per-code test, and the `Exclude<ConstraintCode, ...>` key type makes a new code a compile error.
- `CliResult` makes every command a pure function returning `{exit, out, err}`; `emitCliResult` waits for both pipes to flush before exit.

## Recommended actions
1. Fix M1 (temp dir leak) and add the launcher-level test from M2 in one change; both verified by "no `beto-cli-*` left in `$TMPDIR`" and "no listener on 9222".
2. Add the forward guard test (M3) and the non-empty assertions (M4) before Track B P03 merges.
3. Make `--fps` explicit-or-ignored consistently with `--aspect` (L1); add the canonical-extension check and try/catch (L2, L3).
4. Hand the L-list plus the M1/M2 evidence to the security-auditor at phase 02 step 10.
5. `git add` all new files before the commit that goes to the clean-clone build (V3).

## Questions for the user
1. Nên để `npm run cli` giữ khoá `out/` suốt thời gian chạy CLI không? Khuyến nghị: không; để khoá cho lệnh build, còn đường dùng cho agent Studio là `node scripts/cli/beto-cli.mjs` (không khoá, stderr chỉ có JSON) và ghi rõ trong docs; chỉ `render` cần khoá khi nó đọc `out/` đang bị build ghi đè. Hệ quả nếu chọn sai: nhiều agent Studio gọi song song bị xếp hàng, một lần build của dev chặn mọi lệnh CLI, và dòng `[out-lock] waiting` làm vỡ hợp đồng "stderr là JSON lines". Độ tin cậy: trung bình (thấy dòng khoá trong lần chạy của tôi; chưa đo banner npm trên stdout).
2. `--fps` với project đã tồn tại: báo lỗi usage (như `--aspect`) hay bỏ qua? Khuyến nghị: báo lỗi usage khi người dùng truyền tường minh. Hệ quả nếu chọn sai: agent truyền `--fps 60` vào project 30 fps nhận exit 0 nhưng fps không đổi, render sau đó lệch ý định mà không có tín hiệu. Độ tin cậy: cao (cli-import.ts:40-44, cli-args.ts:32-35).
3. security-auditor cho P01: chờ bước 10 của phase 02 như kế hoạch, hay chạy ngay? Khuyến nghị: chờ, nhưng mở rộng phạm vi như mục "Security first pass". Hệ quả nếu chọn sai: nếu chạy trước thì tốn một lượt audit rồi phải audit lại phần grant/cửa sổ ẩn ở P02; nếu chờ mà bỏ sót danh sách trên thì M1/L2/L3 có thể lọt tới lúc release. Độ tin cậy: trung bình-cao.

---

## Re-review 1 (after fix round 1)

### Verdict
- Critical issues: 0
- Risk: medium (one Medium open: R1, the launcher test still cannot catch the bug it was written for)
- Secret scan: clean (no new files beyond tests/launcher edits; read by hand)
- Typecheck: pass (rc 0, run by me)
- Lint: pass (rc 0, run by me)
- Build: not run (out/ shared; I ran the existing out/main/cli.js only)
- Tests: 37/37 run by me (CLI unit 33/33, `node --test scripts/cli/beto-cli.test.mjs` 4/4). `tests/integration/cli` (13) not re-run by me; PM reports rc 0. `$TMPDIR` has 0 `beto-cli-*` dirs (checked by me after all my runs).
- Handoffs: security-auditor at phase 02 step 10 (unchanged; scope list in the first review, minus M1)
- Plan tasks: 9/9 done, missing: none

### Per item
- **M1 temp dir: fixed, no abuse path found.** `scripts/cli/beto-cli.mjs:44-45` the launcher removes only the folder it just made with `mkdtempSync`; a caller's `BETO_CLI_USER_DATA_DIR` is dropped before spawn (`:26`), and the launcher's own path is a fresh unique name under `tmpdir()`, so a caller cannot point `rmSync` anywhere (`TMPDIR` only moves where the fresh folder is created). `rmSync` does not follow a symlink swapped in later. Spawn error also cleans up (`:48-49`). `cli-main.ts:29-31`: an absolute `BETO_CLI_USER_DATA_DIR` is only used as Electron's userData, never deleted; only a folder cli-main made itself is removed on `exit`. Running `electron out/main/cli.js` directly with that env var set to any absolute path points Chromium state there (same-user trust; Low, add to the P02 audit list). Direct (no launcher) runs still leak (documented best effort). I confirmed 0 leftovers after 2 more runs.
- **M2 launcher test: NOT resolved (new finding R1 below).**
- **M3 aspect guard: ok.** `cli-import-aspects.test.ts:15-25` loops over `settingsAspects()` (non-empty asserted at `:14`), checks the aspect returned, size ratio, and CLI validation. It goes red when the schema gains an aspect `createNewProject` does not handle (it returns 16:9 settings for any non-9:16, `create-new-project.ts:25`). Parsing and the cast are in one exported function, so the guard covers the exact cast.
- **M4: ok.** `cli-capabilities.test.ts:50-55` non-empty for 8 lists.
- **L1 `--fps` optional: acceptable.** `cli-args.ts:10` `fps?: 30 | 60` deviates from the phase 01 "Interfaces" block (`fps: 30 | 60`); phase 02 does not use `import` fields, so no consumer breaks. The explicit-fps-on-existing-project refusal and default 30 for a new project are tested (`cli-import.test.ts:145,156`). Ask `project-manager` to align the phase file text.
- **L3: fixed.** `cli-import.ts:57-58` `canonicalPath(cmd.project) === null` returns usage exit 2 before any grant; it also applies to an existing-project path that cannot resolve (was `PROJECT_FILE_NOT_FOUND` exit 2 via validate; same exit code).
- **L7: fixed in code, stale in comments.** `package.json` `"cli": "node scripts/cli/beto-cli.mjs"` has no lock. See L10.

### New findings
**R1 (Medium, T2): the launcher test stays green when `--` is removed.** Mutant run by me in a throwaway copy outside the repo (launcher with `return [entry, ...argv];` at `scripts/cli/beto-cli.mjs:17`, `out/` and `node_modules` symlinked, own `TMPDIR`), same arguments as `tests/integration/cli/cli-launcher.test.ts:32` (`validate --remote-debugging-port=9222 --inspect=0 x.beto.json`): exit 2; last stderr line `{"code":"USAGE","message":"Unknown option '--remote-debugging-port'..."}` (because Electron leaves the switch in `process.argv` and our `parseArgs` rejects it anyway); stderr also contained `Debugger listening on ws://127.0.0.1:60022/...` and `DevTools listening on ws://127.0.0.1:9222/...` (Electron really opened both ports); no temp folder left. Assertions at `:34-38` (status 2, `lastLine(...).code === 'USAGE'`, message contains the switch, port 9222 not listening before/after the run, no leftover) all hold under the mutant, because the port closes when the process exits and `lastLine` only reads the last line. Fix: assert that every non-empty stderr line is JSON (or that stderr contains neither `DevTools listening` nor `Debugger listening`); under the mutant that assertion fails. A test that probes the port while Electron is alive would need a command that blocks, which none of the three commands does, so the stderr check is the practical one. Remove the two "not listening" assertions or keep them as sanity only.
**L10 (Low, S2): comments contradict the code.** `scripts/cli/beto-cli.mjs:2` "Run it under the out/ lock:" and `:4` "`npm run cli -- capabilities` (same, but waits for the out/ lock and holds it for the whole run)": no longer true after the `package.json` change. Edit both lines.
**L11 (Low): test depends on the environment.** `cli-launcher.test.ts:30` requires port 9222 free; a developer with Chrome remote debugging on 9222 gets a red test unrelated to the code. It also needs a built `out/main/cli.js` (PM ruling: kept in `tests/integration/cli`, phase 02 adds a build step to its gate; I agree, but a missing build fails with `CLI_NOT_BUILT` on `r.status`, not a clear message; add `existsSync` and fail with "run npm run build first").
**L12 (Low): USAGE now starts with a prose line** (`cli-args.ts:15`, `'run: node scripts/cli/beto-cli.mjs <command> (agents call this directly: ...)'`) inside the stdout `usage` array and the plan's usage text; fine for agents, but keep the first line to the usage grammar or move the hint to docs so a parser that expects one command per line does not choke.

### Answers to the PM rulings
- Launcher test kept in `tests/integration/cli` and needing a build: agreed. Not a reason to leave R1 open.
- `parseAspect` cast stays with the guard until Track B merges: agreed; the guard covers it.

### Recommended actions (re-review)
1. Fix R1 (stderr-is-JSON assertion) and prove it red with the same mutant (`return [entry, ...argv];`), then restore.
2. Fix the two stale comment lines (L10); optional L11, L12.
3. Everything else from the first review that was not in fix round 1 (L2, L4, L5, L6, L8, L9) stays deferred to the phase 02 security-auditor scope.

### Questions for the user
1. R1 nên sửa trước khi chốt phase 01 hay để sang phase 02? Khuyến nghị: sửa trước (một assertion, vài phút), vì đây là bằng chứng duy nhất cho bất biến "người dùng không thể chèn cờ Chromium". Hệ quả nếu chọn sai: ai đó xoá `--` trong `buildLaunch` mà không test nào đỏ, `--remote-debugging-port` do agent hay người gõ sẽ mở cổng debug (tôi đã thấy `DevTools listening on ws://127.0.0.1:9222` khi bỏ `--`). Độ tin cậy: cao (đã chạy mutant).

---

## Re-review 2 (after fix round 2)

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (changes are test, comments, USAGE text; read by hand)
- Typecheck: pass (rc 0, run by me)
- Lint: pass (rc 0, run by me)
- Build: not run by me (I used the existing out/ build; PM/dev built it under the lock)
- Tests: 39/39 run by me: CLI unit 33/33, `node --test scripts/cli/beto-cli.test.mjs` 4/4, `tests/integration/cli/cli-launcher.test.ts` 2/2 on the real launcher (under `with-out-lock`). Mutant run: 1 failed, 1 passed (see R1). `cli-import.test.ts` (11) not re-run by me; dev/PM report rc 0.
- Handoffs: security-auditor at phase 02 step 10 (unchanged; scope in the first review minus M1/M2/L3/L7)
- Plan tasks: 9/9 done, missing: none

### Per item
- **R1: fixed, proven by me.** `cli-launcher.test.ts:55-57` now asserts stderr has no `DevTools listening` / `Debugger listening` and every non-empty stderr line parses as JSON. I re-ran the mutant myself in a throwaway copy outside the repo (`/private/tmp/.../scratchpad/mutant3`, `out` and `node_modules` symlinked, only line 17 differs: `return [entry, ...argv];`), `BETO_CLI_TEST_LAUNCHER` pointing at it, `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/cli/cli-launcher.test.ts`: rc 1, `AssertionError: expected 'Debugger listening on ws://127.0.0.1:…' not to contain 'DevTools listening'`, 1 failed | 1 passed. Same command without the env var: rc 0, 2 passed. Copy and symlinks removed; the repo diff stat is unchanged (4 files, +28 -11); `$TMPDIR` has no `beto-cli-*`.
- **`BETO_CLI_TEST_LAUNCHER` hook: acceptable.** `rg` over the repo (excluding `plans/`, `node_modules`) finds it only at `tests/integration/cli/cli-launcher.test.ts:11-12`; no production file (`src/`, `scripts/`, `electron.vite.config.ts`) reads it. When unset, `process.env.BETO_CLI_TEST_LAUNCHER ?? join(REPO, 'scripts/cli/beto-cli.mjs')` is the real launcher, so the test cannot be weakened by the hook; a set value only changes which file the test spawns, and nothing runs it outside the test. Residual (Low, review-lessons C3): a value left exported in a shell makes a later `npm run test:integration` silently test the wrong launcher. Add a `console`-free guard, e.g. `expect(process.env.BETO_CLI_TEST_LAUNCHER === undefined || process.env.CI === undefined)` or make the test title/failure message name the override when it is set.
- **L10: fixed.** `scripts/cli/beto-cli.mjs:2-4` now say run directly, no out/ lock, `npm run cli` is the same launcher.
- **L11: fixed.** `cli-launcher.test.ts:27` throws a clear "out/main/cli.js is missing: run `npm run build`" in `beforeAll`; `:16-25,29` the debug port comes from the OS (`freePort`, listen on 0), so 9222 on a developer machine no longer matters. Tiny race between `server.close` and the launch (another process could take that port); it can only produce a false "listening" red, never a false green.
- **L12: fixed.** `cli-main.ts:53` stdout on a usage error is `{ usage: USAGE.split('\n'), note: USAGE_NOTE }`; `cli-args.ts:14` keeps the prose in `USAGE_NOTE`; the launcher test asserts every `usage` line starts with `beto-cli ` and `note` names the direct command.

### New findings
- None above Low. Low: the "every stderr line is JSON" assertion could go red if a future Chromium/macOS prints an unrelated warning line to stderr on a normal run (not seen in any of my ~6 runs); if that happens, narrow it to the two banner checks plus "the last line is JSON" rather than dropping it.

### Questions for the user
none

---

## Re-review 3 (merge adjustment round, `git diff HEAD` + 4 untracked files; HEAD bafa7b7 on T-110)

### Verdict
- Critical issues: 0
- Risk: medium (R2 below: the import report can name a backup that does not hold the file's original bytes)
- Secret scan: clean (read by hand; no scanner run on this delta)
- Typecheck: pass (rc 0, run by me)
- Lint: pass (rc 0, run by me)
- Build: pass (`with-out-lock -- npm run build` rc 0, run by me; out/ was stale from 15 Dec)
- Tests: 74/74 run by me: CLI unit 40/40 (9 files), `node --test scripts/cli/beto-cli.test.mjs` 4/4, `with-out-lock -- npm run test:integration -- tests/integration/cli` 15/15 (2 files), `ipc-contract` + `ipc-export-preset-ids` 15/15. Not run: full unit suite, e2e, golden.
- Handoffs: security-auditor at phase 02 step 10 (unchanged)
- Plan tasks: 9/9 done, missing: none

### 1. v1 validate/import behaviour
- `validate`: `migratedFrom` is `migrated.data.from` and absent when the file is current (`cli-validate.ts:84`); a v1-fixture test and a current-doc test pin both sides. Truthful. A v1 file that fails the schema or constraints gets `errors` only, no `migratedFrom` (paths refer to the migrated shape): acceptable, Low.
- `import`: `migratedFrom` comes from the file that was read, `backup` only if `existsSync` after the save (`cli-import.ts:87-90`). When every file fails the function returns before `saveProjectFile` (`:84`), so the v1 file stays byte for byte and no backup is written (test + mutant D, below). No data loss on that path.
- **R2 (Medium, S1/S2): `backup` can name a backup that does not hold this file's original bytes.** `saveProjectFile` writes the backup with `exclusive: true` and ignores `EEXIST` (`project-file-service.ts`, "the first backup already holds the original; keep it"). If a second, different v1 document arrives at the same path (restored copy, older tool) and is imported, the live bytes are overwritten, the old first backup is kept, and the report still says `migratedFrom: 1, backup: <path>` because `existsSync` is true (`cli-import.ts:89-90`). I proved it in a throwaway copy outside the repo: second import report `{"migratedFrom":1,"backup":".../clip.v1.bak.json"}`, `readFileSync(backup).equals(firstOriginal) === true`, `equals(secondOriginal) === false`. The doc comment on `ImportReport.backup` ("holds the original bytes", `cli-import.ts:29`) and the API_CONTRACT text promise more than the code gives. The app has the same save rule, but the CLI's report is the thing an agent trusts. Fix: before saving, if the backup already exists, compare its bytes with the live file; when they differ, omit `backup` (or name it with a `backupKept: "earlier"` field / a unique suffix) so the report never claims protection it does not give. Add the test (two different v1 files, same path).
- The test line "a second import reports no migration and keeps the first backup" (`cli-import.test.ts`, first v1 test) is true but does not exercise the `EEXIST` path: after the first import the live file is current, so no backup is attempted. It is not evidence for R2's case.
- Low: if `saveProjectFile` writes the backup and then fails the atomic write, the error path returns a report without `migratedFrom`/`backup` (`cli-import.ts:85`) although a backup file now exists.

### 2. Do the new report-field assertions fail? Yes (mutants, throwaway copy outside the repo)
Copy made with `rsync` (no `.git`, `out`, `plans`; `node_modules` symlinked), run under `with-out-lock`, one mutation of `src/main/cli/cli-import.ts` per run, `tests/integration/cli/cli-import.test.ts` (13 tests):
| Mutant | Result |
|---|---|
| A: drop `report.migratedFrom = ...` | rc 1, v1 test red (`deeply equal`) |
| B: drop the `backup` line | rc 1, v1 test red |
| C: `report.backup = bak + 'x'` | rc 1, v1 test red |
| D: remove the `assets.length === 0` early return | rc 1, 2 failed (`every_file_fails` and `unsupported_extension...`) |
| E: `report.backup = bak` without the `existsSync` check | rc 0, survives: no test covers "backup absent". Low (only reachable when the backup write fails; PM ruling kept the check). |
Copy and symlink removed; `git diff HEAD --stat` unchanged (10 files, +113 -29). `$TMPDIR` has 0 `beto-cli-*`.

### 3. No-literal-schemaVersion scan
`cli-no-literal-schema-version.test.ts:10` `/schemaVersion['"]?\s*[:=]\s*\d/`. I ran the regex on samples: matches `schemaVersion: 2`, `{"schemaVersion":2}`, `schemaVersion = 3`, `const schemaVersion=1`, a newline before the digit; does not match `schemaVersion: CURRENT_SCHEMA_VERSION`, `... + 1`, `{ schemaVersion }`. It cannot pass vacuously: `files.length > 10` is asserted (the four directories hold about 28 `.ts`/`.mjs` files), `ROOT` resolves to the repo root, and a hit makes `hits` non-empty. Limits (Low): the directory read is not recursive (no subfolder exists today), and I did not run a test-level mutant (that needs a literal planted in a real source dir); the regex check above stands in for it. The integration tests hardcode `clip.v1.bak.json` (`cli-import.test.ts` every-file-fails test): fine, the fixture is v1 by definition.

### 4. docs/API_CONTRACT.md
New "beto-cli" section matches the code: exit codes 0/1/2/130, `capabilities` fields, `validate` stdout `{ok, errors[, migratedFrom]}` and the code list, `import` rules (`--aspect`/`--fps` only for a new project, `{added, failed}`, `migratedFrom`+`backup` on an old schema), aspects = `PROJECT_ASPECT_LIST`. The section uses bullets, and the one table row added (changelog, `5 (không đổi)`) did not break `ipc-contract.test.ts` / `ipc-export-preset-ids.test.ts` (15/15). Low: the text says `backup` is "the path of the backup" without "only when the file exists" (and see R2); the `render` bullet describes the `preset-aspect` check that no code calls yet (it is marked "chưa có (phase 02)").

### 5. `checkPresetForProject` (`cli-preset-check.ts`)
Correct: it uses the shared `presetMatchesAspect` (`EXPORT_PRESETS[id].aspect === aspect`), returns the same reason word as `export-service.ts:81` and `compile-export.ts:23`, and `Object.hasOwn` rejects prototype keys such as `constructor`. The unit test covers all 7 presets x 5 aspects (accept on own aspect, `preset-aspect` + `/settings/aspect` otherwise) and an unknown id. Low: the test restates the rule (`aspect === preset.aspect`), so it pins the spec but cannot detect a wrong shared rule; add (a) every aspect has at least one preset, true today (5 aspects, 7 presets) and (b) a `'constructor'` id case. No caller until phase 02; PM ruling accepted.

### Other changed code
`parseAspect` is typed and cast-free (`PROJECT_ASPECT_LIST.find(a => a === value) ?? null`); capabilities, aspects and golden-recipe sizes read the shared tables; the launcher test note when `BETO_CLI_TEST_LAUNCHER` is set closes the C3 residual (not exercised, code read only). No Track B file edited by this round (the touched files are CLI, its tests, and `docs/API_CONTRACT.md`, a doc the plan assigns to the phase).

### Recommended actions
1. Fix R2 (compare an existing backup with the live bytes before naming it; add the two-different-v1-files test) before the PR.
2. Optional Lows: save-failure report, E mutant, preset-check extra cases, doc wording.

### Questions for the user
1. R2: khi đã có sẵn `<stem>.v1.bak.json` khác nội dung, `import` nên làm gì? Khuyến nghị: không ghi `backup` trong report và thêm trường cảnh báo (ví dụ `backupKept: "earlier"`), đồng thời giữ nguyên hành vi của `saveProjectFile` (khớp app). Hệ quả nếu chọn sai: agent tin rằng bản gốc của file v1 thứ hai đã được sao lưu trong khi nó đã bị ghi đè không còn đường khôi phục. Độ tin cậy: cao (đã tái hiện bằng test trong bản sao ngoài repo).

---

## Re-review 4 (fix round 3: R2 and Lows a-d)

### Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (read by hand)
- Typecheck: pass (rc 0, run by me)
- Lint: pass (rc 0, run by me)
- Build: pass (`with-out-lock -- npm run build` rc 0, run by me)
- Tests: 66/66 run by me: CLI unit 45/45 (10 files), `node --test scripts/cli/beto-cli.test.mjs` 4/4, `with-out-lock -- npm run test:integration -- tests/integration/cli` 17/17. Not run: full unit suite, e2e, golden.
- Handoffs: security-auditor at phase 02 step 10 (unchanged)
- Plan tasks: 9/9 done, missing: none

### R2: closed for real
- `cli-import.ts` reads the live bytes before the save (`readOrNull(target)`, only for an old-schema file) and after the save reports through `backupFields`: bytes equal -> `backup`; backup file with other bytes -> `backupKept: "earlier"` and no `backup`; no file or live bytes unreadable -> no claim. `saveProjectFile` is untouched (PM ruling).
- Reproduction re-run by me in a throwaway copy outside the repo (same scenario as in Re-review 3: v1 fixture imported, a different v1 document put at the same path, imported again): report is now `{"added":[...],"failed":[],"migratedFrom":1,"backupKept":"earlier"}`, no `backup` field; the backup file still equals the FIRST document and not the second. The report no longer claims protection it does not give.
- Error path: `migratedFrom`/`backup`/`backupKept` are now assigned before the `!saved.ok` return (`cli-import.ts`, after `saveProjectFile`), so a failed save after a written backup still tells the agent where the original is.

### New tests can fail (mutants in the throwaway copy, run under `with-out-lock`; integration `cli-import.test.ts` + unit `cli-import-backup-report.test.ts`)
| Mutant | integration | unit |
|---|---|---|
| M1: ignore the bytes equality, always name `backup` | red | green |
| M2: never `backupKept` (`{}` when bytes differ) | red | green |
| M3: read `live` after the save (not before) | red | red |
| M4: error path without the migration fields | green | red |
| M5: drop the `existsSync` check | green | red |
| M6: claim when the live bytes are unreadable (`live === null` guard removed) | green | green (survives) |
Each of M1-M5 is killed by at least one new test; M5 (my earlier surviving mutant E) is now killed. M6 survives: `readOrNull` returning null after `readProjectForCli` has just read the same file is a race-only branch, Low, accept. Copy and symlink removed; the repo code diff is unchanged, `$TMPDIR` has 0 `beto-cli-*`.

### Lows a-d and regressions
- (a) save fails after the backup is written: covered by unit test 1 (red under M4).
- (b) API_CONTRACT: `backup` only when the file exists and holds this file's original bytes; `backupKept: "earlier"` documented; the error path keeps the fields. `ipc-contract` tests still pass (15/15 in Re-review 3; doc text only changed in the import bullet).
- (c) absent-backup branch: unit test 2, red under M5.
- (d) preset-check: every aspect has at least one preset; `constructor`, `__proto__`, `toString`, `hasOwnProperty` give `PRESET_UNKNOWN` (`Object.hasOwn` guard holds).
- The trivially-true "second import keeps first backup" assertion is replaced by `test_cliImport_current_file_after_a_v1_import_reports_no_migration_fields` plus the two-different-v1-files test, so the `EEXIST` path is now exercised.
- Earlier items unchanged and re-run green: validate `migratedFrom`, all-fail import leaves the v1 file byte for byte with no backup, parseAspect typed, launcher test, no-literal-schemaVersion scan, capabilities non-empty lists.

### New findings
None above Low. Low: the unit test mocks `saveProjectFile` and `importMediaFile`, so it proves the report logic, not the real error path; the real "backup written, rename fails" combination stays unexercised end to end (acceptable, the logic is the only thing the CLI owns). The integration test hardcodes `clip.v1.bak.json` (fixture is v1 by definition).

### Questions for the user
none (the PM ruling on keeping `saveProjectFile` unchanged and moving unique-suffix backups to the backlog is accepted; the `backupKept` warning is the agreed mitigation).
