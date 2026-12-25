## Verdict
- Critical issues: 0
- Risk: medium
- Secret scan: clean
- Typecheck: pass (`npm run typecheck`, exit 0)
- Lint: pass (`npm run lint`, exit 0)
- Build: pass (`npm run build` under `with-out-lock`; `gate:release` not run by me, developer ran it)
- Tests: unit 2085/2085 (258 files); integration media + export 147 passed, 1 skipped (25 files, under lock, real ffprobe/ffmpeg); scripts fixtures `node --test scripts/fixtures/*.test.mjs` 47/47. Full integration, e2e, golden, perf: not run by me (developer reported them; out of the focus).
- Handoffs: performance-engineer (M-1)
- Plan tasks: 9/10, missing: s11 closure (security-auditor sign-off on the fix round + `gate:release` re-run by the caller); s6 is n/a (branch A)

## Scope
- Files reviewed: 30 modified + 17 untracked under src/, tests/, scripts/, docs/API_CONTRACT.md (all of `git diff 85d2540` plus `git ls-files --others --exclude-standard`; ignored `.avatar-session.lock`, symlinked node_modules/vendor, generated fixtures). Neighbour reads: `project-file-service.ts`, `relink-service.ts`, `derived-service.ts`, `export-job-spec.ts`, `segment-plan.ts`, `export-limits.ts`.
- Base..Head: `85d2540` .. working tree (branch feat/t111-images-p04, nothing committed).
- Track A files (`src/main/cli/**`, `scripts/cli/**`, `media-import-service.ts`, `electron.vite.config.ts`): not in the diff. Confirmed with `git status`.
- Every changed/new code file is under 200 lines (largest: `project-file-service.test.ts` 189, `ipc-contract.test.ts` 187, `probe-image.test.ts` 182, `project-types.ts` 173). `project-types.ts` and `probe-image.test.ts` are within ~20 lines of the cap.
- Scanners: security scan 0 findings over 50 files. Type-safety scan 4 HIGH, all on lines this diff did not write (`Object.keys`/`Object.entries` in `project-schema-defs.ts:24,34`, `Object.fromEntries` and `{}` in `overlay-stage.test.ts:27,95`), 20 LOW pre-existing `as NodeJS.ErrnoException` casts. Dropped as false positives.
- Repo unchanged by me: `git status --short` identical before/after and `git diff 85d2540 | shasum` = `97ae11fa43d25263754cc18d05014e431d794c01` before and after. All mutants ran in a copy under the session scratchpad, outside the repo.

## Critical
none

## High
none

## Medium

### M-1 [performance, handoff] Image export memory and time at the 50 MP cap are far above the NF1 thresholds, and nothing measures it
- `src/shared/export-compiler/clip-source-chain.ts:41` `preArgs: ['-pattern_type', 'none', '-loop', '1', '-framerate', String(p.fps), '-t', ...]`. Every image is one `-i` of the segment pass; all inputs of a ~25 s segment are open at once (`MAX_VIDEO_INPUTS_PER_SEGMENT = 64`, `export-limits.ts:4`).
- Plan NF1 / AC 6 (`≤ 1× timeline`, `≤ 2 GB RSS`) is tested only with 11 × 4000×3000 (12 MP): perf spec result 5.9 s for 15.466 s, 506 MB.
- Q4 allows 50 MP per picture. I ran the same input shape (8000×6000 = 48 MP JPEG, `-pattern_type none -loop 1 -framerate 30 -t 1.4`, fps/trim/scale/pad/format chain, 1080×1920, concat, null output; script in the session scratchpad `big/run.sh`, ffmpeg from `vendor/ffmpeg/bin`):

  | clips | timeline | wall | max RSS |
  |---|---|---|---|
  | 2 | 2.8 s | 3.3 s | 464 MB |
  | 12 | 16.8 s | 19.5 s (1.16×) | 2.03 GB |
  | 24 | 33.6 s | 39.2 s (1.17×) | 2.81 GB |

  So 12 phone-camera (50 MP Android) pictures in one segment already exceed both NF1 numbers; 64 inputs would be several GB. Not a crash on every Mac, but a user-visible slowdown and memory pressure that the AC never exercises. The auditor's S-01 pre-cap closes the forged-file case, not this honest-file case.
- Why it matters: FR-005 AC 6 names caps and the perf budget together; the cap is higher than the budget was proven for.
- Fix options (not mine to pick): lower the per-segment image budget, or make the segment planner cap concurrent image inputs, or accept and document it (Q below).

### M-2 [integration/docs] `docs/API_CONTRACT.md` channel and error tables do not carry the new v6 behaviour; only the Changelog row does
- `docs/API_CONTRACT.md:57` `| media:import | ... | (từng file) MEDIA_PROBE_FAILED, MEDIA_UNSUPPORTED, MEDIA_NOT_FOUND |`: no mention of `.jpg/.jpeg/.png` or the image reasons.
- `docs/API_CONTRACT.md:60` `media:stillFrame` error list names `MEDIA_NOT_FOUND`, `VALIDATION_ERROR`, `JOB_CANCELLED`, `FFMPEG_*`, `JOB_STALLED` but not the new `MEDIA_UNSUPPORTED` (`kind-mismatch`, `image-too-large`, `image-codec-mismatch`) / `MEDIA_PROBE_FAILED` `invalid-data` the code now returns (`still-frame-service.ts:111-113`); its text also still says the frame is decoded by "seek/fps/trim" and `VALIDATION_ERROR` `not-video` for audio is not described.
- `docs/API_CONTRACT.md:126` is the table that enumerates every `details.reason` of `MEDIA_*`; the three new reasons (`image-too-large`, `image-codec-mismatch`, `heic-not-supported`) and `kind-mismatch` are absent, and `export:start` (`export-service.ts:65-66` can now return `MEDIA_UNSUPPORTED`) has no row text for it.
- `tests/unit/shared/ipc-contract.test.ts` pins only the version number against the doc header, so nothing catches this drift. The Changelog row at :200 is correct and complete; the tables a reader consults are not.
- Fix: add the reasons to :126, the codes to the `media:stillFrame` and `export:start` rows, and the extensions to `media:import`. (docs-manager is already queued for MIGRATION_PLAN/DATABASE_DESIGN; this is the contract doc itself and is in this phase's file list.)

### M-3 [tests] The two `derived-plan.ts` image guards are redundant and neither is pinned alone
- `src/main/media/derived-plan.ts:41` `if (t.kind === 'image') return { proxy: false, thumbnails: false, waveform: false };` and `:49` `if (kind === 'image') return []; // ... (missing() agrees)`.
- Mutants M14 (remove the first) and M15 (remove the second) each survive 840 unit tests and, for M15, the integration `image-import` test; removing both together is killed by `test_imageImport_jpg_png_become_image_assets` (`expect(data.jobs).toEqual([])`). That is a real test but it needs the generated fixtures and a real ffprobe; no unit test covers `ensureDerivedAsset`/`missing` for an image.
- Impact is low (the two guards back each other up) but a later edit of either guard will not turn anything red. Add a unit test for `missing()` with `kind: 'image'` (and one for `ensureDerivedAsset` returning `[]` with no job queued).

## Low

### L-1 `checkImageFile` turns every open error into "no-such-file" and logs nothing
- `src/main/media/image-file-check.ts:29-32` `catch (err) { const code = ...; return fail('MEDIA_NOT_FOUND', 'The file could not be opened', { reason: code === 'EACCES' || code === 'EPERM' ? 'permission-denied' : 'no-such-file' }); }`. `O_NOFOLLOW` on a symlink gives `ELOOP`, a directory `EISDIR`, fd exhaustion `EMFILE`: all reported as a missing file, with no `log` line carrying the code. It is not a silent fallback (the caller gets a failure), but the cause is lost. Log the errno once (as the other media paths do) or map it like `project:save` does (`details.reason` = errno).

### L-2 `probe.ts` lost the blank line before the JSDoc of `probeFile`
- `src/main/media/probe.ts:17-18` `const MAX_JSON_BYTES = 4 * 1024 * 1024;` is now directly followed by `/** \`path\` must be a canonical path ...`. Style only.

### L-3 The `'image' : 'video'` decision is spelled out in three places
- `video-clip-chain.ts:74` `idx.assetById.get(...)?.kind === 'image' ? 'image' : 'video'`, `still-frame-service.ts:114` `r.asset.kind === 'image' ? 'image' : 'video'`, plus `kind: source === 'image' ? 'image' : 'media'` in two files. A `clipSourceOf(asset)` helper in `asset-kinds.ts` would give one place. Not worth a round on its own.

## Findings checked and clean (focus list)

1. Schema v3 migration. `MIGRATIONS = { 1: identity, 2: identity }` is correct: v3 only widens `MediaAsset.kind` and adds the optional `mirrored` (`project-schema-defs.ts`, `mirrored` is in the `optional` list of `object()`, so no v2 document needs it). `CURRENT_SCHEMA_VERSION = 3` flows to the schema `schemaVersion: { const }`, the CLI capabilities and `project-builder`. A v3 file opened by BETO 0.1.x hits `PROJECT_SCHEMA_UNSUPPORTED`, as the Changelog says.
2. The real v2 fixture `tests/fixtures/projects/v2-4x3-basic.beto.json` is genuine: I validated it with the base-commit (`85d2540`) `project-types.ts` + `project-schema-defs.ts` in a throwaway copy and the base validator accepts it (schemaVersion 2, 4:3 settings, `1080p-4x3`). It must be `git add`ed (untracked now; review-lessons V3).
3. `project-v2-fixture-migration.test.ts` mirrors the v1 test case for case (genuine-v2 doc refused by the current validator, open -> migratedFrom 2 -> validate -> snapshot minus `schemaVersion`, opening writes nothing, first save leaves `vlog43.v2.bak.json` with the original bytes once, reopen is not migrated, autosave record recovers). Negative control: mutant M1 (drop `MIGRATIONS[2]`) turns 6 tests red across this file and `project-migrations.test.ts`.
4. `-pattern_type none` everywhere an image2 input is built: `probe.ts:33`, `clip-source-chain.ts:41` (export + still frame share it), `overlay-stage.ts:40`; the spawn policy refuses any `-format_whitelist image2` `-i` without it (`ffmpeg-spawn-policy.ts:97`, reset after each `-i`). Mutants M4, M5, M6 and the probe mutant (integration) are all killed.
5. `durationUs = MAX_TIMELINE_US`: the source range rule needs no image branch, export ignores `inUs` (no `-ss`, `trim=end_frame` plus `-t` from the frame count), audio pass skips it through `hasAudio: false` (`timeline-index.ts:106`), derived jobs skip it, fingerprint stores 60 min consistently with relink (`relink-service.ts:189`). Negative: an image clip longer than 60 min minus `sourceInUs` still fails `SOURCE_RANGE_INVALID`, which is the intended D-d behaviour.
6. Still frame for images: `still-frame-service.ts:58` refuses only audio, `:114-115` passes `source`, `still-frame-pass.ts` uses the same chain; integration `test_stillFrame_image_asset_returns_the_upright_picture` passes. Mutant M8 (back to `!== 'video'`) killed.
7. IPC v6: `IPC_CONTRACT_VERSION = 6`, doc header `= 6`, Changelog row dated 2026-12-17, `ipc-contract.test.ts` updated; see M-2 for the table gap. Error reasons are free strings, so no enum change.
8. Six version-pinned tests outside the phase list: reviewed, each change is the minimal version bump or an extra identity step in an injected registry; accepted (PM ruling).
9. Track A and ownership: not touched. Files outside the original OWNED list (`export-service.ts`, `ffmpeg-spawn-policy.ts`, `overlay-stage.ts`) were assigned by the PM rulings for S-01 to S-03.

## Test quality (mutants, run in a copy outside the repo)
22 unit mutants + 4 integration mutants. Killed: M1-M13, M16-M22 and the integration probe/segment-pass mutants. Survived: M14, M15 (M-3), and removing `trim=end_frame` from the image chain survives the integration export (five pass) but is killed by the unit test `test_clipSourceChain_image_has_no_seek` (the chain unit test pins the filter list). Details:

| Mutant | File | Killed by |
|---|---|---|
| M1 drop `MIGRATIONS[2]` | project-migrations/index.ts | v2 fixture test (4), project-migrations.test (2) |
| M2 / M3 constraint rules | project-constraints.ts | project-constraints-image.test (1 each) |
| M4 chain without pattern_type | clip-source-chain.ts | clip-source-chain-image.test (3) |
| M5 spawn policy check off | ffmpeg-spawn-policy.ts | ffmpeg-spawn-policy-image2.test |
| M6 overlay without pattern_type | overlay-stage.ts | overlay-stage.test |
| M7 segment pass image -> video | video-clip-chain.ts | clip-source-chain-image.test (1); integration export (4) |
| M8 / M10 still-frame | still-frame-service.ts | still-frame guard tests (2 each) |
| M9 export guard off | export-service.ts | export-service-image-guard.test (2) |
| M11 placedLength | asset-kinds.ts | asset-kinds.test |
| M12 / M13 / M16 / M18 probe JSON | image-probe.ts | probe-image.test (1 each) |
| M17 pixel cap off | image-probe.ts | probe-image.test + export guard (3) |
| M19 extension list | allowed-extensions.ts | allowed-extensions.test |
| M20 kind-mismatch off | image-file-check.ts | 2 tests |
| M21 schema enum | project-schema-defs.ts | 1 test |
| M22 64 MiB cap off | image-file-check.ts | 1 test |

review-lessons walk: T1 (fixtures): image fixtures cover JPG, PNG with alpha, EXIF 6, `%03d` name, too large, text-as-jpg, double-SOF and JPEG-LS SOF, and `probe-image.test.ts` covers all 8 EXIF matrices, so the shape variety is good; the one narrow spot is that the export integration only builds an EXIF 6 picture (mirrored values 2/4/5/7 are verified by the spike by pixel and by the unit matrix, not in the export integration). T2: negative controls shown above. T3: the new unit/integration/scripts files sit in the `unit`, `integration` vitest projects and `scripts/**/*.test.mjs` (`npm run test:scripts`); confirmed they ran. T4: loops over cases carry fixed lists (EXIF 1-8). T5: HEIC refusal and kind-mismatch policies are pinned by tests. S1/S3: the import and export/still-frame branches use one helper (`checkAssetFile`), so no asymmetry. G5: `jpegSize` is bounded to 4096 steps. V2: no file over 200 lines. V3: untracked files must be `git add`ed before any pack/CI build: `v2-4x3-basic.beto.json`, `image-fixtures.mjs`, the new `src/` and test files, and three report files.

## Tech debt
- `src/shared/export-compiler/clip-source-chain.ts:35-45`: `-loop 1 -framerate <fps>` decodes the same picture once per output frame (the spike measured 0.44x real time at 12 MP). It is the only 51-filter-safe way that produced the right frame count, but it is what makes M-1 scale with pixels. A decode-once path would need a `loop` filter or an ffmpeg rebuild (T-116).
- `src/main/media/image-probe.ts` holds a hand-written JPEG/PNG header walker (125 lines). It is bounded and tested; keep it out of any other reader to avoid a second parser.
- `src/main/media/probe.ts` / `image-file-check.ts`: the check-then-open window (file swapped after the header check) is accepted by the auditor (needs local write access).

## Declined to judge
- Video pixel cap: out of this diff, goes to T-120 (PM ruling).
- HEIC off: owner decision pending (PM ruling).
- Swapped-valid-picture framing change at export (file replaced by a different valid picture of another size): accepted by PM.
- Renderer behaviour (media bin, timeline, preview of images): phase 05.
- A forged project with `kind: 'image'` and `probe.hasAudio: true` would be sent to the audio pass with the default demuxer whitelist; ffmpeg refuses the JPEG there (`Format not on whitelist`) so the export fails with a generic ffmpeg error. Not a safety problem; no constraint rejects it at validation. Left to the auditor's judgement.
- Security depth (decoder surface, OWASP): covered by `security-auditor-261217-t111-p04-image-import-export.md` (0 Critical/High, S-01..S-03 fixed in the fix round, verified here by M5, M9, M10, M18 and the S-01 tests).

## Positive observations
- `checkAssetFile` as one shared guard for import, export and still frame keeps the three entry points symmetric and is easy to test; each branch has a test that spawns nothing.
- `fitFilters` extraction keeps the video and image chains identical after the source stage, which is what makes the letterbox rule (AC 4) hold for both.
- The v2 fixture test is a faithful mirror of the v1 one, including the "fixture is genuine" test that fails if someone regenerates it from today's builders.
- Header check before any process, bounded segment walk, `O_NOFOLLOW|O_NONBLOCK`: small, with a test per failure branch.

## Recommended actions
1. Ruling on M-1 (below); if the budget is to hold at 50 MP, measure the real pipeline (x264 output, 11-24 clips) with `performance-engineer` and lower the image cap or the images-per-segment, otherwise write the measured ceiling into the plan/FR as a known limit.
2. Update `docs/API_CONTRACT.md` tables at :57, :60, :126 and the `export:start` row (M-2); add a doc-vs-code check if cheap.
3. Add the two unit tests for `derived-plan.ts` image guards (M-3).
4. `git add` every untracked file listed under V3 before the commit; then the caller re-runs `npm run gate:release` and gets the auditor's sign-off on the fix round to close s11.
5. L-1 (log or map the errno in `checkImageFile`).

## Questions for the user
1. Should the 12 MP perf budget (≤ 1× timeline, ≤ 2 GB RSS) also hold at the 50 MP cap, or is the cap allowed to exceed it?
   - Khuyến nghị: giữ cap 50 MP nhưng ghi rõ trong FR/plan rằng 12 ảnh 48 MP trong một đoạn export dùng khoảng 2 GB và chậm hơn thời gian thực (đo của tôi: 12 ảnh = 19,5 s cho 16,8 s, 2,03 GB; 24 ảnh = 2,81 GB); nếu chủ sản phẩm muốn giữ ngưỡng 2 GB thì hạ số ảnh mỗi đoạn hoặc cap xuống khoảng 24 MP, quyết ở T-116/T-120 cùng cap video.
   - Hệ quả nếu chọn sai: nếu bỏ qua mà người dùng ghép nhiều ảnh điện thoại 50 MP, export có thể chậm hoặc ép RAM máy 8 GB; nếu hạ cap vội thì ảnh 48 MP hợp lệ bị từ chối ở import.
   - Độ tin cậy: trung bình (số đo thật nhưng bằng đầu ra null và concat, chưa qua pipeline x264 đầy đủ).
2. Is the Contract doc update (M-2) to be done in this phase before merge or deferred to docs-manager with the MIGRATION_PLAN rows?
   - Khuyến nghị: làm trong phase này; API_CONTRACT là "interface freeze" nằm trong danh sách file của phase, chỉ vài dòng bảng.
   - Hệ quả nếu chọn sai: phase 05 và Track A đọc bảng cũ sẽ không biết các `details.reason` mới của `export:start`/`media:stillFrame`.
   - Độ tin cậy: cao (dòng `:57`, `:60`, `:126` đã đối chiếu với `export-service.ts:65-66`, `still-frame-service.ts:111-113`).
