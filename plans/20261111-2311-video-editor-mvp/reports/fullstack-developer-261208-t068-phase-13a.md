## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261208-t068-phase-13a.md
- Phase: phase-13a-about-licence-table-app-info-update-stub · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: step1-3 app-info-service unit+integration+impl: done · step4 app-ipc: done · step5 update-service+ipc: done · step6 licence table + SOURCE.md:13: done · step7-8 About dialog + locales + e2e: done · step9 final gate: done
- Files changed (all within OWNED: yes; no git here, list = files I wrote):
  - src/main/app/{app-info-service.ts (new), app-ipc.ts (stub replaced)}
  - src/main/update/{update-service.ts (new), update-ipc.ts (stub replaced)}
  - src/renderer/features/about/{index.tsx (stub replaced), AboutDialog.tsx, about-licences.ts, about.css, locales/vi.json, locales/en.json} (new except index)
  - licenses/ffmpeg/SOURCE.md line 13 only
  - tests/unit/main/app/app-info-service.test.ts, tests/unit/main/update/update-service.test.ts, tests/unit/renderer/about/about-licences.test.ts, tests/integration/app/app-info.test.ts, tests/e2e/about/about.spec.ts
  - Not mine: src/main/export/export-audio-guard.ts, export-service.ts, tests/unit/main/export/* changed by the T-065 developer during my run (typecheck failed on them early, passed later).
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, 213 files / 1770 tests passed · Integration: `npm run test:integration -- tests/integration/app` exit 0, 1 passed · e2e: `npm run e2e:locked -- tests/e2e/about` exit 0, 2 passed · Gate: `npm run gate:release` exit 0 (last, `no test hooks in <repo>/out`)
- `rg -n "electron-updater|net\.request|fetch\(" src/main/update` prints nothing (exit 1); `rg -n "update:check|update:install" src/main/update/update-ipc.ts` prints 2 lines.
- RED evidence: unit main (`Cannot find module .../app-info-service`, `.../update-service`, 2 files failed), integration (`Cannot find module .../app-info-service`), unit renderer (`Cannot find module .../about-licences`), e2e (2 failed: `locator.click: Timeout ... waiting for locator('section.about').getByRole('button')`) → all pass after impl. Logs in scratchpad t068/red1-4.txt, green1-5.txt.
- Contract: none changed. `src/shared/**` untouched, IPC_CONTRACT_VERSION stays 4. New module exports as in the phase Interfaces (`createAppInfoService`, `parseFfmpegVersion`, `checkForUpdate`, `installUpdate`, `LICENCE_ROWS`, `FFMPEG_SOURCE_URL/SHA256`).
- Tests: 14 new, not 13: the 13 named in the plan + `test_appInfo_parseFfmpegVersion_reads_the_first_line_token_or_null` (covers the exported parser's null/other-token cases).
- Rulings:
  - Ruling: e2e creates a project via `createViaUi` (imported from tests/e2e/project/project-helpers.ts, read-only import) before clicking · because the start-screen overlay (`.project-overlay`, z-index 50) intercepts clicks on the status bar (seen in RED run) · cost if wrong: spec depends on that helper.
  - Ruling: status-bar button label "Phiên bản & giấy phép" / "Version & licences" (keys `about.*`) · because the panel h2 already reads "Giới thiệu"; plan said "nút Giới thiệu" · cost if wrong: one-line locale change; e2e opens the dialog by `section.about` button, dialog name "Giới thiệu BETO".
  - Ruling: about-licences test reads files through the Node shim in tests/unit/renderer/text/node-shim.d.ts (browser typings only in tsconfig.web.json; no existsSync/utf8 there); missing licence file detected by readFileSync throwing · because I cannot edit the shim (not owned) · cost if wrong: none.
  - Ruling: test 2 also asserts SOURCE.md has the new "Bản sao nguồn | Không có: BETO không phát hành" row and no "chờ chủ sản phẩm" (this is what makes the SOURCE.md:13 edit test-driven; phase had no explicit assertion) · cost if wrong: cosmetic.
  - Ruling: licence table lists licence file only for FFmpeg and fonts; JS rows have no file column value · because node_modules licence files are not under `licenses/` and the plan lists only those two files · cost if wrong: 13b `[licence-files]` check may want JS licence texts (its scope).
- Type-safety scan: 1 HIGH on tests/integration/app/app-info.test.ts:17 (`env: {}` empty object literal, a value not a type) → false positive, left.
- Needs outside OWNED: none.
- Unblocks: phase 13b (About 0.1.0/0.1.1 check in AC-035/042, `update:check` = `{available:false}`).
- Deferred / known gaps: `-buildconf` shows the build machine's `--prefix=/Users/...` path (accepted by plan Risk). Window width at narrow sizes not visually inspected (only e2e DOM assertions).

Unresolved questions: none.

## Fix round 1 (2026-12-08)
Inputs: code-reviewer-261208-t068-phase-13a-review.md (M-2, L-1, L-4, L-5, L-7, AAA nit). Skipped as instructed: L-2, L-3, L-6, L-8; M-1 and L-6 go to T-070 (global key hooks untouched). Status: completed. All files within OWNED.

Files (all new/edited inside OWNED):
- tests/unit/main/app/app-info-service.test.ts (+timeout / spawn-error first-call tests, it.each for 3 `-buildconf` failure kinds, AAA on parseFfmpegVersion test)
- tests/unit/renderer/about/about-licences.test.ts (reverse check, L-1)
- tests/unit/renderer/about/load-about-info.test.ts (new, 3 tests)
- src/main/app/app-info-service.ts (L-4: `BUILDCONF_FAILED` message "...did not report its build configuration" on the second call; reason detail unchanged)
- src/renderer/features/about/load-about-info.ts (new, 15 lines: try/catch around the invoke, rejection -> `{ok:false, code:'INTERNAL'}`; L-5)
- src/renderer/features/about/AboutDialog.tsx (uses loadAboutInfo; L-7: key listener registered once, `onCloseRef` holds the latest onClose)

RED evidence (scratchpad t068-fix1/red1.txt): 3 failed (`test_appInfo_buildconf_{timeout,nonzero_exit,spawn_error}_returns_..._naming_the_buildconf_step`: `expected 'The bundled ffmpeg did not report its…' to contain 'build configuration'`) + load-about-info.test.ts `Cannot find module .../load-about-info`; green1.txt: 5 files, 48 tests pass. Timeout/spawn-error first-call tests and the L-1 reverse check are new coverage over existing code; their red proof is the mutants below (they pass on the unmutated code by design).
Ruling: L-5 tested via an extracted pure loader, not a component test · because unit project runs `environment: 'node'` with no DOM renderer (vitest.config.mts) · cost if wrong: the `.then(setInfo)` wiring in AboutDialog itself is covered only by the e2e open test.
Ruling: L-7 has no unit test (needs a DOM); behaviour (Escape closes) stays covered by e2e `test_about_dialog_escape_closes` which passed · cost if wrong: a re-registration regression would be invisible, harmless.

Mutants (scratch copy `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t068-fix1/copy`, node_modules symlinked; command `npx vitest run --project unit tests/unit/main/app tests/unit/renderer/about`; base 48 pass, restored 48 pass):
| mutant | result |
|---|---|
| mA: delete the `buildconf.kind !== 'ok'` line (M12) | red, 3 tests (buildconf timeout/exit/spawn-error) |
| mA2: second call reuses NOT_FOUND message (L-4 revert) | red, same 3 |
| mB: delete the `version.kind !== 'ok'` line | red, 3 (nonzero_exit, first_call_timeout, first_call_spawn_error) |
| mB2: first-call reason hard-coded 'exit' | red, 2 (timeout, spawn-error) |
| mC: extra stale row `left-pad` in LICENCE_ROWS (M5) | red, rows_cover_... test |
| mD: loadAboutInfo without try/catch | red, rejected_invoke test |
Real tree untouched: 726 files under `src tests licenses scripts/ffmpeg package.json vitest.config.mts tsconfig*.json` hashed with `shasum -a 256` before the mutants and after; `diff` empty. Lists: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t068-fix1/real-before2.sha, real-after2.sha.

Verification (run after the last edit):
- `npm run typecheck` exit 0 · `npm run lint` exit 0
- `npm run test:unit`: first run exit 1, 214 passed / 1 failed = `tests/unit/main/project/recent-round3.test.ts` (timing threshold: 62 ms vs 50 ms under load, not 13a code); alone exit 0; full re-run exit 0, 215 files / 1779 tests passed
- `npm run test:integration -- tests/integration/app` exit 0, 1 passed
- `npm run e2e:locked -- tests/e2e/about` exit 0, 2 passed
- `npm run gate:release` exit 0 (last, via the lock): `no test hooks in .../out`
- type-safety scan on the 6 changed ts/tsx files: 0 findings. Largest file 122 lines.

Unresolved questions: none.
