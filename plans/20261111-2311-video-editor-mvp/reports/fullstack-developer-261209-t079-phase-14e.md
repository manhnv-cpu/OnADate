## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261209-t079-phase-14e.md
- Phase: phase-14e-inspector-vi-decimals-fade-groups-effects-first · Plan: plans/20261111-2311-video-editor-mvp · Status: completed (global lint/unit red only from 14g files, see Verify)
- Tasks: number-format + unit: done · NumberField text/decimal: done · Effects order 5: done · group headings visible: done · new e2e + fix :53: done · number-field regression: done
- Files changed (all within OWNED: yes; no git here, so list is from my edits):
  - new src/renderer/i18n/number-format.ts (24 lines)
  - new tests/unit/renderer/number-format.test.ts (7 tests)
  - src/renderer/features/text/fields.tsx (NumberField rewritten; now 191 lines)
  - src/renderer/features/text/text.css (+2 rules: `.tx-section h4`, `.tx-field-number` 72px right-aligned tabular-nums)
  - src/renderer/features/effects/inspector-section.tsx (order 40 -> 5, comment)
  - src/renderer/features/effects/EffectsInspector.tsx (two `<h4>`, `aria-labelledby`)
  - tests/e2e/effects/effects-inspector.spec.ts (:53 '1.5' -> '1,5', +2 tests)
  - AudioInspector.tsx: not edited (title and fields unchanged, as the phase says)
- Verify:
  - Typecheck: `npm run typecheck` exit 0
  - Unit: `npm run test:unit` exit 1, 1857 passed / 1 failed. The failure is `use-modal-focus.test.ts > test_modalFocus_every_aria_modal_dialog_file_uses_useModalFocus` (7 dialogs not yet on the hook): 14g's work, not mine. number-format: 7/7 pass.
  - Lint: `npm run lint` exit 1, one error: `src/renderer/lib/use-modal-focus.ts:59 react-hooks/refs`: 14g's file, not touched by me. No lint finding in my files.
  - e2e: `npm run e2e:locked -- tests/e2e/effects/effects-inspector.spec.ts` exit 0, 5 passed. Regression `... tests/e2e/effects tests/e2e/audio tests/e2e/text tests/e2e/subtitles` exit 0, 40 passed.
  - `rg 'type="number"' fields.tsx`: no output. Colour literals in CSS outside tokens.css: 0 hits. (`rg` over all of src/renderer finds 4 pre-existing hex in `.ts/.tsx` canvas/default-style code, none in my files.)
  - Type-safety scan on 4 changed TS files: 0 findings.
  - Not run: full e2e, gate:release (per brief).
- RED evidence: unit `number-format.test.ts` failed before impl (module `number-format` not found, "no tests") -> 7/7 pass. e2e before impl: 3 failed: `set_colour_then_reset...` (Expected "1,5", Received "1.5"), `vi_shows_decimal_comma_and_accepts_comma_input`, `video_clip_effects_before_audio...` (Expected true, Received false) -> all 5 pass after. Raw logs: /private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/red-unit.txt, red-e2e.txt, green-e2e1.txt, green-e2e2.txt
- Contract: `formatNumber(value, locale): string`, `parseNumber(text): number | null` in src/renderer/i18n/number-format.ts. `NumberField` props unchanged except `step` is now optional and unused.
- Rulings:
  - Ruling: `NumberField` keeps accepting `step` but ignores it · because callers (TextStyleFields, Audio, Effects, not in OWNED) pass it and Q3 defers the up/down keys · cost if wrong: add key handling later; no caller change needed.
  - Ruling: `parseNumber` rejects exponents ("1e5") and "Infinity", which the old `Number(text)` accepted · because spec lists only plain decimals with one separator · cost if wrong: one regex tweak.
  - Ruling: extra unit tests added for no thousands separator and "-0" -> "0" · because both are stated or implied in the interface comment · cost if wrong: none.
  - Ruling: `.tx-section h4` style (12px, 600, `--tx2`) added in text.css for the new headings · because the phase asks the titles to show but gives no style; tokens only · cost if wrong: one CSS line.
- Needs outside OWNED: none
- Unblocks: 14f (needs 14d and 14e), 14h
- Deferred / known gaps: audio fade fields have no `role=group` wrapper (phase does not ask for one; the test checks the `audio-inspector` section). Up/down keys in number fields (Q3) and audio-fade on video clips (Q4) stay deferred as decided.

## Open questions
- Lint/unit are red from 14g's in-flight files (`use-modal-focus.ts`, 7 dialogs). Khuyến nghị: tester re-runs `npm run lint` and `npm run test:unit` after 14g lands; do not judge 14e on the current global result. Hệ quả nếu chọn sai: a red global gate may be wrongly blamed on 14e, or a real 14e regression hidden behind it. Độ tin cậy: cao (my files lint clean, all 14e tests green, failing test and lint error are both in 14g's file).

## Fix round 1 (review §14e M1)
- Status: completed. Code unchanged: `number-format.ts` already implements the intended policy; only the test grew (7 -> 10 tests, 3 new cases).
- Pinned policy (in `tests/unit/renderer/number-format.test.ts`):
  - `test_parseNumber_accepts_bare_leading_separator_and_sign_forms`: ".5", ",5" -> 0.5; "-.5", "-,5" -> -0.5; "+1" -> 1.
  - `test_parseNumber_accepts_trailing_separator_as_whole_number`: "1," and "1." -> 1.
  - `test_parseNumber_rejects_lone_separator_lone_sign_and_inner_space`: ",", ".", "-", "+", "-,", "1 5" -> null.
- Mutant A proof (regex `/^[+-]?\d+[.,]?\d*$/`, scratch `.../scratchpad/mutA`, own minimal vitest config, node_modules symlinked): 1 failed / 9 passed, the bare-leading-separator test goes red (log `scratchpad/fix1-mutA.txt`). Control with the unmutated copy in the same harness: 10/10 pass (`fix1-ctrl.txt`).
- Repo files unchanged by the mutation run, sha256 before = after:
  - `src/renderer/i18n/number-format.ts` b33ca27b92d587f5d65a8414926a3ced20d29ac6fae6513236de0403a7ef00d6
  - `tests/unit/renderer/number-format.test.ts` cbbde79944651797d481cc615c7376ddd52e0695a4f6ce4dabeb5e75df987326 (hash taken after adding the new tests, before the mutation run)
- Verify: `npm run typecheck` exit 0 · `npm run lint` exit 0 · `npx vitest run tests/unit/renderer/number-format.test.ts` exit 0, 10 passed · `npm run test:unit` exit 0, 224 files / 1865 tests passed (14g has landed, earlier red gone). e2e not re-run: no code change.
- L1 (dead `step` prop, fields.tsx 191 lines): no change now, split when next edited. L2/L3 accepted.
- Open questions: none.
