## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-ab3f1eb5ebc9baf29/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-261215-t110-p03-aspect-ratios.md
- Phase: phase-03-t110-aspect-ratios · Plan: plans/20261215-0735-beto-studio-fr-batch-1 · Status: completed
- Worktree: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-ab3f1eb5ebc9baf29 · Branch: feat/t110-aspects-p03 (nothing committed)
- Tasks: s1-s2 aspects + presets: done · s3 schema v2 + migration: done · s4 IPC v5: done · s5 new project: done · s6-s7 export: done · s8 UI + e2e: done · s9 preview e2e: done · s10 fixture + golden: done · s11 gate: done
- Files changed: 31 modified + 12 new = 43 status entries (+166/-71 on tracked files), all within OWNED: yes (no Track A file touched)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0
- Tests (final run, after the last edit):
  - `npm run test:unit` exit 0, 239 files, 1998 passed, 0 failed (N-02 of recent-round3 did not fail)
  - `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration` exit 0, 37 files, 204 passed, 1 skipped (pre-existing skip)
  - `npm run test:scripts` exit 0, 283 passed
  - `node scripts/build-tools/with-out-lock.mjs -- npm run test:e2e -- tests/e2e/project tests/e2e/preview/preview-aspect-ratios.spec.ts` exit 0, 23 passed
  - `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/aspect-4x3.spec.ts` exit 0, 4 passed
  - `npm run gate:release` (not wrapped) exit 0
  - Earlier in the session: full `test:e2e` under the lock, exit 1, 271 passed, 4 skipped (zz-ui-review-screens, pre-existing), 1 failed (`project-trust.spec.ts` newer-schema literal `schemaVersion: 2`); fixed, then `tests/e2e/project` re-run is green. Full `test:golden` under the lock: exit 0, 22 passed.
  - `node scripts/build-tools/with-out-lock.mjs -- npm run fixtures:gen` exit 0; `node --test scripts/fixtures/fixture-specs.test.mjs` 6 passed.
- Not run: `perf:locked`, other e2e specs after the final project-trust fix (the whole e2e suite was last run in full before that one-line fix; `tests/e2e/project` was re-run after it).
- RED evidence (all red before the code, rc 1):
  - `project-aspects.test.ts` + `presets.test.ts`: "Cannot find package @shared/project/project-aspects", rc 1 → pass (6) after s1-s2.
  - `project-schema-aspects.test.ts` + `project-migrations.test.ts`: 4 failed → pass after s3.
  - `ipc-contract.test.ts`: 3 failed (v5, doc version, export:start enum) → 15 pass after s4.
  - `create-new-project-aspects.test.ts`: 2 failed (4:3 got 1920 wide) → pass after s5.
  - `export-ui-model.test.ts` (4:3/1:1/4:5 presets): 1 failed → 8 pass. `aspect-labels-i18n.test.ts`: module missing, rc 1 → pass.
  - `fixture-specs.test.mjs`: 3 failed (new fixture missing), rc 1 → 6 pass.
  - e2e `new-project-aspects.spec.ts` with the old `NewProjectDialog.tsx` restored via `git show HEAD:`: 4 failed (rc 1, `locator.check` timeout); new dialog: 4 pass (file restored to the new version afterwards).
  - Golden teeth: with the expected text x changed to 0.16 (separate literal), the text-centre test failed ("centre off by 24.60 px"); with the edge-luma floor raised to 200, the edge test failed (measured edge luma 79.7 and up). Both reverted.
- Contract: `src/shared/project/project-aspects.ts` (`ProjectAspect`, `PROJECT_ASPECTS`, `PROJECT_ASPECT_LIST`); `CURRENT_SCHEMA_VERSION` 2; `MIGRATIONS[1]` identity; `ExportPresetId` + 4 ids; `ExportAspect = ProjectAspect`; `IPC_CONTRACT_VERSION` 5 + `docs/API_CONTRACT.md` Changelog row. `NewProjectOptions.aspect: ProjectAspect` (signature otherwise unchanged).
- Rulings: see below.
- Needs outside OWNED: none.
- Unblocks: phase 04 (image schema v3 builds on v2); Track A reads the widened types read-only.

## Acceptance criteria
| AC | Status | Evidence |
|---|---|---|
| A6-1 4:3 1440x1080, 1:1 1080², 4:5 1080x1350 | met | `tests/unit/shared/project-aspects.test.ts`, `project-schema-aspects.test.ts`, `create-new-project-aspects.test.ts`; e2e `new-project-aspects.spec.ts` (saved JSON has the sizes, dialog lists the 5 aspects) |
| A6-2 4:3 presets, 3 qualities, ffprobe size/ratio | met | `tests/integration/export/presets-aspects.test.ts`: 7 passed (720p-4x3 960x720 at quality 0/1/2 with SAR 1:1 and DAR 4:3; 1080p-4x3, 1080p-1x1, 1080p-4x5 sizes; other-aspect preset refused with `preset-aspect`) |
| A6-3 preview 4:3, text at x 0.135 y 0.50 | met | e2e `preview-aspect-ratios.spec.ts` (canvas ratio within 1 px for all 5 aspects); golden text-centre test: measured ink centre x 0.1344, y 0.4989-0.4998, i.e. within 0.7 px of the target (tolerance 2 px) in both preview and export pictures |
| A6-4 64 inputs/segment | met | `compile-export-aspects.test.ts`: 64 compile, 65 refused `too-many-inputs` for a 4:3 project; compiler unchanged |
| G6 golden FR-006 | met | `tests/golden/aspect-4x3.spec.ts` 4 passed: min SSIM 0.9877 (≥ 0.98), export pictures 960x720, no black edge rows or columns (every edge mean luma ≥ 79.7, bars would be 0) |

## Deviations from the phase
- Ruling: the new tests of s7 (`compile-export-aspects`) and s6 (`presets-aspects`) were written after s1-s3, so they passed on the first run; the phase said so ("red first if run before s1"). RED for those behaviours is the preset-table and schema tests above. Cost if wrong: none for behaviour, only the red-first record is thinner.
- Ruling: e2e `new-project-aspects.spec.ts` was written after the dialog change; I proved RED by restoring the old dialog from `git show HEAD:` for one run, then restored the new file. Cost if wrong: none.
- Ruling: `test_golden_4x3_export_is_960x720` reads width and height from the PNG header of the frame decoded from the exported file (the harness deletes the mp4); the real ffprobe check is in `presets-aspects.test.ts`. Cost if wrong: low.
- Ruling: the "~10 tests with a literal schemaVersion" were fixed with `CURRENT_SCHEMA_VERSION` or `CURRENT_SCHEMA_VERSION + 1`, and the migration tests inject a `1: identity` step where a chain from 0 is used. Files: `tests/unit/main/project/{autosave-service,project-commands-open,project-file-service}.test.ts`, `tests/unit/renderer/project/create-new-project.test.ts` (renamed `..._and_current_schemaVersion`), `tests/unit/shared/{project-schema,project-migrations}.test.ts`, `tests/unit/main/app/app-info-service.test.ts` (literal IPC version 4), `tests/e2e/project/new-save-open.spec.ts` (renamed `..._schemaVersion2_...`, expects 2), `tests/e2e/project/project-trust.spec.ts`. App-settings `schemaVersion: 1` literals (settings store, recent list) are a different document and untouched.
- Ruling: my IPC preset-id test lives in a new file `tests/unit/shared/ipc-export-preset-ids.test.ts` because `ipc-contract.test.ts` would pass 200 lines.
- Ruling: sample frames of the golden are fixed (31, 47, 55, 59, 61, 62, 79, 91, 107, 111; each has at least 5 white frame-code blocks) so the top row is never mistaken for a black bar. Cost if wrong: none; a different frame list would need the same property.
- Ruling: the golden text uses `sizeRel` 0.06 so "my 2026" centred at x 0.135 stays inside the frame. Cost if wrong: none.
- Ruling: `docs/API_CONTRACT.md` line 170 says the P10 value of the constant "lúc đó = 4, nay 5"; older "vẫn 4" notes are history and unchanged.
- Environment: the worktree was created at 3868879 (main), not 830307a; I fast-forwarded the new branch to 830307a before any edit (`git merge --ff-only`, no work lost). `node_modules` and `vendor/ffmpeg` are symlinks to the main checkout (hidden through `.git/info/exclude` of the worktree, not a tracked change); `tests/fixtures/media/generated` was copied, then regenerated by `fixtures:gen` (includes `coded-960x720p30-h264-5s.mp4`).
- One `fixtures:gen` call exceeded the tool's 120 s foreground limit and was moved to the background by the harness; it completed with exit 0 and I did not start a second copy.

## git status --porcelain
```
 M docs/API_CONTRACT.md
 M scripts/fixtures/fixture-specs.mjs
 M scripts/fixtures/fixture-specs.test.mjs
 M src/renderer/features/export/export-model.ts
 M src/renderer/features/export/locales/en.json
 M src/renderer/features/export/locales/vi.json
 M src/renderer/features/project/NewProjectDialog.tsx
 M src/renderer/features/project/create-new-project.ts
 M src/renderer/features/project/locales/en.json
 M src/renderer/features/project/locales/vi.json
 M src/shared/export-compiler/still-frame-pass.ts
 M src/shared/export-presets.ts
 M src/shared/ipc-contract.ts
 M src/shared/ipc-schemas.ts
 M src/shared/project-migrations/index.ts
 M src/shared/project/project-schema-defs.ts
 M src/shared/project/project-types.ts
 M tests/e2e/project/new-save-open.spec.ts
 M tests/e2e/project/project-helpers.ts
 M tests/e2e/project/project-trust.spec.ts
 M tests/integration/export/export-ui-model.test.ts
 M tests/support/project-builder.ts
 M tests/unit/main/app/app-info-service.test.ts
 M tests/unit/main/project/autosave-service.test.ts
 M tests/unit/main/project/project-commands-open.test.ts
 M tests/unit/main/project/project-file-service.test.ts
 M tests/unit/renderer/project/create-new-project.test.ts
 M tests/unit/shared/export-compiler/presets.test.ts
 M tests/unit/shared/ipc-contract.test.ts
 M tests/unit/shared/project-migrations.test.ts
 M tests/unit/shared/project-schema.test.ts
?? src/renderer/features/project/aspect-label-keys.ts
?? src/shared/project/project-aspects.ts
?? tests/e2e/preview/preview-aspect-ratios.spec.ts
?? tests/e2e/project/new-project-aspects.spec.ts
?? tests/golden/aspect-4x3.spec.ts
?? tests/integration/export/presets-aspects.test.ts
?? tests/unit/renderer/aspect-labels-i18n.test.ts
?? tests/unit/renderer/project/create-new-project-aspects.test.ts
?? tests/unit/shared/export-compiler/compile-export-aspects.test.ts
?? tests/unit/shared/ipc-export-preset-ids.test.ts
?? tests/unit/shared/project-aspects.test.ts
?? tests/unit/shared/project-schema-aspects.test.ts
```
This report file is also untracked under `plans/.../reports/`. The type-safety scan flagged only `Object.keys/entries` (false positives) and pre-existing low `as` casts; no `any`, no `@ts-ignore`. No file in the diff exceeds 200 lines.

## Questions (unresolved)
1. Có ghi `database/DATABASE_DESIGN.md` (sizes của settings) và `database/MIGRATION_PLAN.md` (dòng v2) trong phase này không?
   - Khuyến nghị: để docs-manager làm sau phase 03, đúng mục Next Steps của phase; tôi chỉ sửa `docs/API_CONTRACT.md` vì test `ipc-contract` đọc file này.
   - Hệ quả nếu chọn sai: nếu cần cùng commit thì tài liệu schema lệch code một thời gian, chỉ ảnh hưởng người đọc, không ảnh hưởng build.
   - Độ tin cậy: cao.
2. Preset 720p cho 1:1 và 4:5 chưa có (đúng quyết định owner), nên export dialog của dự án 1:1/4:5 chỉ có một lựa chọn kích thước.
   - Khuyến nghị: giữ nguyên, thêm sau nếu Studio yêu cầu (cần migrate `lastExport.presetId` nếu đổi tên).
   - Hệ quả nếu chọn sai: thêm 720p sau phát hành chỉ là thêm id enum (IPC v6), không phá file cũ.
   - Độ tin cậy: cao.
3. Golden `aspect-4x3` đo trên máy này (Apple Silicon, VideoToolbox); SSIM nhỏ nhất 0.9877 so ngưỡng 0.98, dư khoảng 0.008.
   - Khuyến nghị: giữ ngưỡng 0.98 như các golden text hiện có; nếu máy CI khác encoder thì chỉnh theo số đo mới.
   - Hệ quả nếu chọn sai: ngưỡng quá chặt gây đỏ giả trên máy khác; quá lỏng thì bỏ sót lệch preview/export.
   - Độ tin cậy: trung bình-cao.
4. Chạy full `test:e2e` một lần trước khi sửa `project-trust.spec.ts`; sau đó chỉ chạy lại `tests/e2e/project` + spec preview-aspect.
   - Khuyến nghị: coordinator chạy full `test:e2e` một lần nữa khi hợp nhất hai track (khoảng 6 phút dưới khoá `out/`).
   - Hệ quả nếu chọn sai: một spec ngoài thư mục project có thể vẫn dùng literal schema/IPC; tôi đã `rg` toàn `tests/e2e` và chỉ thấy hai file đã sửa.
   - Độ tin cậy: cao.

## Fix round 1 (review: code-reviewer-261215-t110-p03-review.md; PM rulings M1 must, L2 add; L1, L3, L4, L5 not now)

### M1: real v1 fixture and the default-registry migration path
- New fixture `tests/fixtures/projects/v1-16x9-basic.beto.json` (4468 bytes, 16:9, `lastExport.presetId` `720p`, content in every list: 1 asset, 4 tracks, 2 clips, text overlay, 2 cues, 1 transition, Vietnamese text). It was NOT built from today's builders: I extracted the base commit with `git archive 830307a src/shared tests/support` into a scratch dir, ran that commit's `makeProject`/`makeAsset`/... (which write `schemaVersion: 1`) and validated the result with that commit's own `validateProjectV1` (printed `base validator: ok schemaVersion 1`). Written in the same format as the 0.1.1 save (`JSON.stringify(project, null, 2)` + newline). `git check-ignore` rc 1, so it is committable.
- New test file `tests/unit/main/project/project-v1-fixture-migration.test.ts` (90 lines), 4 tests, DEFAULT registry (no injected steps):
  - `test_projectMigration_v1_fixture_is_a_genuine_v1_document`: version 1, every list non-empty, `MIGRATIONS[1]` exists, current validator refuses it before migration.
  - `test_projectMigration_v1_fixture_open_migrates_to_current_and_matches_snapshot`: `openProjectFile` → `migratedFrom` 1, `CURRENT_SCHEMA_VERSION`, `validateProjectV1` ok, deep-equal to the fixture with only `schemaVersion` moved (assets compared from the fixture because open re-resolves asset paths), opening writes nothing.
  - `test_projectMigration_v1_fixture_first_save_writes_bak_with_original_bytes_and_a_v2_file`: save twice → exactly `vlog.beto.json` + `vlog.v1.bak.json`, backup bytes equal the fixture bytes (taken once), live file is v2, reopening it reports no `migratedFrom` and writes no second backup.
  - `test_projectMigration_v1_fixture_in_an_autosave_record_recovers_as_the_current_version`: autosave record holding the v1 fixture → `readAutosave` → `migratedFrom` 1, current version, valid.
- RED (scratch break of the migration: `MIGRATIONS = {}` in `src/shared/project-migrations/index.ts`, file restored from a saved copy right after): `npm run test:unit -- tests/unit/main/project/project-v1-fixture-migration.test.ts` rc 1, 4 failed. GREEN with the real `{ 1: (doc) => doc }`: rc 0, 4 passed.

### L2: still-frame pixel cap
- `tests/unit/shared/project-aspects.test.ts` gained `test_projectAspects_every_size_fits_the_still_frame_pixel_cap`: every `PROJECT_ASPECTS` size and every `EXPORT_PRESETS` size has width*height at most `STILL_MAX_PIXELS`. File is 45 lines.
- Teeth: with `4:3` set to 2880x2160 in a scratch change (restored right after) the run was rc 1 and printed `4:3: expected 6220800 to be less than or equal to 2073600`. Real table: rc 0, 3 passed.

### Re-run after the fix
- `npm run typecheck`: rc 0 (the first run after adding the test gave rc 2 for a typing error in my new test, `expected` was inferred as `{ schemaVersion: 2 }`; fixed with `Record<string, unknown>`, then rc 0)
- `npm run lint`: rc 0
- `npm run test:unit`: rc 0, 240 files, 2003 passed, 0 failed (+5 tests: 4 migration + 1 pixel cap)
- `node scripts/build-tools/with-out-lock.mjs -- npm run test:integration -- tests/integration/export/presets-aspects.test.ts tests/integration/export/export-ui-model.test.ts`: rc 0, 2 files, 15 passed
- Not re-run: golden, e2e, `gate:release` (no source behaviour changed in this round; only tests and one fixture were added). The coordinator re-runs golden at merge.
- Ownership: new files are `tests/fixtures/projects/v1-16x9-basic.beto.json` and `tests/unit/main/project/project-v1-fixture-migration.test.ts`, plus an edit to `tests/unit/shared/project-aspects.test.ts`. `git status --porcelain` now shows 46 entries (31 modified, the rest untracked); no Track A file touched. Scratch dir with the base-commit copy is in the session scratchpad, outside the repo.

### Open questions
1. Fixture dùng tên `v1-16x9-basic.beto.json` (reviewer đề xuất) thay cho `v1-minimal` PM gợi ý; nội dung là tài liệu đầy đủ chứ không tối thiểu.
   - Khuyến nghị: giữ tên hiện tại, vì phase 04 sẽ cần thêm `v2-...` và v3 cho `MIGRATION_PLAN.md` ("không xoá fixture cũ").
   - Hệ quả nếu chọn sai: chỉ đổi tên file và một hằng `FIXTURE` trong test; không ảnh hưởng hành vi.
   - Độ tin cậy: cao.
2. Fixture do builder của commit 830307a sinh ra, không phải do app 0.1.1 chạy thật; hai nguồn này cùng định dạng (validator của commit đó xác nhận), nhưng nếu Studio có file `.beto.json` thật thì nên thay hoặc bổ sung.
   - Khuyến nghị: nếu có một file thật từ Studio (đã xoá đường dẫn riêng tư), thêm làm `v1-studio-real.beto.json` ở phase sau.
   - Hệ quả nếu chọn sai: một trường chỉ xuất hiện trong file thật (ví dụ ghi bởi bản app cũ hơn) sẽ chưa có test; rủi ro thấp vì v1 chưa từng đổi định dạng.
   - Độ tin cậy: trung bình-cao.
