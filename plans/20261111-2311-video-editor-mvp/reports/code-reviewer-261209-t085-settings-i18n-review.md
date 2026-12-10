## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npx eslint` on the 12 scoped src/test files, 0 errors; full `npm run lint` not run)
- Build: pass (release build, `BETO_TEST_HOOKS` unset, `electron-vite build` on a scratch copy; `assert-no-test-hooks.ts` on it: "no test hooks", rc 0). `out/` of the repo not touched.
- Tests: 43/43 (vitest: i18n-coverage, cache-limit-from-settings, icons, tests/unit/renderer/lib/*, ipc-contract). Full unit suite, e2e, golden, perf: not run (out/ lock held by another dev; told not to).
- Handoffs: none
- Plan tasks: 3/8 phase-14h todo items (steps 1-3 delivered; step 2 delivered without editing cache-manager.ts, see M3); missing: perf full, AV sync + golden, QuickTime, usability AC-038, whole suite (steps 4-9, out of this scope)

## Scope
- Files reviewed: src/renderer/features/notifications/** (ErrorToast.tsx, error-messages.ts, notify-store.ts, index.ts, test-hooks.ts, notifications.css, locales), src/renderer/features/settings/** (SettingsDialog.tsx, settings-actions.ts, settings-model.ts, settings-ui-store.ts, toolbar-actions.ts, index.tsx, settings.css, locales), src/renderer/app/AppShell.tsx, src/renderer/app/icons.tsx, tests/unit/renderer/i18n-coverage.test.ts, tests/unit/main/cache/cache-limit-from-settings.test.ts, tests/e2e/settings/settings.spec.ts, tests/unit/renderer/app/icons.test.ts. Read for context: src/main/settings/{settings-ipc,settings-store}.ts, src/main/media/media-ipc.ts, src/main/cache/{cache-manager,cache-limit-wiring}.ts, src/renderer/lib/use-modal-focus.ts, src/renderer/i18n/*, docs/API_CONTRACT.md Error codes, docs/design-guidelines.md.
- Base..Head: not a git repo; the dev report's file list is the scope. ExportDialog.tsx and the two new unit test files in flight: not reviewed.
- Scanners: security-scanner 16 files, 0 findings; type-safety-check 16 TS/TSX files, 0 findings.

## Critical
none

## High
none

## Medium

**M1. Dedupe, max 3 and the settings bounds have no test in the repo; the dev report says e2e covers them (T2, T5).**
- Dev report: "Pure helpers ... only e2e covers them". The e2e toast test (`settings.spec.ts:176-195`) raises one toast, then another after dismissal. Nothing pushes the same code twice or four codes.
- `settings.spec.ts:147` `expect(await settingsNow(page)).toEqual(before)` is green even if the renderer sends `31` or `abc` to `settings:set`: main rejects both with VALIDATION_ERROR (`settings-store.ts:72-73`), so state is unchanged either way. Only `aria-invalid` proves the guard.
- The case that matters is the cache upper bound: main does not reject a value above 1 TiB, it clamps and stores it (`settings-store.ts:36`, API_CONTRACT line 148). If `parseCacheLimitGb` lost its `gb > MAX_CACHE_LIMIT_GB` check, 2000 would be saved as 1 TiB and no test goes red. `MAX_CACHE_LIMIT_GB = 1024` (`settings-model.ts:7`) copies `MAX_CACHE_LIMIT_BYTES` of main with only a comment as the link.
- I checked the behaviour in a scratch probe outside the repo (5/5 pass): autosave 1 and 30 accepted; 0, 31, 12.5, "1e1", "" and "abc" rejected; cache 0, 20, "1,5", 1024 accepted; 1024,0001, 2000, -1, "1e3" rejected; toast same code gives 1 toast and restarts the timer (5 s + 5 s still shown, gone at 8 s after the second push); 4 distinct codes keep the newest 3 and the evicted toast's timer is cleared. So the code is right; the problem is that nothing guards it.
- Fix: the in-flight unit files must include exactly these cases (cache 1024 / 1024.0001 / 2000, autosave 0 / 31 / 12.5, dedupe restart, max 3 newest kept, 8000 ms). Add a cache `2000` case to the e2e invalid test, and assert no `settings:set` was sent (or a unit pin that the two limits are equal).

**M2. Saved language is applied after first paint (T5, S1).**
- `src/renderer/features/settings/index.tsx:10` `useEffect(() => void applySavedLocale(), [])` and `settings-actions.ts:11` `if (r.ok) setLocale(r.data.locale);`. `i18n.ts:27` starts at `'vi'`. A user who chose English sees the whole UI in Vietnamese for one IPC round trip at every launch, then it flips. The dev disclosed this ("first frame is VI").
- A second, smaller race: the response of this startup `settings:get` can arrive after the user changed the language in the dialog and overwrite it with the older stored value. Very unlikely (needs a click within the IPC latency), but there is no guard.
- No test covers either. `test_settings_language_choice_is_applied_at_next_start` only waits until "Undo" appears.
- Fix: resolve the locale before the first render (await `settings:get` in `main.tsx` before `createRoot`, fall back to `'vi'` on failure) and drop the effect, or accept the flash and write it down as known.

**M3. Step 2 deviates from the plan text; the unit test does not touch the line that is claimed (T2 shape guard for that line).**
- Plan step 2: "FAIL → sửa cache-manager.ts đọc readSettings().cacheLimitBytes". The dev left cache-manager.ts unchanged. I agree with the ruling: `limitBytes()` is read on every call in `evictToLimit` (`cache-manager.ts:145` `if (total() <= deps.limitBytes()) break;`, `:138` `usage`), and an async `readSettings()` inside eviction would be worse. `media-ipc.ts:21-22` wires `limitBytes: () => getSettingsSnapshot().cacheLimitBytes` plus `wireCacheLimit(onSettingsChanged)`; `settings-store.ts:77-80` updates `current` before listeners run, so eviction sees the new value.
- Mutants of my own on copies in the scratchpad: (a) `deps.limitBytes()` replaced by constant 20000: 3/3 new tests fail (`expected { bytes: 300, limitBytes: 20000 } to deeply equal { bytes: 300, limitBytes: 1000 }`); (b) limit read once at construction: 3/3 fail; (c) unmutated copy: 3/3 pass. So the new test does fail if the manager ignored the live limit.
- What it cannot catch: a change of the `limitBytes` line in `media-ipc.ts` (the test rebuilds the same wiring itself because media-ipc imports `electron`). That line is covered by the existing e2e `tests/e2e/media/cache-limit-setting.spec.ts` (not run by me). The three new tests also overlap `cache-limit-wiring.test.ts` and `settings-snapshot.test.ts`; value added is the real settings.json + real files path.
- Fix: PM updates the phase file wording (step 2 and the Modify list) so the plan no longer promises a cache-manager.ts edit; no code change.

## Low

- **L1. Toast a11y details.** `ErrorToast.tsx:17` `<div className="toast-stack" aria-label=...>` has no role, so the label is ignored by assistive tech (add `role="region"` or drop it). Each toast is `role="alert"` (correct for errors; assertive announcement), no `focus()` call anywhere in the folder, so no focus steal (checked). The close button sits outside the open modal's Tab ring (`use-modal-focus.ts` ring = dialog only), so a toast raised from a failed save in Settings cannot be dismissed by keyboard until the 8 s timer. No pause on hover or focus (`notify-store.ts:24`).
- **L2. Number field commit.** `SettingsDialog.tsx:119,135`: Enter commits, then blur commits again before the first save returns (`settings` not yet updated), so two identical `settings:set` go out; harmless. Escape (`:60`) drops an uncommitted draft with no signal. A save from another field (`:70-72`) clears a still-invalid draft silently.
- **L3. Cache limit 0 accepted.** `settings-model.ts:14` `gb < 0`; hint says "Từ 0 đến 1024 GB". `0` makes `evictToLimit` remove every derived file not busy after each job (`media-ipc.ts` wiring), so proxies are rebuilt on every use. See Question 2.
- **L4. Doc drift.** `docs/design-guidelines.md:106` says "lists the 35 shapes"; `IconName` now has 36 (`icons.test.ts` comment says 36). docs-manager item; the new Settings dialog and toast are not in the guidelines either.
- **L5. Test details.** `i18n-coverage.test.ts:25` `toBeGreaterThanOrEqual(12)` is a magic number (14 pairs exist); no reverse check that a `notify.error.<X>` key still has an `ErrorCode` (stale key after a code is removed passes). `applySavedLocale` swallows a `settings:get` failure without a log (`settings-actions.ts:11`), documented as intended.

## Checked and clean (as asked)

- **i18n coverage.** `i18n-coverage.test.ts:4` imports `ERROR_CODES` from `src/shared/ipc-error-codes` (26 codes, same list `ipc-contract.test.ts` pins to API_CONTRACT "Error codes"; that test is in my 43). Each code is looked up through the toast's own `errorMessage`, checked non-empty in `catalog.vi` and `catalog.en`, not equal to the key, not equal across languages, no raw `{x}` or CODE_NAME. The key-pair test uses the glob `{app,features/*}/locales/{vi,en}.json` which is the same set as `i18n.ts:24` (`../app/locales/*.json`, `../features/*/locales/*.json`); I counted 14 vi and 14 en files on disk. A locale file with no partner is reported. The placeholder test is a bonus. Sentences carry no path or raw code (`error-messages.ts` header). Messages read correctly in VI and EN for all 26 codes.
- **Settings validation, main side.** `settings:set` → `writeSettings` → `store.write` (`settings-store.ts:68-73`): patch must be a plain object, unknown key or invalid value gives VALIDATION_ERROR with the field list; autosave int 1..30; quality 0/1/2; locale vi/en; cache int ≥ 0, clamped to 1 TiB on write. Renderer sends only a parsed value, nothing on invalid input (`SettingsDialog.tsx:76-79,87-90`). Autosave is read live by `use-autosave.ts:17` on each schedule.
- **Toast.** Dedupe by code with timer restart, max 3 (newest kept, evicted timers cleared), `TOAST_MS = 8000`, `role="alert"`, not modal, no `aria-modal`, so `useModalFocus` and the T-070 scan do not apply. Behaviour verified by my probe (see M1).
- **Modal focus.** `SettingsDialog.tsx:23` `useModalFocus<HTMLDivElement>()`, `ref` on the `role="dialog" aria-modal="true"` element (`:104`); `test_modalFocus_every_aria_modal_dialog_file_uses_useModalFocus` passes. Because the dialog carries `aria-modal`, the shortcut guard (`modal-open-guard.ts`) blocks the global key hooks while a field has focus. Escape returns focus to the toolbar button (e2e, not run by me).
- **Colour literals.** `rg` for `#hex`, `rgb(`, `hsl(` over notifications/ and settings/: 0 hits; CSS uses `--danger*`, `--shadow-pop`, `--r-lg`, `--s1`, `--line`, `--scrim`, `--tx*`. Contrast pairs already tested. Icon paths: no colour literal (icons test passes). Hits elsewhere in src/renderer are the text rasteriser's content colours, not UI.
- **IPC contract.** `src/shared/ipc-contract.ts:10` `IPC_CONTRACT_VERSION = 4`; no channel added; ipc-contract test passes.
- **Test hooks.** `notifications/test-hooks.ts` uses `registerTestHook`, whose body is `if (__TEST_HOOKS__)` (`register-test-hooks.ts:5`), the same gate as timeline, project, text and preview hooks; it is imported from `ErrorToast.tsx:6` like `project/index.tsx` and `preview/index.tsx` do. `gate:release:unlocked` = clean-out + `electron-vite build` + `check:test-hooks`; the checker (`assert-no-test-hooks.ts:7`) matches only `__beto(Main)?Test|__TEST_HOOKS__`, so a hook is found only by those markers, not by its name. My scratch release build: checker rc 0 and `rg notifyError` over `out/renderer/assets/*.js` gives 0 hits, so the hook is fully removed. Same-pattern hooks are not a new risk.
- **File size.** SettingsDialog.tsx 164 lines, settings.spec.ts 195; both under 200 (the spec is within 5 lines of the cap; the next test added there needs a split).

## Tech debt
- `SettingsDialog.tsx:119,135`: two 300-column JSX lines; a small `NumberField` component would remove the duplicated draft/invalid/commit logic (`:74-91`) and make M1 and L2 testable. Not urgent.
- `settings-model.ts:7` duplicate of main's cache ceiling; move the constant to `src/shared` when contract v5 is opened.

## Declined to judge
- Visual look of dialog and toast, gear icon at 16 px in the real window: needs e2e/screenshot; not run (lock) and the dev did not look either.
- Whether the status-bar project error should become a toast (dev question 1): product decision, not in steps 1-3.
- Quality of the e2e spec at runtime (70 + 10 passed per dev report): I did not run e2e.
- `defaultQuality` consumer in `ExportDialog.tsx`: in-flight follow-up, excluded by the caller.

## Positive observations
- Toast stores an `ErrorCode`, not text, so a language switch re-renders it (`notify-store.ts` header, `ErrorToast.tsx:21`).
- Settings failure path puts the stored value back and raises a toast instead of silently keeping a value that was not saved (`SettingsDialog.tsx:70-72`).
- The cache test uses the real settings store and real files, and goes red on both a constant limit and a limit frozen at construction.

## Recommended actions
1. M1: make sure the in-flight unit files pin dedupe, max 3, 8000 ms, and the 1024 / 2000 GB and 0 / 31 / 12.5 s cases; strengthen the e2e invalid test with `2000` and a "no settings:set sent" check. Re-review when they land.
2. M2: decide on the startup language (await before first render, or accept and document).
3. M3: PM updates the phase 14h step 2 text and Modify list to match what was done (no cache-manager.ts edit).
4. L1 a11y fixes (role on the stack; consider pause on hover/focus), L4 docs update.

## Questions for the user

1. Should the saved language be applied before the first render (await `settings:get` in `main.tsx`), instead of after it?
   - Khuyến nghị: yes, await with a fallback to `'vi'` when `settings:get` fails; the cost is one IPC round trip before the window paints.
   - Hệ quả nếu chọn sai: if not, every English user sees Vietnamese for a moment at each launch and a click inside that moment can be overwritten by the older stored language; if yes with no fallback, a failing `settings:get` leaves a blank window.
   - Độ tin cậy: trung bình (65%); the flash is certain (`i18n.ts:27` + `index.tsx:10`), its visibility depends on IPC latency, which I did not measure.

2. Should a cache limit of 0 GB be allowed?
   - Khuyến nghị: set the minimum to 1 GB in the dialog (main keeps accepting 0 so the schema does not change), or ask for confirmation at 0.
   - Hệ quả nếu chọn sai: if 0 stays, a typo makes the app delete and rebuild proxies after every job and slows preview; if the minimum is 1 GB, a user who wants "no cache" cannot say so.
   - Độ tin cậy: trung bình (60%); eviction behaviour at 0 is shown by test `test_cache_limit_zero_in_settings_evicts_everything_not_in_use`, the product intent is not in the spec (spec says only "giới hạn cache").

3. Should a toast pause its 8 s timer while hovered or focused, and stay until dismissed for codes with a required action (`DISK_FULL`, `FFMPEG_NOT_FOUND`)?
   - Khuyến nghị: pause on hover/focus only; keep 8 s auto-dismiss for everything else (cheap, no new state).
   - Hệ quả nếu chọn sai: if never paused, a user who looks away misses a failed save or a full disk (the dev raised the same worry for the status-bar error); if sticky, errors pile up to the 3-toast cap and cover the status bar.
   - Độ tin cậy: thấp (45%); no toast spec in `docs/design-guidelines.md`.
