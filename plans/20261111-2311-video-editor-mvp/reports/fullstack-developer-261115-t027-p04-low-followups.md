## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261115-t027-p04-low-followups.md
- Phase: T-027 (P04 Low follow-ups) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (L6 e2e written, not run)
- Tasks: L1 done · L2 done · L3 done · L5 done · L6 written, not run · L4 not mine (T-026)
- Files changed, all within OWNED: yes (no git, checked by listing my edits)
  - src/main/index.ts, src/main/ipc/ipc-dispatch.ts (logs: `{ code: errorCode(..) }`)
  - src/main/media/derived-plan.ts (+6: follow-ups guarded in proxy onSuccess), src/main/cache/cache-sweep.ts (+2/-1)
  - docs/DEVELOPMENT_GUIDELINES.md (the "Known places" line deleted, nothing else)
  - new tests/unit/main/logging/log-call-scan.ts (48), log-meta-carries-codes-only.test.ts (64)
  - new tests/unit/main/media/derived-service-follow-ups.test.ts (55); derived-service-harness.ts (+2: `maxDerivedConcurrent` option)
  - tests/unit/main/jobs/job-runner-limits.test.ts (+14, L3), tests/unit/main/cache/cache-sweep.test.ts (+13, L5)
  - tests/e2e/security/permissions-denied.spec.ts (+16, L6)
- Typecheck: `npm run typecheck` exit 2, all errors in `tests/unit/renderer/timeline/*` (P05 RED tests importing modules that do not exist yet: `snap`, `timeline-geometry`; not mine). Nothing else reported: `tsc -p tsconfig.node.json` filtered of `renderer/timeline` is empty; `tsc -p tsconfig.web.json` shows only timeline-geometry errors.
- Tests: `npm run test:unit` exit 1: 614 passed, 1 file failed to load (`tests/unit/renderer/timeline/snap.test.ts`, missing module, P05). Same run excluding `tests/unit/renderer/timeline/**`: exit 0, 70 files, 614 passed. `npm run test:integration` exit 0, 6 files, 52 passed.
- Lint: `npm run lint` exit 0
- Not run: e2e (told not to; tester runs the full suite). L6 has no revert-check for the same reason.
- Contract: no shared type change.
- Needs outside OWNED: none (see Q1 for a related site)
- Unblocks: nothing
- Deferred / known gaps: `errorCode` still lives in `jobs/` (review suggested `logging/`; `src/main/logging/**` not in OWNED).

## Per item

**L1.** `tests/unit/main/logging/log-meta-carries-codes-only.test.ts` scans every `src/main/**/*.ts`, finds `log.<level>(` / `deps.log?.<level>(` calls (balanced parens, multi-line, string-aware) and flags raw `err/error/e/ex/reason/cause` as shorthand member, renamed member, `.message/.stack`, `${err}` or `String(err)`. 6 flagged + 4 not-flagged detector cases pin the scanner itself. One allow-list entry: `project/project-commands.ts` `{ reason }` (a string, already `errnoCode` output via `result.error.details.reason`). RED before fix: offenders `index.ts:28`, `index.ts:29`, `ipc/ipc-dispatch.ts:17`. Fixed: `{ code: errorCode(reason) }`, `{ code: errorCode(err) }`, `{ channel, code: errorCode(err) }`. The other sites in the review list already used `errorCode`. Known-places line removed from the guidelines.

**L2.** Test `test_derivedService_follow_up_refused_after_the_proxy_finished_keeps_the_proxy_done_and_queues_no_failure` (maxDerived 1, maxQueued 1: sprite waits, waveform refused). RED before fix: `job:failed` kind proxy `INTERNAL`. Fix: `followUps()` in the proxy `onSuccess` is wrapped; the refusal is logged as a code and the proxy stays done; the queued sprite still runs. Keep-refs branch (:106) pinned by `..._some_follow_ups_refused_returns_the_refs_of_the_queued_ones` and `..._all_follow_ups_refused_throws_the_refusal`.

**L3.** `test_jobRunner_room_check_that_rejects_lets_the_job_run_instead_of_failing_it`. Fail-open kept; I found no reason it is wrong. Pin test (green on current code by design); the revert-check is the red.

**L5.** `test_sweepStaleFiles_key_that_becomes_busy_while_the_file_is_measured_keeps_its_part_file`. RED before fix: asked 2 times, not 3 (file deleted). Fix: `isBusy(key)` after `await sizeOf`, before `rm`; `freed` now counts only deleted files.

**L6.** Added `test_permissions_main_window_session_denies_every_permission_request`: `Notification.requestPermission()` must be `denied` and `getUserMedia` must reject `NotAllowedError`. These go through `setPermissionRequestHandler`. `app://` is registered `secure: true` (`app-protocol.ts:17`) so `Notification` exists. eslint and tsc (node project, which includes e2e) are clean. Not run: my expectation that Electron grants these without the handler is from reading, not from a run.

## Revert-checks (one line changed in the real file, tests run, file restored; script in the scratchpad `mutate.py`)
All 16 mutants went red (`Tests 1 failed`), and the full suites afterwards are green on restored files (numbers above).
| Mutant | Test run | Result |
|---|---|---|
| index.ts `{ reason }` / `{ err }` | logging scan | red |
| ipc-dispatch `{ channel, err }` | logging scan | red |
| job-runner :56, :64, :79, :114 back to `err` | logging scan | red each |
| cache-manager :54, derived-plan :81, :107 (`{ reason: err }`), derived-service :65 | logging scan | red each |
| L2 remove try/catch in proxy onSuccess | follow-ups test | red |
| L2 keep-refs always throw / never throw | follow-ups test | red / red |
| L3 `.catch(() => false)` | job-runner-limits | red |
| L5 remove the pre-`rm` re-check | cache-sweep | red |
| L6 delete `setPermissionRequestHandler` | e2e | not run |

## Rulings
- Ruling: the scanner flags raw errors/reasons only, not `{ url }` · because the brief names errors, reasons and paths and `url` is not a caught error · cost if wrong: a path-bearing field could slip through; see Q1.
- Ruling: allow-list entry for `project-commands.ts` `{ reason }` · because it is an errno string, not an error object · cost if wrong: that site is unguarded by the scan.
- Ruling: in the L2 refusal the proxy `onSuccess` logs and swallows, it does not hand the refusal to the caller · because the proxy job is the only caller and has finished · cost if wrong: missing sprite/waveform until the next `ensureDerived` (same as the keep-refs branch).

## Unresolved questions
1. `src/main/security/web-contents-hardening.ts:11,20,...` logs `{ url }` of blocked `window.open` / navigation (outside OWNED; may include `file://` paths or query strings). Khuyến nghị: let the owner of `src/main/security` log only the origin or scheme, then extend the scan to flag `url`. Hệ quả nếu chọn sai: user paths or tokens in `main.log`. Độ tin cậy: medium (not read in depth; only seen in the rg output).
2. P05 RED tests (`tests/unit/renderer/timeline/*`) make `npm run typecheck` and the unit suite exit non-zero until P05 lands. Khuyến nghị: tester/PM treat these as pre-existing/parallel, not T-027 regressions. Hệ quả nếu chọn sai: a false block on T-027. Độ tin cậy: high.

## L7 (closes Q1; OWNED extended by the coordinator to `src/main/security/web-contents-hardening.ts` and `tests/unit/main/security/**`)
- Fix: `web-contents-hardening.ts` exports `urlLogFields(url)`: `{ scheme, host }` for http(s) (host includes the port, never credentials), `{ scheme }` only for file:/data:/app:, `{ scheme: 'invalid' }` for text that is not a URL. Both `log.warn` calls (`blocked window.open`, `blocked navigation`) now pass it instead of `{ url }` / `{ url: event.url }`. File is 45 lines.
- Tests: new `tests/unit/main/security/web-contents-hardening-logging.test.ts` (4: https with credentials/path/query/fragment, file URL, non-URL text, in-app navigation allowed and not logged). It mocks `electron` and the logger and drives the real handlers. The scan (`log-call-scan.ts`) now also flags a `url` member (`{ url }`, `url: x`); 2 detector cases flagged, 2 not flagged (scheme/host, `url` only inside the message text).
- RED on the old code: scan offenders `ipc/ipc-router.ts:26`, `security/web-contents-hardening.ts:12`, `:17`; the 3 logging tests failed (the log held the full URL).
- Revert-checks (one line changed, tests run, restored; `mutate7.py` in the scratchpad), all red:
  - window.open back to `{ url }`: behaviour test 1 failed; scan 1 failed
  - navigation back to `{ url: event.url }`: behaviour tests 2 failed; scan 1 failed
  - helper keeps the pathname: 2 behaviour tests failed
- Verification: `npm run lint` exit 0; `npm run test:unit -- tests/unit/main` exit 0 (51 files, 435 passed); `tsc -p tsconfig.node.json --noEmit` exit 0 (P05 modules now exist, so the earlier timeline errors are gone). e2e not run.
- Allow-list: ONE new entry, justified. `src/main/ipc/ipc-router.ts:26` logs `{ channel: c, url: sender.url }` (the frame URL of an IPC call from an untrusted page, the same class as the two fixed sites). It is outside OWNED, so I did not edit it; the scan allows it with a PENDING comment naming the removal condition.

### Unresolved questions
1. `src/main/ipc/ipc-router.ts:26` still logs the raw sender URL (allow-listed in the scan as PENDING). Khuyến nghị: extend OWNED to that file, replace with `urlLogFields(sender.url)` (import from `../security/web-contents-hardening`, or move the helper to `security/` own file), and delete the allow-list entry. Hệ quả nếu chọn sai: a hostile page's local path or token in `main.log` stays possible via an untrusted IPC attempt. Độ tin cậy: high.

## L7b (closes the L7 question; OWNED extended to `src/main/ipc/ipc-router.ts` and `tests/unit/main/ipc/**`)
- Fix: `src/main/ipc/ipc-router.ts:27` now logs `{ channel: c, ...urlLogFields(sender.url ?? '') }` (a missing frame URL logs `scheme: 'invalid'`). `urlLogFields` moved out of `web-contents-hardening.ts` into the new `src/main/security/url-log-fields.ts` (13 lines) so the router does not import the Electron hardening module; `web-contents-hardening.ts` imports it from there (behaviour unchanged). The PENDING allow-list entry is deleted from `log-meta-carries-codes-only.test.ts`; the allow-list is back to the single `project-commands.ts` entry.
- Tests: new `tests/unit/main/ipc/ipc-router-logging.test.ts` (3: https sender with credentials/path/query/fragment, file: sender, sender without a frame URL). It mocks `electron`, the main window and the logger and calls the handler `registerHandler` registers. RED on the old code: all 3 failed (meta held `url`).
- Revert-checks (one line changed, tests run, restored; `mutate7b.py` in the scratchpad), all red:
  - router back to `url: sender.url`: 3 router tests failed; the source scan failed (1)
  - `urlLogFields` keeping the pathname: 2 router tests failed
- Verification: `npm run lint` exit 0; `npm run test:unit -- tests/unit/main` exit 0 (52 files, 438 passed); `tsc -p tsconfig.node.json --noEmit` exit 0. e2e not run, no git, no renderer/timeline files touched.
- Unresolved questions: none.

## Fix round 1 (review 261115)
Source: `reports/code-reviewer-261115-p05-t027-review.md` M5, L-a, L-d. No e2e, no git; no renderer/timeline/shared/out touched.

**M5 (structural).** `src/main/logging/logger.ts` `serialise` now writes an `Error` as `{ name }` or `{ name, code }` (code only when errno-shaped); message and stack are never written, also nested in objects/arrays and on the pre-init stderr path. New `src/main/logging/errno-shape.ts` (7 lines, `errnoShaped`, `/^E[A-Z0-9_]{1,30}$/`). Ruling: the regex allows `_` and starts with `E` so `ERR_FS_EISDIR` survives (the coordinator's example had no underscore; the reviewer's started with any letter). The old test `test_logger_error_meta_with_Error_value_is_serialised_not_empty` asserted the leak (`toContain('disk gone')`); replaced by 3 tests (path in message/stack/nested, non-errno code, stderr path).
- Detector (`log-call-scan.ts`, 68 lines) now flags: `err?.message`, `(err as Error).message`, any `.stack`/`.message` access, `{ ...err }`, an error under any key (`{ detail: err }`), an error key with any other value (`{ err: caught }`, `{ error: wrapped.inner }`), and path-like members (`{ path }`, `{ filePath: p }`). Comments inside the call are now stripped before matching (the apostrophe bug). 11 new flagged cases, 1 new not-flagged case (apostrophe comment, clean call). The real scan over `src/main/**` found no new offender.
- Harmless after `serialise`: `{ err }`, `{ detail: err }`, `{ err: caught }` when the value IS an Error object; they are still flagged on purpose (early signal, and the value may be a rejection string). NOT harmless, so flagged and needed: `.message`/`.stack` strings, `{ ...err }` (spread copies `path`, `syscall`, `errno` of a system error as plain strings), path members. Not done: type-aware detection (would need the TypeScript checker; the logger now bounds the damage).

**L-a.** `errnoCode` (`project/io-errors.ts`) returns `errnoShaped(code)`; a path or message as `code` is dropped. Ruling: the "fixed fallback" is the existing `undefined` (no `reason` in `details`, nothing in the log), because `mapIoError` and the log sites already treat `undefined` as "no code"; a fake string would be sent to the renderer. Test file `project/io-errors-errno-shape.test.ts` (4 tests, 12 cases incl. `mapIoError` INTERNAL branch forwarding no path). The `project-commands.ts:88` allow-list entry is still needed: removing it turns the scan red (mutant below), since `{ reason }` is exactly the shorthand the scan flags and the scan cannot see the type. Comment updated to say why it is now safe.

**L-d.** `urlLogFields` caps the host at 253 characters (`MAX_HOST`); test `url-log-fields.test.ts` (2 tests).

**RED before the fix:** 20 tests failed (logger 3, errnoCode 7, url cap 1, detector 9).

**Revert-checks** (one line changed, tests run, restored; scripts `mutate8.py`, `mutate8b.py` in the scratchpad), all red:
- serialise writes message+stack again: 3 failed; serialise keeps any code: 1 failed
- detector: `.message` rule without `?.`: 3 failed; no spread rule: 1; no any-key rule: 1; no error-key-any-value rule: 1; no path rule: 2; comments not skipped: 1
- `errnoCode` returns any string: 7 failed; host not capped: 1 failed
- allow-list entry removed: the real scan fails (1)

**Verification:** `npm run lint` exit 0 · `npm run test:unit -- tests/unit/main` exit 0 (54 files, 465 passed) · `tsc -p tsconfig.node.json --noEmit` exit 0 · `npm run test:integration` exit 0 (6 files, 52 passed).

### Unresolved questions
1. `errorCode()` (`jobs/error-code.ts`) still returns any string `.code` of an Error, the same hole L-a closed in `errnoCode`. It feeds `{ code: ... }` in about 15 log lines. Khuyến nghị: apply `errnoShaped` there too (fall back to `err.name`), one line plus one test, in a follow-up. Hệ quả nếu chọn sai: a non-errno `code` string (a path) could reach `main.log` through `errorCode`. Độ tin cậy: high (the code is read; no producer found today).
2. `{ name: v.name }` is still free text if someone sets `error.name` to a path. Khuyến nghị: leave it, since nothing in `src/main` sets a custom name from input. Hệ quả nếu chọn sai: a path in `main.log` through a hostile error name. Độ tin cậy: medium.

### Fix round 1 addendum: `errorCode()` (PM ruling on Q1 accepted; Q2 declined)
- `src/main/jobs/error-code.ts` keeps `.code` only when `errnoShaped` (reuses `logging/errno-shape.ts`), else the error name, else `'unknown'`. Ruling: the fixed fallback stays lowercase `'unknown'` (the existing non-Error value and its test), not `'UNKNOWN'`.
- Tests (in `tests/unit/main/jobs/job-runner-logging.test.ts`, 2 added): RED on the old code (`'/Users/x/a.mp4'` came back as the code; `'not a code'` for a nameless error), GREEN after. Revert-check (errorCode trusting any string code): 2 failed.
- Q2 (`name` free text): left as is, per ruling. A path in `main.log` is possible only if code sets `error.name` from input; nothing in `src/main` does.
- Verification: `npm run test:unit -- tests/unit/main` exit 0 (54 files, 467 passed); `tsc -p tsconfig.node.json --noEmit` exit 0; `npm run lint` exit 1 with ONE error outside my files: `src/renderer/features/timeline/timeline-actions.ts:82:9` `'source' is assigned a value but never used` (P05 work in progress). `npx eslint src/main tests/unit/main tests/e2e/security` exit 0.

## Flake fix recent.spec
- Cause (proved, not only read): `recent.spec.ts` picked list items with `filter({ hasText: 'Ba' })` / `'Hai'`, a case-insensitive substring match over the whole `<li>`. The item also holds the file path (`.project-recent-path`), which contains the random mkdtemp suffix of the user-data dir. A suffix containing "ba" makes the deleted "Hai" item match "Ba", so the "Ba has no `Không tìm thấy`" assertion sees 1.
- Fix (test only, `tests/e2e/project/recent.spec.ts`, 79 lines): helper `itemNamed(start, name)` = `listitem.filter({ has: .project-recent-name with hasText /^name$/ })`, used for both name filters (the only `filter({ hasText` over list items in `tests/e2e`, checked with rg; no same-class case elsewhere). The scenario moved into `runRecentScenario()`.
- Deterministic regression test added: `test_recentScreen_temp_path_containing_other_item_names_does_not_confuse_the_item_lookup` launches with `TMPDIR` set to a folder named `ba-hai-XXXXXX`, so every path in the run contains "ba" and "hai" (TMPDIR is restored after launch).
- Proof: with the OLD locators put back (one-off, restored afterwards), the original test passed and the new one FAILED with `expect(locator).toHaveCount(expected): Expected: 0, Received: 1`, the reported flake. With the new locator both pass. The original test alone could not force the suffix; the TMPDIR trick does.
- Runs: `BETO_TEST_HOOKS=1 npx electron-vite build` exit 0 (out/ left as built, test-hooks build; tester rebuilds prod). `npx playwright test --project=e2e tests/e2e/project/recent.spec.ts` exit 0 (2 passed). `--repeat-each=50`: exit 0, 100 passed in 3.2 min. `npx eslint` and `tsc -p tsconfig.node.json --noEmit` exit 0. No git, no `src/**` touched.
