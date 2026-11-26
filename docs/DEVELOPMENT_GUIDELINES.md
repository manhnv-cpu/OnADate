# Development Guidelines

> Owner: `solution-architect` · Status: PARTIAL (only the sections with content below are filled: logging, ffmpeg, drag handlers, renderer console, e2e, build commands)

## Repository structure


## Coding conventions
- **Logs carry error codes only.** A caught error is logged as `{ code: errorCode(err) }` (`src/main/jobs/error-code.ts`: the errno code such as `ENOSPC`, else `err.name`) or `{ reason: errnoCode(err) }` (`src/main/project/io-errors.ts`). Never log `{ err }`, `err.message`, a stack or a path: they carry the user's home folder and file names. Project text (names, cues) is never logged. Example: `src/main/project/project-commands.ts` (`traced`, `remember`).
- **A `code` is trusted only when errno-shaped.** `errnoShaped()` (`src/main/logging/errno-shape.ts`) accepts `/^E[A-Z0-9_]{1,30}$/` (`ENOENT`, `ERR_FS_EISDIR`) and drops anything else, because a thrown object can carry a path or the OS message as `code`. `errorCode`, `errnoCode` and the logger all go through it. As a last guard, `serialise` in `src/main/logging/logger.ts` writes an `Error` value as `{ name }` plus the errno-shaped `code`, never its message or stack, at any depth of the meta object.
- **A URL from an untrusted page is logged through `urlLogFields(url)`** (`src/main/security/url-log-fields.ts`): the scheme (`https:`), plus the host (with port, cut to 253 characters) for `http(s)`; text that is not a URL logs `scheme: 'invalid'`. Never the path, query, fragment or credentials. Used in `src/main/security/web-contents-hardening.ts` and `src/main/ipc/ipc-router.ts`.
- **A source scan enforces this.** `tests/unit/main/logging/log-meta-carries-codes-only.test.ts` walks `src/main/**` and fails on a `log.info|warn|error(...)` call (matched by `tests/unit/main/logging/log-call-scan.ts`) that passes: an error under any key (`{ err }`, `{ detail: err }`), `.message` or `.stack`, a spread of an error (`{ ...err }`), a template or `String()` of an error, a `url` member, or a path-like member (`path`, `filePath`, `dir`, `file`). It does not see a path string under a non-path key (`{ input: inputPath }`; backlog T-018). Its allow-list has one entry: `project/project-commands.ts`, the exact call `{ reason }` that forwards `details.reason` (a fixed word or `errnoCode`). Add another entry only with a written reason.
- **Drag handlers do not rely on pointer capture alone.** Chromium can fire `lostpointercapture` before `pointerup` (seen in e2e, about 1 run in 60, cause not found). Listen for `pointermove`/`pointerup`/`pointercancel` on `window`, filter by `pointerId`, treat a move with `buttons === 0` as the release, and do not end the drag on `lostpointercapture`. Reference: `src/renderer/features/timeline/use-timeline-drag.ts`; the end-of-drag rules live in `drag-session.ts` so they can be unit tested. `TimeRuler.tsx` uses the same pattern since P07 (scrub listeners on `window`, removed on `pointerup`, `pointercancel` and unmount).
- **ffmpeg runs with `-v error`.** `src/main/ffmpeg/run-process.ts` adds `-v error -progress pipe:1 -nostats` to every ffmpeg job. The renderer never receives stderr: it gets an `AppError` with a code, a fixed message and `details.reason`. Main logs the exit code, the classified reason and at most 20 stderr lines, with metadata lines dropped and paths and quoted expressions redacted (`redactFfmpegStderrTail`, `src/main/ffmpeg/ffmpeg-spawn-policy.ts`).
- **The renderer writes to the console only through `src/renderer/preview-engine/report-code.ts`, and only an error code.** `createCodeReporter()` writes one `console.warn` line, `[preview] <code>`, once per code per engine, with one `eslint-disable-next-line no-console` that states the reason. Pass a fixed code such as `PREVIEW_RENDER_FAILED`; never a message, a path, a `beto-media://` URL or project data. The renderer has no logger and nothing forwards its console to a file, so in a packaged app the code is visible only in devtools (UI message planned: T-035). The source scan of `src/main/**` (above) does not cover the renderer, so this rule is enforced by review and by lint's `no-console`.
- **No throw across IPC.** Handlers return `Result<T>` (`@shared/app-error` `ok`/`fail`); filesystem errors map through `mapIoError`.


## Lint / format


## Testing (commands, pyramid, coverage target)
- Commands (`package.json`): `npm run test:unit`, `npm run test:integration` (real ffmpeg), `npm run test:e2e` (builds with `BETO_TEST_HOOKS=1`, then Playwright project `e2e`), `npm run typecheck`, `npm run lint`. `test:golden` and `test:perf` are separate Playwright projects.
- `test:integration`, `test:e2e` and `test:perf` run under `scripts/build-tools/run-awake.mjs`, which wraps the command in `caffeinate -i` on macOS (any other platform, or no `caffeinate` binary, runs it unchanged), so a host sleep does not freeze a long run. The real commands are `test:integration:run`, `test:e2e:run` and `test:perf:run` (`package.json`).
- If the host shell exports `ELECTRON_RUN_AS_NODE`, run e2e as `env -u ELECTRON_RUN_AS_NODE npx playwright test tests/e2e --project=e2e`; `tests/e2e/support/launch-app.ts` also deletes it for the app it launches.
- **e2e: a test that "the app kills its children on quit" must use an ffmpeg shim, not real ffmpeg.** A real ffmpeg orphan dies by itself (SIGPIPE on its closed progress pipe) and Playwright kills the app's whole process group on exit, so the test passes even with the quit handler deleted. Point `BETO_FFMPEG_DIR` (absolute path; honoured only when the app is not packaged, `src/main/ffmpeg/ffmpeg-paths.ts`) at a directory with a fake `ffmpeg` that leaves the process group (`setsid`), ignores `SIGPIPE` and exits only on `SIGTERM`; keep ffprobe real. Reference: `tests/e2e/media/quit-kills-children.spec.ts` (needs `/usr/bin/perl` and `ps`).
- **e2e locators: pick an item by its exact name element, not by `filter({ hasText })` on the whole row.** A row also holds the file path, and a random `mkdtemp` suffix can contain the text you look for (a recent-list item matched "ba" or "hai" through its path). Reference: `itemNamed()` in `tests/e2e/project/recent.spec.ts` (`.project-recent-name` with `^name$`). To reproduce this kind of flake on purpose, force `TMPDIR` to a folder whose name contains the text, then launch the app (`launchApp()` builds its data dirs with `os.tmpdir()`): `test_recentScreen_temp_path_containing_other_item_names_does_not_confuse_the_item_lookup` in the same file.
- A job that must survive a vetoed quit is covered by `tests/e2e/media/quit-with-jobs.spec.ts`; job cancellation is bound to `will-quit`, not `before-quit`.

### Build/e2e commands for agents
`out/` is shared by every run on the machine (e2e and perf rebuild it with `BETO_TEST_HOOKS=1`, the release gate rebuilds it without), so these commands take a lock directory (`<os.tmpdir()>/onadate-out.lock`, override with `BETO_OUT_LOCK_DIR`) and wait for the run that holds it. Use them instead of typing `rm -rf out` or a shell `until mkdir ... sleep` loop.
- Release gate (clean `out/`, build without test hooks, assert no hooks): `npm run gate:release`. Its last line is `no test hooks in <repo>/out`.
- e2e: `npm run e2e:locked -- <playwright args>`, for example `npm run e2e:locked -- tests/e2e/preview --repeat-each=3`.
- perf: `npm run perf:locked -- <playwright args>`.
- Never `rm -rf out`. `node scripts/build-tools/clean-out.mjs` is the only deleter and refuses every path except the repo's own `out/`.
- Waiting prints `[out-lock] waiting for ...` to stderr (first at once, then every 30 s); the default timeout is 30 min (`BETO_OUT_LOCK_TIMEOUT_MS`, exit code 3 on timeout), the poll interval 500 ms (`BETO_OUT_LOCK_POLL_MS`). A lock whose owner pid is dead is taken over automatically (a lock dir with no pid file counts as stale after 10 s). If a run was killed with `SIGKILL` the lock goes stale the same way; there is nothing to delete by hand.
- The lock is per machine (`os.tmpdir()`): two checkouts of the repo share it unless each sets its own `BETO_OUT_LOCK_DIR`.
- `gate:release` runs `gate:release:unlocked` (`clean-out.mjs`, `electron-vite build`, `check:test-hooks`) under the lock; call the `:unlocked` script only from inside a lock you already hold.
- `test:golden` and `dist` also rebuild `out/` and have no locked variant yet (T-036); do not run them while another agent runs e2e, perf or the release gate.
- Sources and tests: `scripts/build-tools/` (`npm run test:scripts`).


## Git workflow


## Definition of Done

