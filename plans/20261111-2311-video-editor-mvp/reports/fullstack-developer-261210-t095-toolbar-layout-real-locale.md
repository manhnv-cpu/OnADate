## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261210-t095-toolbar-layout-real-locale.md
- Phase: T-095 · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: T-095 step 1 text swap replaced by real locale: done · step 2 English assertions: done · step 3 names: unchanged · step 4 vi isolation: done · step 5 verify: done · step 6 negative control: done
- Files changed: tests/e2e/text/toolbar-layout.spec.ts (192 lines), all within OWNED: yes (no git here; sha256 before = d61ad029...bf54, after = 0ce69a0b...04b7; unchanged by the controls)
- Typecheck: npm run typecheck exit 0 · Tests: npm run e2e:locked -- tests/e2e/text/toolbar-layout.spec.ts exit 0, 11 passed, 0 failed · Lint: npm run lint exit 0 · Not run: other specs (not needed, one file touched)
- RED evidence: the new English assertions fail when the settings:set step is removed (negative control below), pass with it
- Contract: none changed
- Rulings: see below
- Needs outside OWNED: none · Unblocks: closes T-093 Q2 · Deferred: none

## What changed
- Header comment: stale "no locale switch yet" replaced by the T-095 note.
- Removed viToEn() and the .btn-label textContent swap. Added catalog(dir, locale, key): reads the real src/renderer/<dir>/locales/<locale>.json, throws if the key is missing. Dropped unused fs imports (existsSync, readdirSync).
- Added restartInEnglish(), same steps as timeline-controls-layout.spec.ts: settings:set { locale: 'en' } -> app.close() -> relaunch (project-helpers) -> reopen textProject -> assert html lang = en.
- En case: restartInEnglish, then resize(width, 700), then assert the app is English, then the same measure + thresholds (rows 1, <= 48 px, scrollWidth <= clientWidth, page <= window, one-line labels). Nothing loosened.
- English assertions (from catalog): .btn-pri accessible name and .btn-label text = features/export en "export.open" = "Export"; "Add text" (features/text en "text.add") button count 1 and its .btn-label text; no button named the vi export string ("Xuất video").
- Test names unchanged. Other tests untouched.

## Verify
Command: npm run e2e:locked -- tests/e2e/text/toolbar-layout.spec.ts · rc 0 · "11 passed (7.7s)" · log /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/e2e-run1.log
LAYOUT en lines (all rows 1, toolbarHeight 48, scrollWidth = clientWidth, pageWidth = windowWidth):
- toolbar-en-1100x700 {"rows":1,"toolbarHeight":48,"scrollWidth":1100,"clientWidth":1100,"pageWidth":1100,"pageHeight":700,...}
- toolbar-en-1280x700 {"rows":1,"toolbarHeight":48,"scrollWidth":1280,"clientWidth":1280,"pageWidth":1280,"pageHeight":700,...}
- toolbar-en-1440x700 {"rows":1,"toolbarHeight":48,"scrollWidth":1440,"clientWidth":1440,"pageWidth":1440,"pageHeight":700,...}
STOP rule not triggered: real English stays one row, 48 px, no overflow. No CSS or src touched.
Isolation: launchApp in beforeEach creates fresh mkdtemp userData per test, so the en relaunch cannot leak. Confirmed by the log: vi cases that run after en cases still report vi labels in the app (the vi 1280x700 and 1440x700 tests pass the same thresholds; vi assertions in the other tests, e.g. name 'Xuất video', pass after en tests).

## Negative control
Scratch copies in /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/ctl (imports made absolute, node_modules symlinked to the repo's, own playwright config with project e2e), run through the locked script: npm run e2e:locked -- --config /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/ctl/pw.config.ts -g "_in_en_" · rc 1 · 6 failed. Log: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/ctl/run.log
- ctl-a (settings:set line removed): 3 en tests fail at the lang check: Expected "en", Received "vi" (html lang="vi").
- ctl-b (settings:set and lang check removed): 3 en tests fail at the label assertion: toHaveAccessibleName Expected "Export", Received "Xuất video".
Repo spec sha256 after controls: 0ce69a0be247fe2ccac3d5b824b72ccf91a1b899cbb2e45efbad788b594b04b7 (same as before the controls, recorded in /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/ctl/sha-before.txt).

## Rulings
- Ruling: second element checked is "Add text" (insert group), not "Import SRT" · because the SRT label is hidden below 1280 px (existing test), the insert group label shows at all three widths so the visible label can be asserted at 1100 too · cost if wrong: none, one more key can be added.
- Ruling: vi cases left without a lang assertion · because the step asked only for isolation, which fresh userData gives; adding one is cheap if wanted · cost if wrong: none.

## Unresolved questions
- Should the vi cases also assert html lang = vi explicitly? Khuyến nghị: not now, isolation is structural (fresh userData per test). Hệ quả nếu chọn sai: a future shared-userData change could leak en into vi tests unnoticed. Độ tin cậy: cao.
- Each en test now costs about 6 s (close + relaunch); 3 en tests. Khuyến nghị: accept. Hệ quả nếu chọn sai: slower suite by about 12 s. Độ tin cậy: cao.
