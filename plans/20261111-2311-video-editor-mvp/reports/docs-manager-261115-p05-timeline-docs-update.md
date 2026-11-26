## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261115-p05-timeline-docs-update.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (P05 timeline editing + T-027)
- Docs changed: docs/TECHNICAL_DESIGN.md, docs/DEVELOPMENT_GUIDELINES.md. API_CONTRACT.md and SYSTEM_ARCHITECTURE.md unchanged (no disagreement with code).
- Not touched: code, tests, plan.md, progress.md, PROJECT_STATUS.md, changelog, roadmap, ADR file. No git command run. No test or build run (docs only).

## Đã thay đổi

### docs/TECHNICAL_DESIGN.md
- Modules table, row `renderer/timeline-ui`: added the path `src/renderer/features/timeline/` and a pointer to the new section.
- New section "Timeline editing" (before "Authentication and authorization"), 6 sub-blocks:
  - Snap và lưới khung hình: frame = `round(n·1e6/fps)`; `alignUs` keeps a start equal to an edge or (with `lengthUs`) whose END equals an edge; which commands pass the length; 8 px stick (edges and 0 and playhead frame; edge wins a tie); move snaps start or end; bin drop snaps with `wholeFramesUs`; trim keeps >= 1 frame; 1 µs ruling and P08 rounding.
  - Track bị khoá: refuses move from/to, trim, drop, split, delete; `laneAtY` skips locked lanes; lock is enforced in `timeline-actions`, not in commands or store.
  - Cắt (split): halves >= 1 frame with `minUs - 1` tolerance in both command and action; edge cut -> store `VALIDATION_ERROR`; sliver -> `RangeError` -> `INTERNAL` with fixed `details.cause`; planned typed rejection written as "kế hoạch", not as shipped; second-half fade-out clamp.
  - Thông báo khi bị từ chối: `timeline.notice.rejected.<code>` for `VALIDATION_ERROR`, generic fallback, 7 constraint codes in both catalogs, glyph keys.
  - Kéo (drag): DOM-only preview, one command on release, 3 px threshold; `drag-session.ts` end-of-drag rules; window listeners filtered by `pointerId`; `lostpointercapture` does not cancel; `buttons === 0` commits; `dragGuard` (same-pointer re-press cancels the stale drag); `setPointerCapture` try/catch; TimeRuler still on pointer capture until P07.
  - Test coverage note: hook has e2e only, rules have unit tests.

### docs/DEVELOPMENT_GUIDELINES.md (Coding conventions + Testing)
- Existing "Logs carry error codes only" bullet kept as is (still true; no drift).
- Added 3 logging bullets: errno-shape regex `/^E[A-Z0-9_]{1,30}$/` and who uses it, plus the logger `serialise` guard; `urlLogFields(url)` rules; the source-scan test (what it flags, what it misses, the one allow-list entry).
- Added "Drag handlers do not rely on pointer capture alone".
- Testing: added "e2e locators: pick an item by its exact name element" with `itemNamed()` and the forced `TMPDIR` reproduction.
- Status line: "logging, ffmpeg, e2e" -> "logging, ffmpeg, drag handlers, e2e".

## Đã kiểm chứng
Every item was read in code in this run.
- `src/renderer/features/timeline/commands/timeline-items.ts:59-68` (`alignUs`, `collectEdgesUs` incl. 0, all tracks, excluding dragged item).
- `src/shared/time.ts:17-27` (`frameToUs`, `snapToFrameUs`).
- `src/renderer/features/timeline/snap.ts:18-52` (nearest target, edge before playhead on tie, start-or-end move snap).
- `src/renderer/features/timeline/timeline-actions.ts`: 8 px at :52; `rejectNoticeKey` :31-35; `run` :37-45; split pre-check with `minUs - 1` :55-65; `deleteSelected` lock :75; `commitMove` :86-90; `commitTrim` :92-96; `dropAsset` lock + `wholeFramesUs` :99-110.
- `commands/timeline-commands.ts`: `wholeFramesUs` :19-22; `placeClipCommand` passes `lengthUs` :28-33; `moveItemCommand` :54; `splitClipCommand` :71-102 (RangeError :85, fade-out clamp :92, fade-in clamp :97, transition move :98). `commands/trim-command.ts:20-21,27-31` (min 1 frame, no `lengthUs`).
- `drag-math.ts:19-49` (trim bounds, `LaneBox.locked`, `laneAtY` skips locked).
- `use-timeline-drag.ts:36-119` (lock refusal :45, 3 px :21/:67, window listeners :115-118, `pointerId` filter :64/:85-86, `buttons === 0` :65, guard :58, try/catch :109-114, Esc capture phase :87-89/:118) and `drag-session.ts:15-89` (finish order, idempotence, `createDragGuard` same-pointer rule).
- `TrackRow.tsx:49` (`data-track-locked`), `TimeRuler.tsx:31` (`setPointerCapture`), `TrackHeader.tsx:8-10,33` (glyph keys).
- `locales/en.json` + `vi.json` lines 26-40 (all 7 codes from `src/shared/project/project-constraints.ts:8-14` have keys; glyph keys; generic key).
- `src/renderer/state/project-store.ts:108-122` (throw -> `INTERNAL` with `details.cause`; violations -> `VALIDATION_ERROR`).
- `tests/unit/renderer/timeline/timeline-fix-round2.test.ts:78-85` (INTERNAL pin) and `timeline-commands-trim-split.test.ts:92-103` (edge cut -> `VALIDATION_ERROR`).
- `src/main/logging/errno-shape.ts:3-7`, `src/main/jobs/error-code.ts:6-9`, `src/main/project/io-errors.ts:10-14` (all three use `errnoShaped`), `src/main/logging/logger.ts:14-22` (`serialise`, recursive via JSON replacer).
- `src/main/security/url-log-fields.ts:2-13` (scheme, host for http/https only, `parsed.host` sliced to 253, `'invalid'`); callers `web-contents-hardening.ts:13,18`, `ipc/ipc-router.ts:27`.
- `tests/unit/main/logging/log-call-scan.ts:10-23` and `log-meta-carries-codes-only.test.ts:10-14,63-79` (flag list, one allow-list entry, scan walks `src/main`).
- `tests/e2e/project/recent.spec.ts:17-40` (`itemNamed`, forced `TMPDIR` test); `tests/e2e/support/launch-app.ts:18-19` (`tmpdir()` for data dirs).
- `src/shared/ipc-contract.ts:10` `IPC_CONTRACT_VERSION = 2`; `rg refused|project:close src/shared` finds nothing. API_CONTRACT.md stays at 2 and documents no v3 field as shipped.
- SYSTEM_ARCHITECTURE.md line 95 (logging: codes only, `errorCode()`) still agrees with code, left alone.
- Links/paths named in the new text exist (`test -e` on the 9 source/test files cited in the doc text).

## Code vs report: where they differed
- Reports say "no throw -> VALIDATION_ERROR" for every split refusal. Code: a cut at/past an edge goes to the store (`VALIDATION_ERROR`); only a positive half under the bound throws (`INTERNAL`). Docs follow code.
- Dev report calls the flake "about 2 of 120 runs"; the probe in Fix round 1 measured 1 of 60. Docs say "about 1 run in 60, cause not found" (same rate).
- PROJECT_STATUS says "P08 rounds to a frame at export (new P08 todo)". `phase-08-export-pipeline-core.md` has no such line and `compileExport` does not exist in `src/`. Docs say the todo is recorded only in PROJECT_STATUS.

## Chưa kiểm chứng
- No test, e2e or build run by me. Pass counts are from `reports/tester-261115-full-run-p05-t027-final.md` (unit 773, integration 52, e2e 89 x2, repeat 320, perf 2, prod build + check:test-hooks rc 0); I did not re-run them.
- The ~1/60 rate of lost capture and the claim that Chromium causes it come from the dev report; the cause is unknown.
- Which violation code the store returns for a negative split half (docs say only `VALIDATION_ERROR`, from the test at `timeline-commands-trim-split.test.ts:96`).
- AC-040 on M1 8 GB: not documented as met anywhere; not in my scope.
- Owner manual Cmd+Z check (T-029): not documented.
- Real thumbnail/waveform pixels and the media bin's own `dragstart`: not documented.

## Còn lại
- Stale, not fixed (out of scope): `docs/SYSTEM_ARCHITECTURE.md:5` ("Proposed ... chờ spike") and the "DRAFT v0.1" headers of TECHNICAL_DESIGN / API_CONTRACT / SYSTEM_ARCHITECTURE (brief: no DRAFT refresh; ADR-004..006 pending the owner). `docs/ARCHITECTURE_DECISIONS.md` and `database/DATABASE_DESIGN.md` not reviewed.
- Gaps: DEVELOPMENT_GUIDELINES sections Repository structure, Lint/format, Git workflow, Definition of Done are still empty.
- Changelog rows: none needed from me (no signature or version change); project-manager owns `docs/project-changelog.md` if the repo keeps one.
- When the store gets a typed "edit rejected" throw: remove the "Kế hoạch" line in TECHNICAL_DESIGN "Cắt (split)" and change the INTERNAL text (otherwise it becomes a stale status line).
- When contract v3 lands in code: bump docs, `ipc-contract.ts` and the Changelog row together (unchanged ruling).
- The T-018 backlog items (glyph render test R1-5, detector blind spot R1-6) are mentioned only as "does not see a path string under a non-path key (backlog T-018)"; remove that clause when the detector is extended.

## Unresolved questions
1. Should the P08 "round to a frame at export" item be added to `phase-08-export-pipeline-core.md`?
   - Khuyến nghị: yes, planner or project-manager adds one line there; docs-manager then rewords the TECHNICAL_DESIGN sentence to cite the phase file.
   - Hệ quả nếu chọn sai: the 1 µs edge case lives only in PROJECT_STATUS and can be forgotten when `compileExport` is written, giving off-grid cut points in FFmpeg filters.
   - Độ tin cậy: cao.
2. Should the "Kế hoạch" line about the typed split rejection stay in TECHNICAL_DESIGN until the store changes?
   - Khuyến nghị: keep it (it marks a known INTERNAL-as-validation behaviour for P10-P12 callers); the store owner removes or updates it in the same change.
   - Hệ quả nếu chọn sai: if removed now, callers read INTERNAL as a bug; if kept after the change, it is a dead status flag.
   - Độ tin cậy: trung bình.
3. Is the reviewer's "locked track is enforced in the UI layer only" acceptable long term?
   - Khuyến nghị: yes for P05; revisit if any non-UI caller (P10-P12 text/subtitle edits) calls the commands directly. The doc states the limit plainly.
   - Hệ quả nếu chọn sai: a later caller can edit a locked track without refusal.
   - Độ tin cậy: trung bình.
