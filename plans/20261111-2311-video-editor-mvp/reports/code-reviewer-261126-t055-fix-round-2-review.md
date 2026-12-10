## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean
- Typecheck: pass (`npm run typecheck` rc 0)
- Lint: pass (`npm run lint` rc 0)
- Build: not run (tester owns build/e2e in parallel)
- Tests: targeted `npm run test:unit -- tests/unit/shared/ipc-contract.test.ts tests/unit/renderer/preview` rc 0, 165/165 in 24 files (full suite, integration, e2e, perf: not run by me, per brief)
- Handoffs: none
- Plan tasks: 12/13, missing: step 11 (golden, P09 steps 1-3 not coded; unchanged since round 0)

Medium 1 of round 1 is closed per owner decision B. N4, N10, N11 and "premultiply always true" are all red now. No Medium or High finding; only Low notes below.

## Scope
- Files reviewed: `src/shared/ipc-schemas.ts` (read in full), `tests/unit/shared/ipc-contract.test.ts` (tail :120-170 plus the stillFrame test), `tests/unit/renderer/preview/{frame-renderer-capture.test.ts, still-frames-cache.test.ts, still-frames-scheduling.test.ts, still-frames-harness.ts, gl-compositor-upload.test.ts}` (all in full), `docs/API_CONTRACT.md` :59 and :167 plus the relink and ensureDerived rows. Read for the mutants: `frame-renderer.ts:96-115`, `gl-upload.ts`, `gl-compositor.ts`.
- Base..Head: no git. RANGE = files named in the brief. Baselines: my round-0 scratch copy `.../scratchpad/rv/w` (pre-S-03 schema) and round-1 copy `.../scratchpad/rv2/w` (old 214-line `still-frames-cache.test.ts`).
- Scanners: security 0 findings on 8 files. Type-safety 7 files: 1 high, `src/shared/ipc-schemas.ts:28` `Object.keys(properties)`, pre-existing and not in the changed lines (same as rounds 0 and 1). 3 low `as` casts in test fakes (`still-frames-harness.ts:18`, `gl-compositor-upload.test.ts:9,11`); none is `any` or `as unknown as`. Confirmed by reading: false positives for this review.
- Mutants run in a scratch copy of the CURRENT repo, `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/r2b/w` (script `../mut.py`, output `../mut.out`). Before the mutants, the 4 mutated files were `cmp`-identical to the repo and 165/165 were green in the copy; each mutant was restored from the repo file, and the copy's files were `cmp`-identical again afterwards.

## Critical
none

## High
none

## Medium
none

## Low

1. N4 test coupling, `tests/unit/renderer/preview/frame-renderer-capture.test.ts:64-68`:
   `void settled.then(() => undefined).then(() => void (evicted = true)); // runs right after the capture's own continuation`
   The eviction is timed by microtask hop count against `await stills?.ensure(...)` at `frame-renderer.ts:108`. Judgement: acceptable, keep it. The test is red on 3 mutants (below) and the coupling can only fail in the loud direction. If `capture` takes more ticks to resume (a thenable, an extra `await` before the check), eviction runs first, `get` returns `undefined`, and `capture` throws `PREVIEW_STILL_FAILED`, so the test goes red, not green. The dev's open question 1 worries about a vacuous pass; I could not construct one. A fake-green would need the capture to resume before the eviction AND draw a layer-less PNG, and the assert on `stillWidths: [1920]` forbids that.
   Optional, not needed now: a hop-count-free version evicts on a microtask queued by the first `get` call (`get: () => { queueMicrotask(() => { evicted = true; }); return evicted ? undefined : kept; }`). Any yield between the last `get` and the draw would then bite, whatever `ensure` returns. Do it only if a refactor of `ensure` makes the current test flaky. Same class as review-lessons T2/T5 (negative control kept alive by timing).
2. `tests/unit/shared/ipc-contract.test.ts:121-134` checks schema acceptance only (the dev says so too). `media:ensureDerived` skipping an unusable path per asset is not exercised through `derived-service`. This is the same as round 1; the claim in `ipc-schemas.ts:38-39` ("ensureDerived skips an unusable path per asset") is the round-1 evidence (`derived-service.ts:53`), unchanged by this diff. Not a blocker.
3. Carry-over (unchanged, not in this diff): round-1 Low 2 (overlay bitmaps held across `ensure`) goes in P10's brief; round-1 Low 5 (`want([r, r])` decodes twice) open.

## Tech debt
none new.

## Declined to judge
- Whether a length cap (not an absolute-path rule) on `originalPath` for the three cold channels is worth adding as hardening: the owner chose B, and main's path guard refuses the path later. Set aside as a decision already made (dev open question 2).
- The e2e and integration effect of the schema narrowing: the tester runs them.

## Check list (the 12 items, short)
1 correctness, 2 races, 3 error handling, 4 data: clean, no production logic changed except the schema. 5 type safety: scanner above, schema still validates at the boundary. 6 tests: see the evidence below; every changed behaviour has a test red on a mutant. 7 integration: `asset` const is used by 3 channels only, `stillAsset` by 1 (`rg`); unit run covers the consumers. 8 observability: n/a. 9 quality: all files under 200 lines (`wc -l`: schemas 113, ipc-contract test 170, capture 74, cache 96, scheduling 96, harness 33, upload 68). 10 plan: 12/13. 11 security: scanner clean; S-03 now matches decision B. 12 performance: n/a. Review-lessons: T1 (fixtures: the harness keeps the 2 shapes, good asset and bad asset in one array for the array channels, so a batch-level reject is caught), T2 (negative controls, all red below), T3 (files are under `tests/unit`, which the `unit` project runs; checked by the targeted run picking all 24 files), T4/T6 (the `it.each` over 3 channels at `ipc-contract.test.ts:121` uses `%s` titles; all 3 titles appeared in the failure lists of B2/B3/B4/B5 in full, so no truncation seen), V2 (cap respected).

## Evidence

### Medium 1 closed per decision B
- Diff of `ipc-schemas.ts` against my round-0 copy (pre-S-03): only the comment (:34-38), the new `stillAsset` (:40) and `'media:stillFrame': obj({ asset: stillAsset, ...` (:73). Lines for `media:ensureDerived` (:66), `media:relinkCheck` (:74), `media:relinkSearch` (:75) and `assets` (:41) are textually identical to round 0.
- Behaviour probe, same inputs through `validateRequest` on both copies (`tests/unit/probe.test.ts`, scratch only; `originalPath` values `""`, `rel/x.mp4`, `C:\x.mp4`, `file:///x.mp4`, `/ok.mp4`, 5001-char path, NUL path):
  - round-0 copy: all 7 values accepted on all 4 channels.
  - current: `check`, `search`, `derived` accept all 7 (same as round 0); `media:stillFrame` accepts only `/ok.mp4`, rejects the other 6.
- Controls (all red, `mut.out`): B1 `asset: stillAsset` -> `asset` in stillFrame: `test_ipcSchema_stillFrame_rejects_relative_or_overlong_originalPath` fails. B2 strict asset on all four: the 3 `..._accepts_relative_originalPath_for_relink_and_derived` tests fail (3 failed). B3 strict on relinkCheck only, B4 on ensureDerived only, B5 on relinkSearch only: exactly the matching one test fails each.
- Doc: `API_CONTRACT.md:59` (stillFrame row): "`asset.originalPath` phải là đường dẫn tuyệt đối (bắt đầu bằng `/`), dài tối đa 4096 ký tự, không chứa NUL", and `VALIDATION_ERROR` lists the same three causes. `:167` (Changelog v3): "`asset.originalPath` của kênh này phải là ... Chỉ thêm kênh; các kênh khác không đổi." The relink and ensureDerived rows still say `MediaAsset` plain, which now matches the code. Doc and code agree. `IPC_CONTRACT_VERSION` unchanged, Changelog row for version 3 exists (the test at `ipc-contract.test.ts:137` passes).

### Split test files
- Title extraction (`rg -o "(it|describe)\('[^']*'"`) on the round-1 214-line file vs the two new files: 14 titles each, `diff` empty, `uniq -d` empty (no duplicate, no loss).
- Body check: every non-blank line of the old file (`sort -u`) is present in cache + scheduling + harness except the file header comments, the old imports and the `S`/`asset`/`req`/`setup` definitions, which moved to `still-frames-harness.ts` (verbatim, `export`ed). So bodies are verbatim.
- Fake timers `beforeEach/afterEach` are present in both files (`still-frames-cache.test.ts:9-10`, `still-frames-scheduling.test.ts:6-7`). The harness has no shared mutable state: `made` and `pending` are created per `setup()` call.
- Line counts: 96 / 96 / 33.

### Mutants (scratch copy, targeted unit run of the 24 files)
| Mutant | Result | Test that went red |
|---|---|---|
| N4 `await Promise.resolve();` before `return gl.renderToDataUrl(` | red, 1 failed | `test_frameRenderer_capture_draws_in_the_same_task_as_the_missing_still_check` |
| N4b same yield between `ensure` and the `get` check | red, 1 failed | same test |
| N4c two yields before the draw | red, 1 failed | same test |
| N10 `premultiply` -> `false` in `gl-upload.ts` | red, 1 failed | `test_glCompositor_overlay_bitmap_is_uploaded_premultiplied_and_a_video_layer_is_not` |
| N12 "premultiply always true" (`pixelStorei(..., true)`) | red, 2 failed | the same test, plus the existing `test_glCompositor_layer_with_still_draws_full_frame_quad_from_still_texture` |
| N12b video layer call passes `true` (`gl-compositor.ts:128`) | red, 1 failed | the premultiply test |
| N11 `onError();` removed in `gl-upload.ts` | red, 1 failed | `test_glCompositor_upload_that_throws_is_counted_and_skips_the_layer` |
| N11b `countError` body `void 0` | red, 1 failed | same |
| N11c catch returns `true` | red, 1 failed | same |
| B1..B5 (schema, above) | red | see above |

14 mutants, 14 red. Round-1 gaps N4, N10, N11 are closed.

## Positive observations
- Decision B was applied with a minimal change: one new const, one use site, and the 3-channel `it.each` asserts the permissive behaviour with a good and a bad asset in one array, so a batch-level rejection would be caught.
- The upload test file carries its own control (`..._upload_that_works_counts_no_error`), so the throwing test cannot be green by a broken fake.

## Recommended actions
1. Nothing blocks the merge of this round. Low 1 is optional; keep the N4 test as is.
2. `project-manager`: plan step status as in round 1 (steps 0-10 and 12 with evidence, step 11 without). The security-auditor's re-check of S-01..S-03 must cover decision B (stillFrame strict only) before DONE.
3. Tester runs the full suite and e2e (not done by me).

## Questions for the user
1. Keep the N4 test timed by microtask hop count, or switch to the hop-count-free variant (eviction queued by the first `get`)?
   Khuyến nghị: keep as is; switch only if a refactor of `ensure` makes it flaky.
   Hệ quả nếu chọn sai: if kept and `ensure` later changes shape, the test goes red (a false alarm to fix by hand, not a missed bug); if switched now, a few lines of churn for no present gain.
   Độ tin cậy: cao (3 mutants N4/N4b/N4c red; the failure direction was reasoned from `frame-renderer.ts:108-111` and confirmed by N4b).

## Đã thay đổi
Only this report. No code, test, doc or plan file edited. Scratch (copy, scripts, logs): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/r2b/`; a probe test file was also written into the old scratch copy `.../scratchpad/rv/w/tests/unit/probe.test.ts`. One slip: a stray shell redirect created `/tmp/_ignore_none` (1044 B, a sorted list of test titles, harmless; I could not remove it under the no-`rm` rule, the caller may delete it). Repo untouched: `find . -newer <stamp>` (excluding node_modules, out, test-results, .git, .vitest) printed nothing.

## Đã kiểm chứng
- `npm run typecheck` rc 0; `npm run lint` rc 0; targeted unit run rc 0, 165 passed, 24 files (`r2b/unit.log`).
- 14 scripted mutants in a scratch copy of the current repo, all red (`r2b/mut.out`).
- Schema behaviour table, round-0 copy vs current, by `validateRequest`.
- Split files: titles diff and line coverage diff against the round-1 copy; `wc -l`.
- Doc rows `API_CONTRACT.md:59`, `:167` read against `ipc-schemas.ts`.
- Scanners on 8 files.

## Chưa kiểm chứng
- Full `npm run test:unit`, integration, e2e, perf, build, `gate:release`: not run (tester runs them in parallel, per brief).
- `media:ensureDerived` and relink with a bad stored path through the real renderer flow and main handlers: schema level only.
- A hop-count-free N4 variant: described, not implemented or run.

## Còn lại
- Tester's full run and e2e result.
- security-auditor re-check of S-01..S-03 against decision B.
- P10 brief: round-1 Low 2 (overlay held across `ensure`). Low 5 (`want([r, r])` twice) still open.
- P09 step 5 still has to subtract `stillFrameCount` (dev note, unchanged); step 11 (golden) still not coded.
