## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: pass (`npm run build` and `npm run gate:release`, both exit 0; "no test hooks in …/out")
- Tests: unit 2083/2083 (253 files) · integration `tests/integration/cli` 53/53 (7 files, after a fresh build under the out-lock) · `node --test scripts/cli/beto-cli.test.mjs` 6/6 · golden `cli-render-matches-app-export.spec.ts` 5/5 (run in a scratch copy) · e2e smoke `workspace-layout` + `ui-theme-font` 11/11. Not run: full e2e, full golden, perf, a launch of the packaged app.
- Handoffs: none (the security-auditor report exists; S-01, S-02, S-03 and L8 are confirmed fixed below)
- Plan tasks: 10/10, missing: none (s1-s9 in the diff; s10 = the audit report, whose findings are fixed). Phase file Todo boxes are still unticked: `project-manager` updates them.

## Scope
- Files reviewed: 7 modified (`docs/API_CONTRACT.md`, `electron-builder.yml`, `electron.vite.config.ts`, `scripts/cli/beto-cli.mjs`, `scripts/cli/beto-cli.test.mjs`, `src/main/cli/cli-main.ts`, `src/main/cli/cli-validate.ts`) and 20 untracked (7 `src/main/cli` files, the preload, `src/renderer/cli-raster/*`, the golden spec, 7 integration files, 3 unit files, 2 plan reports).
- Base..Head: `85d2540..working tree` (`git diff 85d2540` plus `git ls-files --others --exclude-standard`). Range given by the caller.
- Mutants and the Ctrl-C and SIGHUP experiments ran in a scratch copy under `/private/tmp/claude-501/s/268136240296/scratchpad/mut`. The worktree code was not edited. I built `dist/` once for the asar check and removed it. `out/` ends as a release build.
- Scanners: security scan 0 findings over 29 files. Type-safety scan: 6 Low (`as` casts, see L-8).
- Track B overlap: no file in `src/shared`, `src/renderer/features`, `scripts/fixtures` or `tests/support` is touched. One overlap, see L-3. I did not look into the phase 04 worktree.

## Critical
None.

## High
None.

## Medium

### M-1. The contract promises a `JOB_CANCELLED` line on the first signal, but a terminal Ctrl-C is always two signals
- `docs/API_CONTRACT.md` (render bullet): "SIGINT/SIGTERM lần đầu trong lúc render … in `{"type":"error","code":"JOB_CANCELLED"}`, thoát `130`".
- `scripts/cli/beto-cli.mjs:63` `for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));`
- A terminal sends SIGINT to the whole foreground group (launcher, Electron, ffmpeg). The launcher then forwards it, so Electron gets a second SIGINT within milliseconds. Chromium has reset its handler after the first one, so Electron dies natively. No JS runs.
- Measured: launcher started `detached`, then `process.kill(-pid, 'SIGINT')` on the first progress line, real ffmpeg, 3 runs each at quality 0 and 2 (6 of 6):
  - exit 130
  - last stdout line is a `progress` line, not `JOB_CANCELLED`
  - no `.part`, no output, no `beto-cli-*` folder left
- Cleanup is fine. The text of the contract is not: the case it describes (single signal) is what an agent gets from `kill <launcher pid>`, and a human Ctrl-C gets the other path. The tests send the signal to the launcher pid only (`cli-render-signals.test.ts:54` `child.kill(signal)`), so the group case is not covered.
- The PM decision "a second signal means leave now" stays. This finding is only about what the doc says and what the real-terminal path does.
- Fix, either one:
  1. Doc: add one sentence that Ctrl-C in a terminal reaches Electron twice, so no JSON line is printed, and that `kill <launcher pid>` gives the `JOB_CANCELLED` line.
  2. Launcher: `spawn(..., { detached: true })` so the terminal signals only the launcher, which forwards once. Cost: a SIGKILLed launcher orphans Electron. Needs a test that signals the group.

### M-2. The raster failure path of `render` has no test (3 mutants survive)
- `src/main/cli/cli-render.ts:85` `const word = err instanceof Error && RASTER_REASON.test(err.message) ? err.message.toLowerCase().replaceAll('_', '-') : 'raster-failed';`
- Mutant: `const word = err instanceof Error ? err.message : 'raster-failed';` Result: 53/53 integration tests still pass. That line is the S-01 rule 3 guard (free text from the page can quote the project's text). It is a stated policy with no test (T5).
- Mutant: remove `unlessAborted(...)` around `d.rasterize(...)` (`cli-render.ts:82`). 53/53 pass. A signal during rasterizing is untested (the abort tests use a text-free project).
- `src/main/cli/cli-raster-host.ts` has no test of its own: timeout (`:76`), `render-process-gone` (`:95`), load failure (`:96`), handler removal (`:79-80`), untrusted sender throw. Only the happy path runs, in the golden.
- Fix:
  - Add to `cli-render.test.ts` three cases with a project that has a text overlay (`rig.writeProject({ edit })`) and an injected `rasterize`:
    - throws `new Error('/Users/x/secret RASTER_FOO')`: expect stdout exactly `{type:'error',code:'INTERNAL',reason:'raster-failed'}`, exit 1
    - throws `new Error('RASTER_TIMEOUT')`: expect `reason:'raster-timeout'`
    - never settles, abort fires: expect exit 130
  - Name them `test_cliRender_raster_free_text_error_gets_generic_reason` and so on.

## Low

### L-1. `removeLiveCliTemps()` in `finish()`: the dev's explanation holds, but the line is now redundant and two comments are wrong
- Mutant: delete `removeLiveCliTemps();` at `src/main/cli/cli-main.ts:76`. Result: 53/53 pass. Survives, as the dev said.
- Dev claim: no signal test can reach it. Checked and true:
  - `onSignal()` calls `finish()` only for a non-render first signal (no temp exists then) or a second signal. A second signal never reaches JS (Chromium default action), see M-1 and my 6 runs.
  - The one JS path with a live temp folder is `uncaughtException` / `unhandledRejection` inside a render (`cli-main.ts:134-135`).
  - Since the S-01 fix, in launcher mode the export temp lives inside the launcher scratch (`cli-main.ts:46` `exportTmpRoot = fromLauncher ?? tmpdir()`), which the launcher removes. So even that path cannot be observed through the launcher.
  - Left: an unsupported direct run, where `exportTmpRoot` is `tmpdir()`. Only there does the line matter, and only a test hook could trigger it.
- Stale text:
  - `cli-main.ts:76` "this covers a second signal and an uncaught error": the second signal cannot reach it (S2).
  - `cli-render.ts:52` "on the exits that skip the `finally` below: a second signal, an uncaught error": same.
- Fix: either delete `liveTemps`, `removeLiveCliTemps`, its call and its test (about 12 lines, YAGNI), or keep it and correct both comments to "uncaught error in a direct run". I lean to delete.

### L-2. SIGHUP (terminal closed) leaves the launcher scratch folder
- `scripts/cli/beto-cli.mjs:63` forwards only SIGINT and SIGTERM. Chromium also treats SIGHUP as a quit.
- Measured once (group SIGHUP on first progress line, quality 2): launcher died of SIGHUP (`code null, signal SIGHUP`), Electron printed `JOB_CANCELLED` and removed the export temp itself, output dir empty, but `beto-cli-biS6nV` (Chromium userData) stayed in TMPDIR.
- Impact is small: no user content, only Chromium state. Confidence medium (1 run).
- Fix: handle SIGHUP in the launcher like the other two, or add `'SIGHUP'` to the loop and to `exitCodeFor`.

### L-3. `docs/API_CONTRACT.md` is Track B's file in the ownership matrix; the changelog row will conflict
- `plan.md:29`: `docs/API_CONTRACT.md` is "never edits" for Track A, "owns" for Track B. This diff edits the CLI section and appends a changelog row (`API_CONTRACT.md:200`).
- Phase 04 appends a v6 row at the same spot (`phase-04-t111-image-import-export.md:52`). Expect a textual conflict at the table end. Phase 01 already edited this file, so there is precedent.
- Fix: PM merges P02 before P04, or P04 rebases the table. No code change.

### L-4. Contract wording gaps
- A directory as project path is now exit 1 `VALIDATION_ERROR` (run: `validate`, `render`, `import` on a directory, all exit 1; missing file still exit 2). The contract names only "pipe, thiết bị". Before the change a directory went through `readRegularFile` and threw `EISDIR` (`project-file-service.ts:41`), which the code maps to the unreadable branch (exit 2). Inferred from the code, not run on the base. Add "thư mục" to the sentence.
- `cli-main.ts:126` prints stderr `{code:'INTERRUPTED'}` and exits 130 for a signal outside `render`. The contract does not mention it.
- The render bullet is one line of about 3.4k characters. Hard to review and diff. Split into sub-bullets.

### L-5. Fallback code that is not in the documented set
- `src/main/cli/cli-render.ts:122` `code: read.errors[0]?.code ?? 'PROJECT_SCHEMA_INVALID'`. `validate` uses `SCHEMA_INVALID`; `errors` is never empty when `ok` is false, so the fallback is dead. Drop the fallback or use a code from the documented list (S1).

### L-6. Golden floor has slack
- Measured min SSIM over 20 frames is 1.0000 (bit-identical, same file size). The floor is 0.98 (`cli-render-matches-app-export.spec.ts:27`).
- It is still meaningful: mutant "CLI renders at quality 0 instead of 1" gives min 0.868 and fails; the dev's burn-in mutant gives 0.9747 and fails.
- Frame sampling (`evenSampleTimesUs`, 20 frames from frame 1 to last-2) covers the overlay (3 s) and cues (frames 28-254 of 255 are hit). Text/subtitle presence is checked on the CLI file only by test 2 (dark pixels at frame 90; luma gain 22-31 against a floor of 3).
- A small text shift could pass both. Suggest 0.995 given a deterministic encode. Not required.
- Mutant "burn-in off in `service.start` only" failed for another reason (raster refs mismatch, render exit 1), so it does not prove the SSIM check.

### L-7. Untracked files and file size (V2, V3)
- 20 untracked files, among them `src/main/cli/cli-render.ts`, `cli-job-events.ts`, `cli-raster-host.ts`, `cli-raster-result.ts`, `cli-startup-guard.ts`, `src/preload/cli-raster-preload.ts`, `src/renderer/cli-raster/*`. A clean-clone build drops them: `git add` before any commit and tarball/build step.
- Sizes: all `src` files ≤ 151 lines. `tests/golden/cli-render-matches-app-export.spec.ts` is 197 lines (3 under the cap): the next edit breaks the rule. Split the helpers (`cli()`, `lines()`, `diagOf()`, `shutDown()`) out.

### L-8. Small items
- The same `jsonLines`/`parse` helper is copied in 4 test files: `cli-render-signals.test.ts:32`, `cli-render-launcher.test.ts:24`, `cli-render-kit.ts:32`, the golden `:43`. Export one from `cli-render-kit.ts` (DRY).
- `src/preload/cli-raster-preload.ts:8` `ipcRenderer.invoke(...) as Promise<CliRasterJob>`: the reply comes from our own main handler and the page is our own code. Accepted.

## Tech debt
- `cli-main.ts:76`, `cli-render.ts:52-57`: `removeLiveCliTemps` is only useful in an unsupported direct run (see L-1). Delete or document.
- The launcher scratch and SIGKILL: a SIGKILLed launcher leaves `beto-cli-*` (already known, outside this diff).
- `electron.vite.config.ts:31` `chunkFileNames` stop-gap is T-122 (decided). The preload build has two inputs and no shared chunk today (`out/preload` holds only `index.js` 3 KB and `cli-raster.js` 439 B, no `require("./")`). If a later preload shares a module with the other, rollup would emit a chunk that a sandboxed preload cannot load. Add that to T-122.

## Declined to judge
- `chunkFileNames` kept (T-122): decided by the PM. I only checked it works (below).
- `JOB_STALLED` flake (T-123): no stall in my runs (53 integration, 5 golden, 3 golden mutant runs, 6 Ctrl-C runs).
- Second signal means leave now: not reopened, see M-1 for the doc and the terminal path only.
- Render exit-1 output on stdout only: matches code and contract; not reopened.
- FIFO/device refusal exit 1: verified working (`validate` and `render` on a FIFO and on a symlink to it return at once, 0 s).
- No process-group reaping, no `reason` on `CliError`, app-side `O_NONBLOCK` (T-124): decided.
- Not judged: launching the packaged `BETO.app` (it would touch the user's data folder); `import` under signals; a real-ffmpeg double-signal test (the dev dropped it on purpose, see Positive).
- The plan's silent areas: SIGHUP (L-2) and a directory as project path (L-4) are my own judgement of reasonable user expectation.

## Positive observations
- S-01, S-02, S-03 and L8 are fixed in code, not only in tests:
  - S-01: mutant `exportTmpRoot = tmpdir()` fails 2 tests (`beto-cli-export-*` left). Mutant "launcher maps only SIGINT" fails `second_SIGTERM_30ms_later` (`expected 1 to be 130`). The 6 terminal-style runs show exit 130 and nothing left.
  - S-02: `readProjectForCli` does `lstat` first (`cli-validate.ts:108`). FIFO and symlink-to-FIFO return at once from `validate` and `render`; `/dev/zero` is refused. The `isSpecialFile` mutant is covered by the new test file and by 2 render tests.
  - S-03: `startupRefusal` requires `--` and scans `argv.slice(1)` (`cli-startup-guard.ts:13-19`). Mutant "no separator is fine" fails the unit test; the 4 direct-run launcher shapes pass against real Electron.
  - L8: `asar list` of a fresh `npm run dist` (549 entries) has `/out/main/index.js`, `/out/main/app-protocol-BNQH1L7C.js`, `/out/preload/index.js`, `/out/renderer/assets/collect-export-rasters-CxDy6OD0.js`, `index-*.js`, `index.html`. No `cli.js`, `cli-raster.js`, `cli-raster/` or `cli-raster-*.js`. `rg cli-raster out/` finds only the four excluded files, so nothing the app loads points at them.
- The app window still loads with the chunk layout: `out/main` holds `app-protocol-*.js`, `cli.js`, `index.js` side by side, and `rendererDir()` (`app-protocol-*.js:4447`) resolves to `out/renderer`. 11 of 11 e2e smoke tests pass (`workspace-layout`, `ui-theme-font`).
- Double-signal tests follow the team lesson. They use a setsid, SIGPIPE-ignoring, SIGTERM-only shim with a 1500 ms slow stop (`cli-render-shim.ts:23`). Mutants killed:
  - M1 launcher SIGINT-only: 1 red
  - M2 `tmpdir()` root: 2 red
  - first-signal handler off: 4 red
  - `cancelAll()` no-op: 6 red
  - `event.preventDefault()` removed: 6 red
- The dev's decision to drop the real-ffmpeg double-signal variants is right: they were timing-dependent.
- Other mutants killed: `overwrite: true` (1 red), reason token regex open (1 red), sender id check off (1 red), page path check off (1 red), max items off (1 red), separator check off (1 red), 0700 check off (1 red), golden quality 0 (min SSIM 0.868).
- `before-quit` is the right hook: Electron's main process never delivers `process.on('SIGINT')` (dev repro). The handler vetoes the quit on purpose; nothing else in the CLI process can veto it.
- Output hygiene: error lines carry a code and a short token only; no ffmpeg stderr or path appears in stdout in any run.

## Recommended actions
1. M-1: add the Ctrl-C sentence to the contract (or decide on `detached: true` with a group-signal test).
2. M-2: add the three raster-failure tests to `cli-render.test.ts`; consider a small test for the host's end paths.
3. L-1: delete `removeLiveCliTemps` or fix the two comments.
4. L-2: forward SIGHUP in the launcher.
5. L-3: PM orders the merge (P02 before P04) or rebases the changelog table.
6. L-4, L-5, L-7, L-8: doc wording, the dead fallback, the golden file split, the shared `jsonLines`.
7. Before merge: `git add` every untracked file.

## Questions for the user
1. Terminal Ctrl-C reaches Electron twice (M-1), so no `JOB_CANCELLED` line. Fix the doc only, or change the launcher to `detached: true`?
   - Khuyến nghị: doc only now. Open a ticket for `detached` after the video team says whether they run `beto-cli` from an interactive shell.
   - Hệ quả nếu chọn sai: with doc only, a human sees a progress line and exit 130 and may think the cancel failed. With `detached`, a SIGKILLed launcher orphans Electron and an ffmpeg that is running.
   - Độ tin cậy: cao for the behaviour (6 of 6 runs); trung bình for which fix is better.
2. Keep `removeLiveCliTemps` (L-1)?
   - Khuyến nghị: delete it and its test; the launcher scratch already covers the supported path.
   - Hệ quả nếu chọn sai: if kept, its comments mislead the next reader and nothing proves it works. If deleted and a direct run is later supported, add it back with a test hook.
   - Độ tin cậy: cao (mutant survives; analysis above).
3. Should the M-2 tests block the merge?
   - Khuyến nghị: yes, they are 3 small tests in one file and the policy they pin is a security rule.
   - Hệ quả nếu chọn sai: a later change to `cli-render.ts:85` can start echoing page text (project text, paths) on stdout with all tests green.
   - Độ tin cậy: cao (mutant M17 survived).
