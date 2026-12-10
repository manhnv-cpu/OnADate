## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t102-transport-shortcut-titles.md
- Phase: phase-14b step 6 (T-102) · Plan: plans/20261111-2311-video-editor-mvp · Status: completed
- Tasks: new *Title keys vi+en: done · Transport.tsx titles: done · unit test: done · e2e test: done
- Files changed (no git; all within OWNED: yes): src/renderer/features/preview/Transport.tsx (51 lines, 3 `title` attrs), locales/vi.json (+4 keys), locales/en.json (+4 keys), NEW tests/unit/renderer/preview/transport-shortcut-titles.test.ts, NEW tests/e2e/preview/transport-shortcut-titles.spec.ts
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, 233 files / 1981 passed · e2e: `npm run e2e:locked -- tests/e2e/preview` exit 0, 18 passed · Not run: gate:release (per brief), full e2e (outside preview)
- RED evidence (before any source edit, against the unchanged code): unit `test_transportTitles_{vi,en}_catalog_has_the_shortcut_texts` failed (`expected { playTitle: undefined, …(3) } to deeply equal { playTitle: 'Phát (Space)', …}`), exit 1, 2 failed | 3 passed. e2e `...in_vi...` and `...in_en...` failed (`Expected: "Phát (Space)" Received: ""`, `Expected: "Play (Space)" Received: ""`), exit 1. After impl: 5/5 unit, 2/2 e2e (18/18 in the preview dir). Raw output in scratchpad: red-unit.txt, red-e2e.txt, green-unit.txt, green-e2e.txt, unit-full.txt.
- Contract: locale keys `preview.playTitle` / `pauseTitle` / `stepBackTitle` / `stepForwardTitle` (vi: "Phát (Space)", "Tạm dừng (Space)", "Lùi một khung (←)", "Tiến một khung (→)"; en: "Play (Space)", "Pause (Space)", "Previous frame (←)", "Next frame (→)"). aria-label keys and values unchanged (guarded by test). Catalog is untyped `Record<string,string>` merged by glob, so no type/registry change needed.
- Rulings:
  - Symbols Space/←/→ confirmed against `resolveTransportKey` (`' '`, ArrowLeft, ArrowRight); the unit test asserts it · cost if wrong: none.
  - Component wiring checked in e2e, not unit · because vitest env is `node` and `useT`/`usePlayback` use `useSyncExternalStore` without a server snapshot, so `renderToStaticMarkup` of Transport throws; unit covers catalog texts + aria keys + key mapping · cost if wrong: none.
  - en e2e uses the saved-setting + `relaunch` pattern from `timeline-controls-layout.spec.ts` (the preview suite had no en injection).
  - RED run done on the unchanged real files, so no negative control on real source was needed (guideline line 29 respected; no in-place revert).
- Needs outside OWNED: none
- Unblocks: closes the 14b step 6 gap listed in fullstack-developer-261209-t078-phase-14b.md (Deferred)
- Deferred / known gaps: none

## Unresolved questions
1. The old `title` on step buttons was the plain label; it is now the hint text. Anyone matching those buttons by `title` (not aria-label / testid) would break; I found none in tests/src (rg on `preview.stepBack`).
   - Khuyến nghị: keep as is; locate buttons by testid/aria-label.
   - Hệ quả nếu chọn sai: a hidden title-based locator would fail, one-line fix.
   - Độ tin cậy: cao.
