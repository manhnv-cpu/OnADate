# Code review: T-110 phase 03, aspect ratios 4:3 / 1:1 / 4:5 (Track B)

## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean (pack scanner, 44 files, 0 findings)
- Typecheck: pass (`npm run typecheck` rc 0, run by me)
- Lint: pass (`npm run lint` rc 0, 0 errors, run by me)
- Build: not run (out/ shared with Track A; no build needed for the changed code, typecheck covers it)
- Tests: 1998/1998 unit (`npm run test:unit`, 239 files, run by me). Integration 204+1 skip, scripts 283, e2e project+preview-aspect 23, golden aspect-4x3 4, gate:release rc 0: developer-reported, not re-run by me (lock shared with Track A)
- Handoffs: none (no auth/payment/PII; the new path-like input is a preset id enum, not a path)
- Plan tasks: 11/11 delivered (s1-s11), missing: none in code; docs `database/DATABASE_DESIGN.md` + `database/MIGRATION_PLAN.md` v2 row are deferred to docs-manager by the phase's own Next Steps

## Scope
- Files reviewed: 31 modified + 12 new (`git diff 830307a` + `git ls-files --others`), all source files read in full; new tests read in full
- Base..Head: 830307a..working tree (uncommitted). Report file itself and the developer report are untracked under `plans/.../reports/`
- All files < 200 lines (largest: `tests/unit/main/project/project-file-service.test.ts` 189, `tests/unit/shared/ipc-contract.test.ts` 187, `project-schema-defs.ts` 154)
- i18n: vi and en both carry 3 aspect labels + 4 preset labels; `aspect-labels-i18n.test.ts` enforces presence for every table entry

## Critical
none

## High
none

## Medium

**M1. The real v1 -> v2 path (default registry, open, first save, `<stem>.v1.bak.json`) has no test, and the migration rule's committed v1 fixture is missing.**
- `tests/unit/shared/project-migrations.test.ts:24-25`: `const v2 = JSON.parse(JSON.stringify(makeProject(...)))` then `const v1 = { ...v2, schemaVersion: 1 }`. The "v1 document" is today's builder output with the number swapped, so it cannot catch drift between what BETO 0.1.1 wrote and what the builder writes now.
- `tests/unit/main/project/project-file-service.test.ts:136-152` (first-save-writes-bak) and `autosave-service.test.ts:63-71` use a v0 file and an injected registry. No test opens a raw `schemaVersion: 1` file through `openProjectFile` with `MIGRATIONS`, saves it, and asserts `x.v1.bak.json` holds the original bytes and the live file is v2. `rg "v1\.bak|schemaVersion: 1"` in tests confirms: only `atomic-write.test.ts` (unrelated) mentions `a.v1.bak.json`.
- `database/MIGRATION_PLAN.md` ("Test bắt buộc mỗi bước") requires a real vN fixture file committed in `tests/fixtures/projects/`; that directory does not exist.
- By reading, the behaviour is correct: `project-file-service.ts:119` backs up when on-disk version < current, `exclusive: true` keeps the first backup, `:116` refuses to overwrite a newer file. The gap is proof, not a bug. Matches review-lessons T2/T5 (policy not pinned).
- Fix: commit one v1 file (real 0.1.1 output, 16:9, `lastExport.presetId: '720p'`) at `tests/fixtures/projects/v1-16x9-basic.beto.json`; test open (`migratedFrom` 1), save, bak bytes equal fixture bytes, live file `schemaVersion` 2, second save keeps bak.

**M2. Track A merge hazards (not defects in this diff, but they will fail silently or loudly after merge).** See "Interface for Track A" below. Listed as Medium because the plan says Track A "tests use CURRENT_SCHEMA_VERSION, never literals" and nothing in this branch enforces what Track A's production code does with a v1 file.

## Low

**L1. Docs drift, deferred by plan.** `database/DATABASE_DESIGN.md:24` still says `aspect: '16:9' | '9:16'; width: 1920 | 1080`, `:109-111` and `database/ERD.md:132` list only 3 presets, `database/MIGRATION_PLAN.md` has no v2 row. `docs/API_CONTRACT.md:91` still cites `src/shared/export-presets.ts:14-16` for sizes (the table now spans 14-22). Plan Next Steps assigns the DB docs to docs-manager; keep that item open until done.

**L2. Preview still-frame cap is a silent coupling.** `src/shared/export-compiler/still-frame-pass.ts:14` `STILL_MAX_PIXELS = 1920 * 1080`; `still-frame-service.ts:56` refuses `width*height` above it. All five table sizes fit (1440x1080 = 1.56 M, 1080x1350 = 1.46 M), but no test says so. A future aspect above 2.07 M px would make preview stills refuse with `size` and nothing would turn red. Add one assertion: every `PROJECT_ASPECTS` entry has `w*h <= STILL_MAX_PIXELS` (in `project-aspects.test.ts`).

**L3. New behaviour tests were green on first run.** The developer says so openly (report, Deviations): `compile-export-aspects.test.ts` and `presets-aspects.test.ts` pass without the compiler changing, because the compiler is aspect-agnostic. They are regression guards (65 inputs refused, preset-aspect refused, `scale`/`pad`/`setsar=1` per preset, ffprobe SAR 1:1 / DAR 4:3), not red-first. The red-first proof sits in the table/schema/dialog tests, which is acceptable. T2 note only.

**L4. `migratedFrom` is returned by `project:open` but no renderer code reads it** (`rg migratedFrom src/renderer` = 0 hits), so the user is not told that the first save leaves `<stem>.v1.bak.json` and makes the file unopenable in BETO 0.1.1. The Studio note in FR-006 says the team will reinstall the app, so this is acceptable for this release; revisit if the app reaches users who still run 0.1.1.

**L5. Naming debt.** `ProjectV1`, `PROJECT_SCHEMA_ID = '.../project-v1.json'`, `validateProjectV1` now describe v2 (and v3 in phase 04). Harmless, but renaming later touches many files; leave a note in tech debt.

## Checks by focus area

**Schema / migration (clean apart from M1).**
- `MIGRATIONS = { 1: (doc) => doc }` + runner sets `schemaVersion: version + 1` (`project-migrations/index.ts:36`). v1 documents are a strict subset of v2: settings pairs `16:9` 1920x1080 and `9:16` 1080x1920 still valid, `lastExport.presetId` enum is a superset. No data loss path: migrate is in memory, the clone is made with `structuredClone`, disk is untouched until a save, the backup is written before the atomic write.
- Old build vs v2 file: base `migrateToCurrent` returns `PROJECT_SCHEMA_UNSUPPORTED` when `from > current` (`index.ts:26-28`, unchanged by this diff, so 0.1.1 behaves that way). Autosave records use the same `checkProjectDocument`, same outcome.
- Settings schema: the only place preset ids are persisted is `LastExport` (`project-schema-defs.ts:132`, built from `Object.keys(EXPORT_PRESETS)`). `AppSettings` (`schemaVersion: 1`) and `recent-projects.json` have no preset or aspect field and are untouched. No old value is rejected: the enum only grew. The pinned (aspect, width, height) pair is kept: `oneOf` is one branch per `PROJECT_ASPECTS` entry (`:35`), tested by `test_projectSchema_rejects_4x3_with_1920x1080` and `..._rejects_each_aspect_with_another_aspects_size` (the `?? '16:9'` fallback in that test is unreachable for the current table: each aspect finds an `other` of a different height).
- Import cycle check: `project-schema-defs` -> `export-presets` -> (type only) `project-types`; `project-types` -> (type only) `project-aspects`. No runtime cycle. `ipc-contract.ts` stays runtime-free for the preload (it does not import `export-presets`).

**IPC v5.**
- `ipc-schemas.ts:82` `presetId: { enum: Object.keys(EXPORT_PRESETS) }`; `ipc-export-preset-ids.test.ts` checks all ids accepted, an unknown id (`720p-1x1`) refused, four literal ids present, and the doc lists every id. The enum is derived from the same table the test reads, so the four literal ids and the unknown-id case are what give it teeth; that is enough.
- Preset vs project aspect is enforced in main, not only the UI: `export-service.ts:81` (`refuse('preset-aspect', ...)`, runs before `checkRasters` and before any filesystem work) and again in `compile-export.ts:23`. `presets-aspects.test.ts` last test goes through `h.start` and asserts `VALIDATION_ERROR` / `reason: 'preset-aspect'` for 4:3 + `vertical1080` and 16:9 + `720p-4x3`. The raster check (`export-raster-check.ts:46`) reads the preset frame only after the aspect check passed.
- `IPC_CONTRACT_VERSION = 5`, doc line and Changelog row agree (`ipc-contract.test.ts` reads the doc).

**Export.**
- Table sizes: `1080p-4x3` 1440x1080, `720p-4x3` 960x720, `1080p-1x1` 1080x1080, `1080p-4x5` 1080x1350; no 720p for 1:1 / 4:5 (owner decision). All even; ratio asserted exactly by cross-multiplication (`presets.test.ts`).
- SAR/DAR: `clip-source-chain.ts:50-55` ends with `scale ... force_original_aspect_ratio=decrease:force_divisible_by=2`, `pad` to the preset size, `setsar=sar=1` (gap sources too, `video-clip-chain.ts:70`). With SAR 1 the DAR equals width:height. Developer's integration test asserts SAR `1:1` and DAR `4:3` / `1:1` / `4:5` from ffprobe, 960x720, 60 frames, at quality 0/1/2.
- `QUALITY_MAP` has the 4 new ids (type is `Record<ExportPresetId, ...>`, so a missing one fails typecheck; `presets.test.ts` also compares key sets).
- Still-frame pass: comment-only change; logic takes width/height from the project. See L2.
- 64-input limit: `export-limits.ts` and `compile-export.ts` limit logic not in the diff; `compile-export-aspects.test.ts` pins 64 compile / 65 refuse `too-many-inputs` for a 4:3 project.
- Export dialog: `ALL_PRESETS` is now `Object.keys(EXPORT_PRESETS)`; order is table order, so `presetsForAspect('4:3')` = `['1080p-4x3','720p-4x3']` and the default is the 1080 preset (test in `export-ui-model.test.ts`). `initialSettings` falls back to `'1080p'` only when `allowed` is empty, which cannot happen for the five aspects.

**Tests have teeth.**
- Dialog: e2e `new-project-aspects.spec.ts` asserts the five radio labels in order and the saved JSON sizes; the developer proved RED by restoring the old dialog (4 failures). Acceptable.
- Golden `aspect-4x3.spec.ts`: sample frames fixed and justified (frame code blocks make top row bright); text centre expected values are separate literals from the project (`WANT_X/WANT_Y` vs `POSITION`), tolerance 2 px against a measured 0.7 px; developer showed it fail at x 0.16 (24.6 px off) and the edge test fail at a raised floor (measured edge luma >= 79.7 vs 30 threshold, bars would be 0). SSIM floor 0.98 vs measured min 0.9877 (margin 0.008); same family as the text cases (floor 0.98? existing text cases quote measured 0.990-0.996) so the margin is thinner here: watch for flakiness on another machine (see Question 2). The pictures are the ones decoded from the real exported file through the real export dialog, so it exercises main's preset check too.
- The 4:3 pictures are read at the preset size (960x720), width and height from PNG headers (`pngSize`), not from the table.
- `preview-aspect-ratios.spec.ts`: backing store ratio within 1 px for all five aspects, `expect.poll` with a message per aspect. Weak spot: it only proves canvas shape, not content; text position is covered by the golden.
- Tests that pin literal `2` on disk (`new-save-open.spec.ts:29`, `new-project-aspects.spec.ts:36`) are deliberate on-disk-format pins; other tests moved to `CURRENT_SCHEMA_VERSION`, which will not need editing for v3 in phase 04.

**Static checks.** Type-safety scan: 4 high (`Object.keys/entries` flagged as "Object type", false positives, typed table iteration), 11 low `as` casts (`Object.keys(PROJECT_ASPECTS) as ProjectAspect[]` at `project-aspects.ts:13` and the test helpers; acceptable for table-derived keys). No `any`, `@ts-ignore`, TODO or FIXME in the diff.

## Interface Track A depends on (what stays, what changes at merge)

Unchanged and safe:
- `createNewProject(o: NewProjectOptions): ProjectV1` signature and file path (`src/renderer/features/project/create-new-project.ts`); `NewProjectOptions.aspect` widened from `'16:9' | '9:16'` to `ProjectAspect`, so Track A's `parseAspect` cast to the old two-value union still compiles.
- `EXPORT_PRESETS`: same shape `{ id, width, height, aspect }`, 4 more entries (ids, in table order). `MEDIA_EXTENSIONS` / `probeFile`: not in the diff.
- `ExportAspect` kept as an alias of `ProjectAspect`.

Track A must adjust at merge:
1. `parseAspect` in beto-cli: a cast to `'16:9' | '9:16'` compiles but makes `import --aspect 4:3` / `1:1` / `4:5` a usage error. Validate against `PROJECT_ASPECT_LIST` (from `@shared/project/project-aspects`), same for `capabilities.aspects` (plan F1 says "aspects"). Without this the CLI contradicts the app.
2. `createNewProject` now returns `schemaVersion: 2` (via `CURRENT_SCHEMA_VERSION`). Any Track A test or golden that hardcodes `1` fails; plan says they use the constant, check on merge.
3. `beto-cli validate` / `import` on an existing project: a raw v1 file fed straight to the ajv validator now fails `schemaVersion` (const 2). Run `checkProjectDocument` (or `migrateToCurrent` first) so a v1 file validates as ok and `import` edits a migrated copy; saving through `saveProjectFile` then writes `<stem>.v1.bak.json` next to a user's project, a side effect a headless caller should report in its JSON.
4. `capabilities.schemaVersion` must read `CURRENT_SCHEMA_VERSION` (2 here, 3 after phase 04) and `presets` must come from `EXPORT_PRESETS` (7 ids now; any Track A test that pins 3 presets fails).
5. `presetMatchesAspect` is the shared rule; the CLI `render` should surface `preset-aspect` from `compileExport` the way the app does.
6. Both tracks edit `docs/API_CONTRACT.md` (Changelog) and `tests/support/project-builder.ts` is changed here only; expect a trivial conflict in the doc.

## Tech debt
- `ProjectV1` / `project-v1.json` naming after v2 (L5). Suggested: rename in one mechanical commit after phase 04.
- Aspect and preset tables are separate: `PROJECT_ASPECTS` vs `EXPORT_PRESETS`, tied by a test (`every_aspect_has_a_1080_preset`, which accepts either `height === 1080` or `width === 1080`) rather than by construction. Fine for 5 entries.

## Declined to judge
- Whether 720p should exist for 1:1 and 4:5: owner decision, out of scope. Consequence is visible: the export dialog shows a single option for those projects.
- Full `npm run test:e2e` after the one-line `project-trust.spec.ts` fix: not run by me; I did `rg` over `tests/e2e tests/golden tests/integration tests/perf scripts` for literal `schemaVersion` / IPC version / 3-preset assumptions and found nothing else outside files the developer changed. Coordinator should still run the full e2e once at merge (developer Question 4).
- Marketing text of the labels ("Vuông", "4:5 dọc"): product wording, not reviewed.

## Positive observations
- One table (`PROJECT_ASPECTS`) feeds schema, types, new project, dialog and tests; schema branches and enums are built from tables, so adding an aspect cannot leave one place behind.
- Refusal of preset/aspect mismatch exists at three layers (UI list, `export-service`, `compileExport`) and is tested through the real service.
- Golden tests use separate literals for the expected text position and show teeth by mutation.

## Recommended actions
1. M1: commit a real v1 project fixture and add the open -> save -> `.v1.bak.json` test with the default registry (also covers autosave recovery of a v1 record if cheap).
2. L2: add the `STILL_MAX_PIXELS` assertion over `PROJECT_ASPECTS`.
3. At merge: apply the Track A list above (items 1, 3, 4 are the ones that change behaviour); coordinator runs the full `test:e2e` and `test:golden` once under `with-out-lock.mjs`.
4. Keep the docs-manager task open: `DATABASE_DESIGN.md` settings + presets, `ERD.md:132`, `MIGRATION_PLAN.md` v2 row, `API_CONTRACT.md:91` line reference.

## Questions for the user
1. Có cần commit một file fixture v1 thật (`tests/fixtures/projects/v1-*.beto.json`, do BETO 0.1.1 ghi ra) trong phase này, hay chấp nhận bản v1 dựng từ `makeProject` đổi số version?
   - Khuyến nghị: commit fixture thật và thêm test open/save/bak với registry mặc định; đây là quy định "Test bắt buộc mỗi bước" của `database/MIGRATION_PLAN.md`, chi phí khoảng 1 file JSON + 1 test.
   - Hệ quả nếu chọn sai: nếu giữ bản dựng, lỗi lệch giữa định dạng 0.1.1 thật và định dạng hiện tại (vd trường bị đổi tên ở phase sau) sẽ không có test nào bắt; mất dữ liệu người dùng chỉ lộ ra khi họ mở file cũ.
   - Độ tin cậy: cao (đã trích `MIGRATION_PLAN.md` và xác nhận thư mục `tests/fixtures/projects` không tồn tại).
2. Ngưỡng SSIM 0.98 của golden `aspect-4x3` (đo 0.9877, dư 0.008) có giữ nguyên không?
   - Khuyến nghị: giữ 0.98 (đúng mức sàn đã chốt cho các golden chữ), chạy lại golden trên một lần build sạch ở bước hợp nhất để xem số đo có dao động không; chỉ hạ khi có số đo lặp lại dưới 0.985.
   - Hệ quả nếu chọn sai: ngưỡng quá chặt cho đỏ giả trên máy/encoder khác; hạ thấp tuỳ tiện thì bỏ sót lệch preview/export (SSIM chữ thiếu một bên vẫn ~0.966 theo ghi chú ở `text-subtitles.spec.ts`).
   - Độ tin cậy: trung bình (một máy, một lần đo, đọc từ báo cáo của developer, tôi không chạy lại golden).
3. Track A có được phép nhận `--aspect` ngoài `16:9|9:16` ngay khi hợp nhất không?
   - Khuyến nghị: có, lấy danh sách từ `PROJECT_ASPECT_LIST` và `capabilities.aspects` cũng từ đó, để CLI và app luôn cùng một bảng.
   - Hệ quả nếu chọn sai: CLI từ chối 4:3 dù app tạo được, và FR-006 chỉ "xong" trên giao diện, không xong trên đường `beto-cli import`.
   - Độ tin cậy: cao (plan phase 01 F1/F3 nói `aspects` và `--aspect <a>`; mã Track A tôi chưa đọc, chỉ đọc kế hoạch).

---

# Re-review 1 (2026-12-16): fix round 1 for M1 and L2

## Verdict
- Critical issues: 0
- Risk: low
- Secret scan: clean (pack scanner on the 3 new/changed files, 0 findings)
- Typecheck: pass (`npm run typecheck` rc 0, run by me)
- Lint: pass (`npm run lint` rc 0, run by me)
- Build: not run (no source change this round)
- Tests: 2003/2003 unit (240 files, run by me). Integration/e2e/golden not re-run by me: nothing but tests and one fixture changed (confirmed below), the developer's re-run of `presets-aspects` + `export-ui-model` (15 passed) is not independently verified.
- Handoffs: none
- Plan tasks: 11/11 (unchanged); open items for docs-manager as before (L1)

## Closure of the first-review findings
- **M1 closed.** `tests/fixtures/projects/v1-16x9-basic.beto.json` + `tests/unit/main/project/project-v1-fixture-migration.test.ts` (90 lines, 4 tests, default `MIGRATIONS`, no injected registry) cover: open migrates (`migratedFrom` 1, snapshot equals the fixture with only `schemaVersion` moved), nothing written on open, first save writes `vlog.v1.bak.json` with the original bytes, second save keeps it, live file is v2 and reopens with no `migratedFrom`, and an autosave record holding the v1 document recovers as current.
- **L2 closed.** `project-aspects.test.ts:39-42` asserts `w*h <= STILL_MAX_PIXELS` for every `PROJECT_ASPECTS` and `EXPORT_PRESETS` entry.
- L1, L3, L4, L5 stay open by PM ruling (docs, red-first note, `migratedFrom` UI, naming).

## Checks asked for
1. **Fixture is a genuine v1 document (verified independently).**
   - I extracted `git archive 830307a src/shared` to a scratch dir outside the repo, transpiled that commit's `project-schema.ts` with the repo's `tsc`, and ran it with the repo's `ajv`. Result for the fixture: `base 830307a validator: ok schemaVersion 1`.
   - The validator discriminates: the same fixture with `schemaVersion: 2` is rejected (`/schemaVersion must be equal to constant`), and with `aspect: 4:3`, 1440x1080 it is rejected (`/settings/aspect must be equal to one of the allowed values`). So the fixture is valid only as v1 and under the two-aspect rules of 0.1.1.
   - Format: the bytes equal `JSON.stringify(JSON.parse(f), null, 2) + '\n'`, which is what `project-file-service.ts:124` of the base writes (`saveProjectFile`); top-level key order matches the base `ProjectV1` interface. Content: 1 asset, 4 tracks, 2 clips, 1 text overlay, 2 cues, 1 transition, `lastExport.presetId` `720p`. Paths are synthetic (`/Users/studio/Movies/cuoi-tuan.mp4`), no private data.
   - Caveat, as the developer states: it was produced by the base-commit builders, not by the 0.1.1 app. Same format, same validator, so the risk is low. A real Studio file stays a later-phase nice-to-have (PM ruling; Question 2 of the developer).
2. **Tests can fail (mutants run in a throwaway copy, copy never merged back; repo `git status --porcelain` and `git diff 830307a` unchanged afterwards).** Baseline in the copy: 7/7 pass.

   | Mutant | Result |
   |---|---|
   | A. `MIGRATIONS = {}` | 4/4 migration tests fail |
   | B. step drops `lastExport` (`{ ...doc, lastExport: null }`) | snapshot test fails (1 failed, 3 pass); a data-loss migration is caught |
   | C. backup write disabled (`if (false)` in `saveProjectFile`) | bak test fails (1 failed, 3 pass) |
   | D. backup `{ exclusive: false }` | survives: 4/4 pass |
   | E. `4:3` set to 2880x2160 | pixel-cap test fails, and `sizes_are_even_and_match_ratio` fails |

   Mutant D is equivalent for the flows this file exercises: after the first save the live file is v2, so the second save never reaches the backup branch (`existing.version < CURRENT` is false). The "keep the first backup" (`EEXIST`) guard matters only when a v1 file is saved while a backup already exists (user restores the .bak by hand, reopens, saves again). It is pinned at the `writeFileAtomic` level (`atomic-write.test.ts:96,120`) but not through the service. Low, optional: one test that copies the fixture back over `vlog.beto.json` after the first round, saves again, and asserts the `.bak` still holds the first bytes.
3. **No source change this round.** `git diff 830307a -- src docs scripts` is byte-identical to the diff I read in the first review; the two untracked source files (`project-aspects.ts`, `aspect-label-keys.ts`) are identical too. Changed file list vs first review: only +`tests/fixtures/projects/v1-16x9-basic.beto.json`, +`tests/unit/main/project/project-v1-fixture-migration.test.ts`, and an edit inside `tests/unit/shared/project-aspects.test.ts` (it was already in my list as untracked). No Track A path touched.
4. **Branch name.** `git branch --show-current` in the worktree returns `feat/t110-aspects-p03` (HEAD is that branch; `git branch --list` also shows a leftover `worktree-agent-ab3f1eb5ebc9baf29` branch, which the harness reports). Both exist; the work is on `feat/t110-aspects-p03`. The worktree-named branch is not checked out here. Note for merge: nothing is committed yet, so whichever branch the coordinator commits on, the files are untracked/uncommitted (review-lessons V3: untracked files are dropped by a clean-clone build; the new fixture and tests must be `git add`ed with the commit).

## New findings
- **Low (D).** The `EEXIST` keep-first-backup behaviour is not pinned at service level (mutant D above). Optional test given above.
- **Low.** `tests/unit/main/project/project-v1-fixture-migration.test.ts` last test writes the record by overwriting a file produced by `writeAutosave` with `record.project = doc`; this relies on the record shape `{ project, ... }` that `writeAutosave` produces today, so a change to the record format fails loudly rather than silently. No action.

## Recommended actions
1. None blocking. Optional: the D test.
2. At commit time `git add` the fixture directory and the new test files (V3).
3. Coordinator at merge: full `test:e2e` and `test:golden` under `with-out-lock.mjs` (unchanged from the first review).
