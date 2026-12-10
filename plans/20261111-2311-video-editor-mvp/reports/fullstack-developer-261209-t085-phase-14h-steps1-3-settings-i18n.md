## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t085-phase-14h-steps1-3-settings-i18n.md
- Phase: phase-14h steps 1-3 (T-085) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (two deviations below: step 2 needed no code change; no extra unit tests for the new pure helpers)
- Tasks: step 1 i18n coverage + error messages: done · step 2 cache limit from settings: done (already implemented, test + mutant proof added, `cache-manager.ts` not touched) · step 3 Settings + ErrorToast + e2e: done
- Files changed (all within OWNED: yes; no git here, checked by `find -mmin` over src/tests/docs/plans/scripts; the other dev's `src/main/index.ts`, `src/main/security/**`, `startup-switch-guard-wiring.test.ts` are theirs and untouched by me):
  - New: `src/renderer/features/notifications/{ErrorToast.tsx,error-messages.ts,notify-store.ts,index.ts,test-hooks.ts,notifications.css,locales/{vi,en}.json}`
  - New: `src/renderer/features/settings/{SettingsDialog.tsx,settings-actions.ts,settings-model.ts,settings-ui-store.ts,toolbar-actions.ts,index.tsx,settings.css,locales/{vi,en}.json}`
  - New tests: `tests/unit/renderer/i18n-coverage.test.ts`, `tests/unit/main/cache/cache-limit-from-settings.test.ts`, `tests/e2e/settings/settings.spec.ts`
  - Edited: `src/renderer/app/AppShell.tsx` (+4: mount `SettingsHost`, `ErrorToast`), `src/renderer/app/icons.tsx` (+`'settings'`, 8-tooth gear), `tests/unit/renderer/app/icons.test.ts` (NAMES +`'settings'`)
  - Not touched: `cache-manager.ts`, `tokens.css`, `app.css`, `design-tokens.test.ts` (no new token needed), existing locale files (no key was missing).
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Tests: `npm run test:unit` exit 0, 229 files, 1900 passed, 0 failed · e2e: `npm run e2e:locked -- tests/e2e/settings tests/e2e/app tests/e2e/shortcuts tests/e2e/project` exit 0, 70 passed (10 of them the new settings spec) · extra: `tests/e2e/text/toolbar-layout.spec.ts tests/e2e/about tests/e2e/timeline/fade-markers.spec.ts` exit 0, 23 passed (the new toolbar button breaks no layout test) · type-safety scan on 15 changed TS/TSX files: 0 findings.
- RED evidence:
  - `i18n-coverage.test.ts`: `Cannot find module '.../notifications/error-messages'` (suite failed, 0 tests) → 3 passed after `error-messages.ts` + notification locales.
  - `icons.test.ts` with `'settings'` added: `test_icons_every_IconName_has_non_empty_path` and `..._no_fill_colour_literal` failed (`-   "settings"`) → 4 passed.
  - `settings.spec.ts`: 10/10 failed before the UI existed (`locator.click` timeout on the "Cài đặt" toolbar button, `notifyError` hook missing) → 10/10 pass.
  - NOT red-first: `test_i18n_vi_and_en_key_sets_equal_for_every_feature`, `test_i18n_placeholders_match_...` and the three `cache-limit-from-settings` tests passed on arrival, because the behaviour already exists (existing catalogs are paired; media-ipc.ts:21-22 already wires `limitBytes: () => getSettingsSnapshot().cacheLimitBytes` and `wireCacheLimit(onSettingsChanged)`). Sensitivity proven with mutants on copies in the scratchpad (`.../scratchpad/t085/mut/`): cache manager with a constant limit → all 3 cache tests fail ("expected 1000 to be 300", "expected [true,true,true] to equal [false,false,false]"); an en key deleted → key-set test fails; `{disk}` placeholder added in en → placeholder test fails; empty en `DISK_FULL` → ErrorCode test fails; vi `JOB_RUNNING` copied from en → ErrorCode test fails. Unmutated copy: 3 passed.
- Contract: no IPC change (`IPC_CONTRACT_VERSION` untouched). Used existing `settings:get/set`, `cache:getUsage`, `cache:clear`. New renderer-only contract: `errorMessage(code: ErrorCode)` / `errorMessageKey` (`notify.error.<CODE>`, 26 codes, VI + EN), `pushError(code)` in `features/notifications` (index.ts), `ToolbarAction` `settings.open` (group `project`, icon `settings`, `iconOnly: 'always'`, order 5).
- Rulings:
  - Step 2 left `cache-manager.ts` unchanged · because the limit is already read live through `CacheDeps.limitBytes` (media-ipc.ts:21), and the manager is Electron-free by design; calling `readSettings()` (async, disk) inside eviction would be a regression · cost if wrong: PM wanted a literal `readSettings` call in the manager; the new test file still covers the behaviour end to end.
  - Saved language is applied at startup by `SettingsHost` (`settings:get` → `setLocale`) · because nothing in the renderer called `setLocale` before (see comment in toolbar-layout.spec.ts) and "switch language" is useless if it resets on restart (test `..._applied_at_next_start`) · cost if wrong: one `settings:get` at start-up, and the first frame is VI before EN is applied.
  - Settings toolbar button is icon-only (`iconOnly: 'always'`) · because a 5th labelled button in the project group risks the narrow-window overflow tests; name stays in `aria-label`/`title` · cost if wrong: change one field.
  - Toast styling reuses `--danger*`, `--shadow-pop`, `--r-lg` (pairs already contrast-tested); status text in the dialog uses `--tx` · because a new text colour pair would need a `design-tokens.test.ts` entry · cost if wrong: none.
  - Toast: max 3, same code is deduped (timer restarts), auto-dismiss 8 s, close button; not modal so it carries no `aria-modal` and `useModalFocus` does not apply · cost if wrong: 8 s may be too short for some users.
  - Number fields (cache limit GB, autosave s) are text inputs with `inputMode`, parsed with the existing `parseNumber` (accepts "1,5" and "1.5"), committed on Enter/blur; invalid → `aria-invalid`, nothing sent · cost if wrong: swap to `type=number`.
  - Extra e2e tests added in `settings.spec.ts` (owned file): gear icon in project group, restart keeps language, invalid values not saved, Escape returns focus, focus trap, toast (hook `notifyError`, compiled out without `BETO_TEST_HOOKS`). PM's crossfade X-marker check is there with a 0.5 s crossfade: `Crossfade 0.5 s with the previous clip, click to edit` after switching to EN.
  - Gear icon is not from the demo (demo has no gear); generated as an 8-tooth outline + r=2 hole on the 16 grid, rendered once with Quick Look and checked by eye (clear at 256 px; not looked at at 16 px in the app).
- Needs outside OWNED: none.
- Unblocks: 14h steps 4-7 (perf, usability) can run on the full UI; Export dialog can read `defaultQuality`.
- Deferred / known gaps:
  - `defaultQuality` is saved but nothing reads it: `ExportDialog` (`features/export`, not owned) starts from its own default (`export-ui-store.ts`: quality 1). One-line follow-up in the export feature.
  - Pure helpers `settings-model.ts` (`formatBytes`, `parseCacheLimitGb`, `parseAutosaveSec`) and `notify-store.ts` (dedupe, max 3) have no unit tests of their own: only e2e covers them. Reason: OWNED lists exactly three test files; I did not create others. Proposed: `tests/unit/renderer/settings/settings-model.test.ts` and `tests/unit/renderer/notifications/notify-store.test.ts`.
  - `pushError` has no production caller outside Settings yet. The status bar's existing project error (`ProjectPanel`, `projectUi.error`) is NOT moved into the toast, as instructed. Recorded for the 14h UI review: "should the status-bar project error become a toast?" (see question 1).
  - Not looked at: dialog and toast visually in the real window (no screenshot taken; e2e checks behaviour only).
  - Cache usage line after lowering the limit refreshes immediately and once more after 700 ms; a slow eviction would show a stale number until the dialog is reopened.

## Unresolved questions
1. Should the status-bar project error (`ProjectPanel`, `role="alert"` span) move into the error toast? (the 14h UI review item you asked me to record)
   - Khuyến nghị: yes, in a separate small task: route `describeError` results through `pushError` for codes that exist in `notify.error.*` and keep the status bar for the project name/unsaved state; the status bar cuts long text with an ellipsis, a toast does not.
   - Hệ quả nếu chọn sai: if moved wrongly, project errors disappear after 8 s and a user who looked away misses a failed save; if never moved, two different error surfaces stay.
   - Độ tin cậy: medium (60%).
2. Add the two unit test files for the pure helpers (settings-model, notify-store) and extend OWNED to cover them?
   - Khuyến nghị: yes, cheap (about 15 minutes) and the only part of this change without a unit test.
   - Hệ quả nếu chọn sai: if skipped, a regression in byte formatting or toast dedupe is only caught by the slower e2e run.
   - Độ tin cậy: high (85%).
3. Who wires `defaultQuality` into the Export dialog?
   - Khuyến nghị: a follow-up in `features/export` (read `settings:get` when the dialog opens and use `defaultQuality` as the initial `quality`), owned by the export phase.
   - Hệ quả nếu chọn sai: the Settings field is visible but does nothing, which users will read as a bug.
   - Độ tin cậy: high (90%).

## Follow-up
PM rulings applied: Q2 (unit tests for the pure helpers) yes, Q3 (wire `defaultQuality` into the export dialog) yes, Q1 (status-bar error to toast) not now, goes to the 14h UI review.

- Files (all within the widened OWNED):
  - New: `tests/unit/renderer/settings/settings-model.test.ts`, `tests/unit/renderer/notifications/notify-store.test.ts`, `tests/e2e/export/export-default-quality.spec.ts`.
  - Edited: `src/renderer/features/export/ExportDialog.tsx` (87 -> 104 lines; added `useEffect` + `api` import + one `useProjectStore` selector). No other export file touched.
- Q3 wiring: when the dialog mounts it calls `settings:get` and sets the initial quality to `defaultQuality`. Quality picked in the dialog is never written back.
  - Ruling: `defaultQuality` applies only when the project has no usable `lastExport` (null, or its preset no longer fits the aspect) and the dialog is idle · because `lastExport` is the project's own remembered choice and `initialSettings` (`export-model.ts`, not owned) already gives it priority; a dialog reopened on a running export must keep what that export was started with · cost if wrong: a project that exported at Low once will not follow a later change of the Settings default (one line to change if PM wants the default to win).
  - Ruling: the read lives in the dialog (`useEffect` on mount), not in `export-flow.open()` · because `export-flow.ts` / `export-model.ts` are outside OWNED and `open()` is synchronous and unit-tested; cost if wrong: for a few ms after opening the radio shows "Vừa" before switching to the default; a pick made inside that window wins (the update is skipped when quality changed meanwhile).
- RED then green (e2e, `tests/e2e/export/export-default-quality.spec.ts`): before the change `test_export_dialog_opens_with_the_default_quality_chosen_in_settings` and `test_export_changing_quality_in_the_dialog_does_not_change_the_settings_default` failed (`Expected: checked, Received: unchecked` for "Cao (file lớn)"), 2 failed / 1 passed. After: 3 passed. The third test (`..._keeps_the_projects_last_export_quality_over_the_settings_default`) passed before the change on purpose: it guards the existing behaviour.
- Unit tests (written after the code, so no RED; proven by scratch mutants on a copy under `.../scratchpad/t085/mut2/`, never on real files):
  - `settings-model.test.ts` (39 tests): byte formatting (0 B, 1023 B, 1 KB, 1.5 KB / vi "1,5 KB", MB, GB, TB, negative, fractional), `parseAutosaveSec` (1..30 accepted, 0 / 31 / 12.5 / "abc" / "1e1" / "" rejected), `parseCacheLimitGb` (comma and point, 0, 1024 ok, 1025 / -1 / "abc" rejected), format/parse round trip. One first run failed on my own wrong expectation ("1024 TB" vs Intl "1,024 TB"); fixed the expectation, not the code.
  - `notify-store.test.ts` (7 tests, fake timers): code only, dedupe with timer restart, max 3, no timer left for a dropped toast, auto-dismiss at `TOAST_MS`, dismiss cancels timer, unknown id is a no-op (same array).
  - Mutants killed: autosave ceiling 30 -> 31 (`parseAutosaveSec "31" is rejected` fails) · `MAX_TOASTS` 3 -> 4 (2 tests fail) · dedupe line removed (restart-timer test fails) · `formatBytes` step 1024 -> 1000 (`1023 B` fails). Unmutated copy: 46 passed.
- Verification, after the last edit:
  - `npm run typecheck`: exit 0.
  - `npx eslint` on my files (settings, notifications, export/ExportDialog.tsx, app/, the new and edited tests, e2e settings + export): exit 0.
  - `npm run test:unit`: exit 0, 231 files, 1955 passed, 0 failed.
  - `npm run e2e:locked -- tests/e2e/settings tests/e2e/export`: exit 0, 18 passed (10 settings + 3 new export-default-quality + 5 existing export), 0 failed.
  - Type-safety scan of the 4 new/edited files: 0 findings.
- Open: question 1 stays for the 14h UI review. Question 2 and 3 are closed. No new questions.

## Fix round 1
Source: `reports/code-reviewer-261209-t085-settings-i18n-review.md`. PM rulings applied; Q2 (cache 0), Q3 (toast pause), status-bar error, L2 not touched; L4 and M3 left to docs-manager / project-manager.

- **M2, language before first render.**
  - New `src/renderer/features/settings/saved-locale.ts`: `loadSavedLocale(getSettings, timeoutMs = LOCALE_TIMEOUT_MS = 1500)` returns the saved language; `'vi'` on error result, rejection, sync throw, or no answer in 1500 ms; a late answer is ignored; no timer left.
  - `src/renderer/main.tsx`: `start()` awaits it, calls `setLocale`, then `createRoot`. The startup `useEffect` in `settings/index.tsx` and `applySavedLocale` in `settings-actions.ts` are removed (so the old overwrite race is gone). `src/renderer/i18n/**` not touched (`setLocale` already sets `<html lang>` synchronously).
  - RED: `tests/unit/renderer/settings/saved-locale.test.ts` failed on `Cannot find module .../saved-locale`; e2e `test_settings_language_choice_is_applied_at_next_start` failed (hook `firstRenderLocale` absent, 30.9 s timeout). GREEN after the change.
  - Limit, stated honestly: a paint-level "never saw a Vietnamese frame" assertion is not reachable (Playwright attaches after the document has loaded). The e2e asserts the next best thing: `main.tsx` records `getLocale()` right before `createRoot` (test hook `firstRenderLocale`, compiled out of release builds) and it must be `'en'`, plus `<html lang="en">` and the English toolbar.
  - Mutant (copy): timeout fallback returns `'en'` instead of `'vi'` → `..._hung_settings_get_falls_back_to_vi...` fails.
- **M1, test gaps.**
  - Unit `settings-model.test.ts` (now 43 tests): added `1024.0001`, `1024,0001`, `2000` (with `1025`, `-1`, `abc`, `1e3` already there) rejected, and a pin `test_parseCacheLimitGb_renderer_ceiling_equals_the_ceiling_main_clamps_to`: renderer `MAX_CACHE_LIMIT_GB * GIB` equals main `MAX_CACHE_LIMIT_BYTES`. Ruling: main's constant is read from `settings-store.ts` source text (`import.meta.glob(..., { query: '?raw' })` + regex), not imported, because importing it pulled node-only types into the web typecheck (`tsc -p tsconfig.web.json` failed on `node:path` the first time I tried). If the declaration changes shape the test fails with NaN, not silently. Constants not moved. Cost if wrong: regex must be updated if main rewrites that line.
  - Mutants (copy): renderer ceiling 1024 → 1000 and main ceiling `1024 ** 4` → `1000 ** 4` each fail the pin; removing `|| gb > MAX_CACHE_LIMIT_GB` fails 5 tests (`1025`, `1024.0001`, `1024,0001`, `2000`, pin).
  - Dedupe and max 3 were already pinned (`notify-store.test.ts`: dedupe with timer restart, 4th code drops the oldest, 3 timers left, 8000 ms).
  - e2e: new `test_settings_cache_limit_above_1024_gb_is_flagged_and_never_sent` (`2000` then `1024,0001` + Enter): asserts `aria-invalid` and unchanged settings. This one does prove "not sent" for this value: main would clamp and STORE 1 TiB, so unchanged `cacheLimitBytes` means no `settings:set` went out. For `31` / `abc` main rejects, so unchanged settings alone is weak there (noted in a comment); no spy is possible (the preload bridge is frozen and no hook records `settings:set`). It passed on arrival (guard already existed); mutation proof is the unit mutant above.
  - File split (the spec was at 195/200): `tests/e2e/settings/settings.spec.ts` (96 lines: gear, switch to EN, next start, crossfade marker, clear cache) + new `settings-fields.spec.ts` (fields, invalid, 2000, Escape, focus trap, toast) + new `settings-helpers.ts`. Test names unchanged. New files sit in the same owned directory; the PM-named tests stay in `settings.spec.ts`.
- **L1, toast a11y.** The container has `role="region"` + `aria-label`; each toast keeps `role="alert"`; no pause-on-hover. e2e (`getByRole('region', { name: 'Thông báo lỗi' }).getByRole('alert')`) was RED, then green.
- **L5, i18n-coverage.** `>= 12` replaced: the vi file count and the en file count must both equal the folder count derived from the glob (and be > 0). New `test_i18n_every_notify_error_key_belongs_to_an_ErrorCode`. Mutant (copy): a stale `notify.error.OLD_REMOVED_CODE` in both vi and en → only the new test fails (`expected [ 'en: notify.error.OLD_REMOVED_CODE' ] to deeply equal []`), the key-pair test stays green.
- Verification after the last edit:
  - `npm run typecheck`: exit 0.
  - `npm run lint` (full): exit 0.
  - `npm run test:unit`: exit 0, 232 files, 1963 passed, 0 failed.
  - `npm run e2e:locked -- tests/e2e/settings tests/e2e/export tests/e2e/app`: exit 0, 43 passed, 0 failed.
  - Type-safety scan of 19 changed files: 1 LOW, `project as ProjectV1` at `main.tsx:16` (the existing `loadProject` hook, not part of this change); 0 in new code.
- Open: none new.
