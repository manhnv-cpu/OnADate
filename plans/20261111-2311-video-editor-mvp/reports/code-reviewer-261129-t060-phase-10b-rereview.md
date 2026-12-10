## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (62 changed files since the fix-round-1 snapshot, 0 findings)
- Typecheck: pass (`npm run typecheck` rc=0, `scratchpad/p10b-rereview/tc.txt`)
- Lint: pass (`npm run lint` rc=0, `scratchpad/p10b-rereview/lint.txt`)
- Build: not run (shares `out/` with the tester's e2e lock)
- Tests: not run (unit/integration/e2e/golden/gate left to the tester). Dev's numbers, not re-verified: unit 1477, integration 157 + 1 skip, e2e 143, golden 3 (SSIM 0.983918 to 0.991731 unchanged).
- Handoffs: none (no auth/payment/PII; `details.warnings` carries line + closed reason only, see D8)
- Plan tasks: 9/9 plus owner addition A (export-dialog wiring, was missing in my first review) now present via D1; missing: none

## Scope
- Files reviewed: `i18n.ts`, `export-flow.ts`, `export-model.ts`, `raster-refusal.ts`, `Toolbar.tsx`, `toolbar-action-types.ts`, `features/{subtitles,export}/toolbar-actions.ts`, `subtitle-flow.ts`, `subtitle-notice-scope.ts`, `subtitle-actions.ts`, `SubtitleNoticeView.tsx`, `subtitle-ui-store.ts`, `subtitle-messages.ts`, `subtitle-commands.ts`, `text-layout.ts`, `rasterize-text.ts`, `default-styles.ts`, `overlay-pass.ts`, `raster-cache.ts`, `subtitle-service.ts`, vi/en subtitle locales, `font-registry.test.ts` (D3), `export-ui-flow-guards.test.ts` (names/shape). Test bodies were skimmed by name and structure, not run.
- Base..Head: not a git repo. Scope = dev report file lists; before-snapshots `p10b-fix1/before`, `p10b-fix2/before`, `p10b-fix3/before` (STAMP) used as the base.
- Scanners: security 0. Type-safety 6 HIGH are all `{}` value literals (`i18n.ts:11`, `export-ui-flow-guards.test.ts:44`, `subtitle-service.test.ts:134`), false positives; 4 LOW test casts accepted.

## Critical
none

## High
none

## Medium

**M1. Unexplained e2e hang is hidden by a test-side workaround, not explained.** Dev report round 3, "e2e interaction": `text/raster-collection-time.spec.ts` hung (60 s `page.evaluate`) 3 of 3 full runs after the first version of `toolbar-busy.spec.ts`, which SIGKILLed the app mid fake "running" export. Dev says "The exact mechanism is **not proven**". The test now sends `job:failed` before dispose and passes twice. Why it matters: if the cause is a leaked resource (GPU, process, font cache) in app code, it returns as an intermittent CI failure. I cannot judge it without running Electron. Fix: a `debugger` ticket (Q1), and the tester should run the full e2e more than once.

## Low

**L1. L4 only half fixed: the reason is kept but nobody sees it.** `export-flow.ts:72` `reason: startFailureReason(err, stage)` goes into `run.reason`, but `ExportProgress.tsx:32` shows `t(exportErrorKey(run.error, run.reason))`, and for `INTERNAL` that is `export.error.INTERNAL` whatever the reason. No log. The earlier diff proposed `console.warn`; it was dropped. A user still reports "could not be started" with no code. Show the code in the message or log it (a code only, never the text).

**L2. My first-review L9 (preview drops an overlay for one frame when an entry is evicted while awaited) is neither fixed nor deferred in the dev report.** `raster-cache.ts` is byte-equal to the snapshot (checked with `diff`). The dev's table has "L9" only for the UI review (aria). I had rated it acceptable; just say so in the record. The brief's deferred list names L2 and L3 only.

**L3. `details.warnings` is not in `docs/API_CONTRACT.md`.** Row 67 (`subtitle:importSrt`) lists `SRT_PARSE_ERROR` with no `details`; row 171 says `SRT_PARSE_ERROR` is only for 0 valid cues. Needs the `docs-manager` note from the dev report: `SRT_PARSE_ERROR` carries `details.warnings: { line, reason }[]` (at most 200, no text, no path). The contract file's own rule says a change after the freeze bumps `IPC_CONTRACT_VERSION`; the owner ruled "docs note only", and `IPC_CONTRACT_VERSION = 4` (`ipc-contract.ts:10`) is untouched. Also: `outlinePx` has no unit comment on the schema type (`project-types.ts:59`); the unit lives only in `default-styles.ts:3` and the vi label "Viền (px, theo khung cao 1080)". Add one line to the type and to the docs.

**L4. Toolbar busy: focus is lost, and a stale result shows while a new run is busy.** (a) `Toolbar.tsx:19` `disabled={busy || ...}`: a keyboard user who presses "Nhập SRT" has the focused button turn disabled at once; focus falls to `body` when the native dialog closes. (b) `subtitle-flow.ts:62-63` selects the track and sets `busy`, but leaves the previous notice of the same track on screen next to "Đang nhập…". Both are cosmetic.

**L5. Toolbar busy is covered only by e2e** (`toolbar-busy.spec.ts`, 2 tests, not run by me); the unit project has no DOM. The mutation for Q2 was shown red by the dev (`item5-mutation-q2.txt`), which I did not re-run.

## Tech debt
- `export-flow.ts:49` `drawn` holds up to 256 MiB of PNG bytes while the "replace it?" prompt is open (cleared in `close`, `declineOverwrite`, failure, start). Bounded and cleared on every path I traced; note for P14 measurement (with my first-review L2/L3, still deferred).
- `subtitle-flow.ts:60` and `subtitle-actions.ts:35` build the same `{ projectId, trackId }` scope in two places; fine today.

## Declined to judge
- Unit and e2e results, golden SSIM, `gate:release`: the tester owns them under the lock; I ran only typecheck and lint.
- Whether R8 (a cancelled dialog leaves the target track selected) and R7 (start equal to the end also shifts) are the product intent: the owner ruled on both; I only checked the code does what the ruling says.
- Packaging of `licenses/fonts/**` (first review Q2): still outside this phase.

## Check results (the brief's list)

**1. First-review findings**
| Finding | Status | Evidence |
|---|---|---|
| M1 outline scaling | fixed | `text-layout.ts:47-54` `outlineWidthPx`, used at `text-layout.ts:106` (inset) and `rasterize-text.ts:55` (stroke). Cache key has `${f.width}x${f.height}` and `outlinePx` (`overlay-pass.ts:59-60`), so a resize redraws. At 1080 the ratio is 1 (golden unchanged, dev's SSIM equal). |
| M2 export-model | fixed | `export-model.ts:69-72` `exportErrorKey` maps `VALIDATION_ERROR` + `raster-*` through `rasterRefusalKey` (a `Map`, no prototype keys). Wording "mismatch" is in `raster-refusal.ts:1-12`. |
| L1 triple default style | fixed | one declaration, `default-styles.ts:6`; `timeline-commands.ts` and `create-new-project.ts` import it (dev's `rg -c` 3 files to 1; I did not re-run it). |
| L2, L3 | deferred (as agreed) | not changed. |
| L4 | partly | see L1 above. |
| L5 two collections | fixed | `export-flow.ts:47-54` `rastersFor`; reuse only for `overwrite` + same project object + same `presetId|burnSubtitles`; `drawn` cleared at `:50`, `:70`, `:77`, `:81`, `:43`, `:106`. No path leaves PNG bytes after a start or a close. |
| L6 | fixed | dev's H2 (`aria-labelledby`, delete label); not re-run. |
| L7 | fixed | `font-registry.ts`: faces added after all six load (dev's red/green output). |
| L8 | fixed | `overlay-pass.test.ts` 136 lines. |
| L9 | not mentioned | see Low L2 above. |

**2. Owner decisions**
- D1: correct (`export-model.ts:69-72`).
- D2: `outlinePx x frameHeight / 1080`, frame height kept (Q5). Vertical preset (1920 high) draws 1.78x wider: the owner chose frame height, R12 records it. Inset uses `Math.ceil`, stroke is `lineWidth = 2w` with round join, so the box fits the stroke.
- D3: `font-registry.test.ts:53-61` asserts total <= 3.5 MiB and > 0 (`3.5 * 1024 * 1024`; plan said "3.5 MB", D3 says MiB).
- D5: `subtitle-commands.ts:57-65`: shift when `startUs !== undefined && endUs === undefined && startUs >= cue.endUs`; keeps duration; both new times are range-checked; 60 min and ZERO_LENGTH stay with the store. A start inside the cue still trims. Start equal to the end also shifts (R7: ">= end", reasonable).
- D6: vi `...bỏ qua ít nhất {max} câu lỗi...` (`vi.json:10`), en "at least"; true for exactly 200 and more. No contract field.
- D7: `i18n.ts:32` `COUNT_PARAMS` = count, max, skipped, found, unresolved, rest, page. Allow-list, so `line`, `n`, `percent` stay raw. `formatParam` formats only numbers; one `Intl.NumberFormat` per locale, cached. `interpolate` now returns the placeholder for an `undefined` value (before: "undefined"); harmless.
- D8: main `subtitle-service.ts:64-65` sends `{ warnings }`. `SrtWarning` is `{ line: number; reason }` only (`srt.ts:12-15`), at most 200, so no text and no path can ride along. Renderer `subtitle-messages.ts:37-47` keeps only a safe-integer `line > 0` and a string `reason`, maps the reason to a closed key (unknown becomes `subtitles.warning.unknown`), caps at `MAX_SRT_WARNINGS`. Nothing from `details` is placed in a parameter except counts and line numbers. Clean.
- Q2: `export/toolbar-actions.ts:6` uses `s.starting` only. `starting` is set at `begin` and cleared in `finally` (`export-flow.ts:85-88`) on every path, including the early `return ui.set(...)` inside `try`. A running export stays clickable (`open()` re-shows progress).

**3. New defects in the changed code**
- Hook order in Toolbar: `ToolbarButton` calls `useBusy` once per render, one component per action, `key={a.id}`; every `useBusy` is a module-level constant, so the order is fixed. `useBusy ?? notBusy` is a plain function. Lint (rules-of-hooks) is green. Clean.
- Busy flags: `exclusive` (`subtitle-flow.ts:54-71`) checks `busy` and sets it with no `await` between, and clears it in `finally`, even when `show` throws inside `catch`. `target()` returning null happens before `busy` is set, so no leak. `starting` is covered above. Clean.
- Notice scope: `exclusive` selects the track first (the subscriber clears a notice of another track), then sets the new notice; `isNoticeStale` treats a missing scope as stale; the view checks project and track. A notice for the same track survives a project edit (intended). Clean apart from L4(b).
- L5 cache: traced above; reuse needs the same project object (a store edit creates a new one), so a stale picture cannot be sent. `open()` during the prompt resets `confirmOverwrite` but not `drawn`; it is cleared on the next `begin` or `close`. Clean.
- Security of `details.warnings`: see D8. No handoff needed.

**4. Contract**: `IPC_CONTRACT_VERSION = 4`; `details` is already `Record<string, unknown>`; nothing in `src/shared/**` was added for this. Docs note still open (Low L3).

**5. 200-line cap**: largest changed code file `fields.tsx` 185; `subtitle-service.test.ts` 178; `export-flow.ts` 130; `Toolbar.tsx` 36; `toolbar-busy.spec.ts` 98. No file over the cap (checked with `wc -l` on the 62 changed files). `overlay-pass.test.ts` is now 136.

## Positive observations
- `rastersFor` reuse key is minimal and safe (project identity + the two settings that change pictures), with the project-changed and settings-changed guard tests the dev added.
- `COUNT_PARAMS` as an allow-list keeps a new numeric param raw by default.
- `skippedLines` treats main's `details` as untrusted and reduces it to closed keys and integers.

## Recommended actions
1. `docs-manager`: add the `details.warnings` note to `API_CONTRACT.md` row 67 and an `outlinePx` unit line (Low L3).
2. L4 follow-up in `ExportProgress` or `export-flow`: show or log `run.reason` (a code only) (Low L1).
3. Open the `debugger` ticket for the raster-spec hang; ask the tester for repeated full e2e runs (M1).
4. Say in the record that my first-review L9 is accepted (Low L2).

## Questions for the user
1. Should the raster-spec hang (an app SIGKILLed during a fake "running" export, then a later spec hangs) get its own `debugger` ticket? Khuyến nghị: yes, low priority; run the full e2e suite 3 times in CI-like conditions first. Hệ quả nếu chọn sai: if it is a real leak, it returns as a flaky CI failure that is hard to attribute. Độ tin cậy: trung bình (3 failures cited in the dev report; I did not run Electron).
2. Is the L4 reason code (`raster-failed`, `start-failed`, `RASTER_*`) meant to be shown to the user? Khuyến nghị: show it in small text under the generic message, or log it with `console.warn`; it holds no user text by construction. Hệ quả nếu chọn sai: support gets "could not be started" with nothing to act on. Độ tin cậy: trung bình (`ExportProgress.tsx:32` read; product intent not written).
3. Should the busy toolbar button keep focus for keyboard users (use `aria-disabled` instead of `disabled`)? Khuyến nghị: not now; revisit when the app-shell accessibility pass happens. Hệ quả nếu chọn sai: a keyboard user loses the focus position after each import/export. Độ tin cậy: thấp (browser behaviour not measured here).
