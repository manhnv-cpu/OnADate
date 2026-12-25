## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-a923c16eb5e0be1ef/plans/20261215-0735-beto-studio-fr-batch-1/reports/fullstack-developer-261217-t111-p04-image-import-export.md
- Phase: phase-04-t111-image-import-export · Plan: plans/20261215-0735-beto-studio-fr-batch-1 · Status: partial (s1-s10 done; s11 security-auditor not run, stopped before it as the brief says)
- Worktree: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/.claude/worktrees/agent-a923c16eb5e0be1ef · Branch: feat/t111-images-p04 from 85d2540 · nothing committed
- Tasks: s1 spike: done · s2 fixtures: done · s3 schema v3: done · s4-s5 probe: done · s6 EXIF reader: not needed (branch A) · s7 import integration: done · s8 chain: done · s9 export integration: done · s10 perf: done · s11 audit: not started (caller stop) + gate: done (rc 0)
- Files changed: 26 modified, 14 new (list below). All within OWNED: NO, 6 test files outside the phase list (version-pinned tests, Ruling R4) + v2 fixture/test (brief asked for them)
- Typecheck: `npm run typecheck` exit 0 · Lint: `npm run lint` exit 0 · Unit: `npm run test:unit` exit 0, 255 files, 2077 passed · Scripts: `npm run test:scripts` exit 0, 292 pass 0 fail · Integration: `with-out-lock -- sh -c "npm run build && npm run test:integration"` exit 0, 41 files, 231 passed 1 skipped · E2E: `npm run e2e:locked -- tests/e2e/project tests/e2e/media` exit 0, 30 passed · Perf: `npm run perf:locked -- tests/perf/export-images-high-res.spec.ts` exit 0, 1 passed · Gate: `npm run gate:release` exit 0 (last command) · Not run: golden (phase 04 names none; G5 is phase 05), full `test:e2e` (brief asked project + media only)
- RED evidence: see "RED → GREEN" below (each step failed before its code, for the expected reason)
- Contract: `MediaAsset.kind` + `'image'`, `MediaProbe.mirrored?`, `CURRENT_SCHEMA_VERSION = 3`, `MIGRATIONS[2]` identity, `IPC_CONTRACT_VERSION = 6` (+ API_CONTRACT row), `src/shared/project/asset-kinds.ts` (`IMAGE_SOURCE_DURATION_US`, `DEFAULT_IMAGE_CLIP_US`, `isVisualAsset`, `placedLengthUs`), `IMAGE_EXTENSIONS` in `allowed-extensions.ts`, `ClipSourceChainInput.source`, `StillFrameInput.source`
- Rulings: 6 (below)
- Needs outside OWNED: none blocking. Track A at merge: `cli-import.ts` gets images through `MEDIA_EXTENSIONS` with no change; `cli-capabilities` reads `CURRENT_SCHEMA_VERSION` (now 3), CLI unit + integration tests passed here
- Unblocks: phase 05 (timeline, bin, preview, golden G5)
- Deferred / known gaps: security-auditor (s11) · docs-manager: DATABASE_DESIGN kinds, MIGRATION_PLAN v3 row, TECHNICAL_DESIGN image input · export does not re-check the picture file (see Q2) · HEIC off (Q1)

## Spike (s1)
Report: `reports/fullstack-developer-261217-t111-image-decode-spike.md`. EXIF **branch A** (ffprobe shows the display matrix on the first frame; ffmpeg autorotate turns all 8 Orientation values correctly). **HEIC off**: sips HEIC is a tile grid; ffmpeg fails `No such filter: 'xstack'`. `%d` trap is real; `-pattern_type none` fixes it. `-framerate 30` 0.62 s / 168 MB for a 4000×3000 1.4 s clip; `-framerate 1` gives 30 frames instead of 42.

## RED → GREEN (commands run in this session)
| Step | RED (before code) | GREEN |
|---|---|---|
| s2 | `node --test scripts/fixtures/fixture-specs.test.mjs` rc 1, 3 fail (new names + `test_fixtureSpecs_image_fixtures_have_expected_orientation`); `image-fixtures.test.mjs` rc 1 `ERR_MODULE_NOT_FOUND` | 13 pass; `with-out-lock -- npm run fixtures:gen` rc 0, 19 files, `img-portrait-exif6-4000x3000.jpg … EXIF 6 shown 3000x4000 with the red marker top-left` |
| s3 | 5 files rc 1: 8 failed (`expected 5 to be 6`, `expected [ '1' ] to deeply equal [ '1', '2' ]`, `expected 2 to be 3`, v2 fixture `migratedFrom undefined`), asset-kinds/constraints-image `Cannot find package '@shared/project/asset-kinds'` | 6 files 46 passed (v1 fixture test included) |
| s4 | `probe-image.test.ts` rc 1 `Cannot find module …/image-probe` | `tests/unit/main/media` 12 files 136 passed |
| s5 | `allowed-extensions.test.ts` `× test_allowedExtensions_image_extensions_are_media` | 26 passed |
| s7 | mutant (probe without `-pattern_type none`): `image-import.test.ts` 2 failed (trap read the 3000x4000 sibling) — test written after s4/s5 code, so RED is shown by this mutant; probe.ts restored, `rg -c` confirms | 5 passed |
| s8 | `clip-source-chain-image.test.ts` 5 failed (`expected [ '-ss', '4.983334', … ] to deeply equal [ '-pattern_type', 'none', … ]`, `expected 'media' to be 'image'`) | export-compiler 24 files 269 passed |
| s9 | `image-clips-export.test.ts` 1 failed `VALIDATION_ERROR {"reason":"not-video"}` (still frame); the 4 export tests already passed because s8 was in | 2 files (with `still-frame.test.ts`) 8 passed |
| s10 | threshold test, no RED | `PERF_JSON {"seconds":5.9,"timelineSeconds":15.466,"peakRssMB":506,"samples":21}` |

## Rulings
- R1: EXIF branch A, HEIC off, as measured by the spike · because plan step 1 makes the spike decide and no owner decision names a branch (PROJECT_STATUS "Owner decisions (2026-12-15)" has only Q4 caps) · cost if wrong: none for EXIF (all 8 values checked by pixel); HEIC needs a rebuild anyway.
- R2: no `orientation` field in `ClipSourceChainInput` and no filter-schema change · because branch A = ffmpeg applies EXIF itself; the plan adds them only for B/C · cost if wrong: phase 05 preview may want `rotation/mirrored`; they are on `MediaProbe`.
- R3: decompression-bomb guard before any spawn: probe.ts opens the picture (`O_NOFOLLOW|O_NONBLOCK`), refuses > 64 MiB, reads ≤ 512 KiB and `checkImageHeader` (image-probe.ts) checks magic vs extension and the size in JPEG SOF / PNG IHDR (bounded segment walk, no recursion); ffprobe then runs with `-max_pixels 50000000 -pattern_type none` · because measured: a 12000×6000 PNG costs 221 MB RSS in a plain `ffprobe -show_streams` (PNG has no header-only path; a 65535² header would be GBs) and with `-max_pixels` ffprobe returns width 0 (cannot tell "too large" from "broken") · cost if wrong: one more small parser for the auditor; a JPEG whose SOF lies after 512 KiB of APP segments is refused as `invalid-data`.
- R4: updated 6 version-pinned tests outside the phase file list: `tests/unit/shared/project-schema-aspects.test.ts` (is_2 → is_3), `tests/unit/main/project/autosave-service.test.ts` + `project-file-service.test.ts` (injected registry + step 2), `scripts/fixtures/fixture-builders.test.mjs` (image kinds are built by image-fixtures.mjs), `tests/e2e/project/new-project-aspects.spec.ts` + `new-save-open.spec.ts` (`schemaVersion` 3) · because the schema bump the phase mandates turns them red; all are Track B area (T-110 edited the same files), none is Track A · cost if wrong: reviewer may want them listed in the phase.
- R5: `.heic`/`.heif` stay out of `MEDIA_EXTENSIONS` (dialog/drop never grant them); `probeFile` refuses them with `MEDIA_UNSUPPORTED heic-not-supported` before spawn · because granting a file that cannot be decoded only to refuse it adds surface · cost if wrong: a user who drops a HEIC sees it in "skipped" instead of a HEIC-specific message (renderer copy is phase 05).
- R6: new error reasons `image-too-large`, `image-codec-mismatch`, `heic-not-supported` (free strings in `details.reason`, enum unchanged); text named `.jpg` → `MEDIA_PROBE_FAILED invalid-data` like `not-media.mp4` · cost if wrong: renderer wording only.

## What changed
- Schema/contract: `project-types.ts`, `project-schema-defs.ts` (kind enum, optional `mirrored`), `project-migrations/index.ts` (`2: identity`), `project-constraints.ts` (audio asset on video track and image on audio track → `REF_MISSING`), `ipc-contract.ts` v6, `docs/API_CONTRACT.md` header + Changelog row, `asset-kinds.ts`.
- Import: `allowed-extensions.ts` (`IMAGE_EXTENSIONS` in `MEDIA_EXTENSIONS`), `probe.ts` (HEIC refusal, size/header check, image2 args), `image-probe.ts` (header + JSON parse: codec must match extension, ≤ 50 MP, rotation + mirrored from the frame display matrix, displayed size, `durationUs = MAX_TIMELINE_US`, `hasAudio: false`), `probe-parser.ts` (`parseProbeJson(json, mode)`), `derived-plan.ts` (image → no proxy/sprite/waveform job; `DerivedTarget.kind` widened so `media-import-service.ts` compiles unchanged).
- Export/preview: `clip-source-chain.ts` (`source: 'image'` → preArgs `-pattern_type none -loop 1 -framerate <fps> -t <dur>`, `fps=…:eof_action=pass`, `trim`, then the shared setpts/scale/pad/format/setsar), `video-clip-chain.ts` (input kind `image` → `-format_whitelist image2`), `still-frame-pass.ts` + `still-frame-service.ts` (image assets accepted; audio still refused).
- Fixtures: `fixture-specs.mjs` (7 image specs), `image-fixtures.mjs` (source-filter drawings, EXIF APP1 injection, verification through `-pattern_type none`), `generate-fixtures.mjs` dispatch. `tests/fixtures/projects/v2-4x3-basic.beto.json`: v1 fixture + 4:3 settings + `1080p-4x3` preset, schemaVersion 2, validated by the 85d2540 validator before any edit (must be `git add`ed; not ignored).
- Tests new: `probe-image`, `asset-kinds`, `project-constraints-image`, `clip-source-chain-image`, `project-v2-fixture-migration`, `image-fixtures.test.mjs`, integration `image-import` + `image-clips-export`, perf `export-images-high-res`.

## Environment
`node_modules` and `vendor/ffmpeg` are symlinks to the main checkout (ignored via `.git/info/exclude`, like the T-110 worktree). Every out/, fixtures, integration, e2e, perf run held `with-out-lock.mjs` (waited ~10 min once for the other developer's pid 43304). A runaway `ffmpeg -loop 1` I started in an exploratory command (oversized picture under `-max_pixels`) was killed by its own command line; no other process touched.

## Unresolved questions
1. HEIC is off (spike b: needs `xstack`, an ffmpeg rebuild). Plan step 1 says PM shows this to the owner. Khuyến nghị: chấp nhận HEIC off cho T-111 (FR-005 ghi "nên có"), báo video team xuất JPEG; thêm `xstack` vào đợt rebuild ffmpeg (T-116) kèm audit đường HEIF. Hệ quả nếu chọn sai: nếu Studio cần HEIC ngay thì ảnh iPhone phải đổi định dạng tay trước khi import. Độ tin cậy: cao.
2. Export does not re-check a picture after import (no fingerprint check on `export:start`, same as video). A picture swapped on disk for a decompression bomb would be decoded by the export ffmpeg without the 50 MP cap; `-max_pixels` on the export input instead makes `-loop 1` repeat the decode error until the stall/job timeout (measured). Khuyến nghị: security-auditor quyết ở s11; hướng nhẹ nhất là kiểm tra lại header (`checkImageHeader`) của mỗi ảnh trong main trước `export:start`. Hệ quả nếu chọn sai: một file bị đổi sau import có thể làm ffmpeg ngốn vài GB RAM trong lúc xuất. Độ tin cậy: trung bình.
3. Six version-pinned tests outside the phase list were updated (R4). Khuyến nghị: chấp nhận, ghi vào phase/PR. Hệ quả nếu chọn sai: không có; để nguyên thì unit/e2e đỏ. Độ tin cậy: cao.
4. `database/MIGRATION_PLAN.md` v3 row not written (phase "Next Steps" gives it to docs-manager, as for v2). Khuyến nghị: docs-manager ghi cả hàng v2 và v3 sau phase 05. Hệ quả nếu chọn sai: tài liệu migration thiếu 2 hàng cho tới lượt docs. Độ tin cậy: cao.

## Fix round 1 (s11 security audit, PM rulings S-01/S-02/S-03)

Status: completed. All three findings fixed test-first. Still uncommitted, on branch `feat/t111-images-p04`.

### Summary (round 1)
- Tasks: S-01 done · S-02 done · S-03 done. Not in this round: the video pixel cap goes to T-120; HEIC stays off.
- Files changed in round 1:
  - **New:** `src/main/media/image-file-check.ts` (44 lines); tests `tests/unit/main/export/export-service-image-guard.test.ts` (73), `tests/unit/main/media/still-frame-service-image-guard.test.ts` (67), `tests/unit/main/jobs/ffmpeg-spawn-policy-image2.test.ts` (27).
  - **Edited:**
    - `src/main/export/export-service.ts` (+3)
    - `src/main/media/still-frame-service.ts`
    - `src/main/media/probe.ts` (helper moved out, now 63 lines)
    - `src/main/media/image-probe.ts` (first-frame check)
    - `src/main/ffmpeg/ffmpeg-spawn-policy.ts` (+9/-1)
    - `src/shared/export-compiler/stages/overlay-stage.ts` (+2/-1)
    - `scripts/fixtures/image-fixtures.mjs`, `fixture-specs.mjs`, plus their tests
    - `tests/unit/main/media/probe-image.test.ts`, `tests/unit/shared/export-compiler/overlay-stage.test.ts`
    - `tests/integration/media/image-import.test.ts`
    - `docs/API_CONTRACT.md` (v6 row)
  - Ownership: the spawn policy, overlay-stage, export-service and the new test files were outside the original OWNED list; the PM rulings for this round assigned them. Nothing under `media-import-service.ts`, `src/main/cli/**`, `scripts/cli/**` or `electron.vite.config.ts` was touched.
- Contract: no type change. The v6 changelog row now says `export:start` and `media:stillFrame` re-check pictures and may return `MEDIA_UNSUPPORTED` `kind-mismatch`, `image-too-large` and `image-codec-mismatch`, or `MEDIA_PROBE_FAILED` `invalid-data`. `details.reason` is a string, so the enum is unchanged.

### What was done
- **S-01 (Medium).**
  - `checkImageFile` moved from `probe.ts` to the shared helper `image-file-check.ts`, with no change in behaviour.
  - New `checkAssetFile(kind, path)` in the same helper:
    - it refuses `MEDIA_UNSUPPORTED kind-mismatch` when `(kind === 'image') !== (imageCodecOf(path) !== null)`;
    - otherwise, for a picture, it runs the 64 MiB stat cap and the header check (magic bytes plus a size of 50 MP or less).
  - `export-service.ts` `assetPathsOf` calls it after `access`, before temp-dir/compile/enqueue.
  - `still-frame-service.ts` `render()` calls it after `access`, before the graph is built and before the spawn.
  - Export has no `-max_pixels` on its input; we rely on the header check, as the ruling asked.
- **S-02 (Low).**
  - `parseImageProbe` now needs `frames[0]` to have width and height equal to the stream's; otherwise it returns `MEDIA_PROBE_FAILED invalid-data`.
  - Two generated fixtures were added through `addSecondSof` in `scripts/fixtures/image-fixtures.mjs`:
    - `img-double-sof-16x16.jpg`: SOF0 16×16, then SOF0 16000×16000;
    - `img-jpegls-sof55-16x16.jpg`: SOF0 16×16, then SOF55 (JPEG-LS).
  - `verifyImageFixture` checks that neither decodes a frame.
- **S-03 (Low).**
  - `validateFfmpegArgs` refuses an `-format_whitelist image2` input unless `-pattern_type none` comes before its `-i`. The option is reset after each `-i`, so it does not carry over to the next input.
  - The overlay inputs now carry `-pattern_type none` as their first preArg.

### RED → GREEN
| Finding | RED (before the fix) | GREEN (after) |
|---|---|---|
| S-03 | `npx vitest run --project unit tests/unit/main/jobs/ffmpeg-spawn-policy-image2.test.ts tests/unit/shared/export-compiler/overlay-stage.test.ts` → 2 failed: `test_validateFfmpegArgs_image2_input_without_pattern_type_none_is_refused`, plus the overlay preArgs expectation | unit `tests/unit/main/jobs`, `tests/unit/shared/export-compiler` and `tests/unit/main/export` → rc 0, 54 files, 494 passed |
| S-02 | `test_probeImage_no_decoded_frame_is_invalid_data` failed (1 failed); in scripts, 4 failed (spec names, `addSecondSof` missing) | unit `tests/unit/main/media` → 137 passed; scripts fixtures → 21 passed; `fixtures:gen` rc 0, both new files report "no decoded frame" |
| S-01 | export plus still-frame guard tests → rc 1, `4 failed / 1 passed`. Export said `expected null to match object { code: 'MEDIA_UNSUPPORTED' … }` (the job was accepted). Still-frame said `expected { ok: true, data: … } to match …` (ffmpeg ran). The 1 pass is the valid-PNG control. | `tests/unit/main/export` and `tests/unit/main/media` → rc 0, 28 files, 246 passed |

The S-01 tests:
- `test_exportStart_image_asset_bomb_header_is_image_too_large_without_spawn`: PNG IHDR 12000×12000, and `specs` and `tmpEntries()` are both empty.
- `test_exportStart_kind_and_extension_disagree_is_kind_mismatch_without_spawn`
- `test_exportStart_valid_picture_header_is_enqueued`
- `test_stillFrame_image_kind_on_mp4_path_is_refused_without_spawn`: image on `.mp4` and video on `.jpg`, with `runs() === 0`.
- `test_stillFrame_image_bomb_header_is_image_too_large_without_spawn`

### Verification (full re-run after all three fixes)
| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Unit | `npm run test:unit` | exit 0, 258 files, 2085 passed |
| Scripts | `npm run test:scripts` | exit 0, 294 pass, 0 fail |
| Build + integration | `node scripts/build-tools/with-out-lock.mjs -- sh -c "npm run fixtures:gen && npm run build && npm run test:integration"` | exit 0, 41 files, 232 passed, 1 skipped (that skip was already there) |
| Integration, verbose | image-import + image-clips-export + text-overlay-burn, under lock | exit 0, 14 passed, including `test_imageImport_undecodable_jpegs_are_invalid_data` and all 3 text-burn tests |
| E2E | `npm run e2e:locked -- tests/e2e/project tests/e2e/media` | exit 0, 30 passed |
| E2E | `npm run e2e:locked -- tests/e2e/export tests/e2e/text` | exit 0, 28 passed; this covers the overlay export `export-text-burn.spec.ts` |
| Golden | `with-out-lock … run-awake … npm run test:golden -- tests/golden/text-subtitles.spec.ts` | exit 0, 9 passed; the overlay golden is unchanged |
| Release gate (last) | `npm run gate:release` | exit 0, "no test hooks in …/out" |

Other checks:
- Type-safety scan: 4 HIGH, all on lines this round did not write. Two are `Object.keys`/`Object.entries` in `project-schema-defs.ts`; two are `Object.fromEntries` and a `{}` value in `overlay-stage.test.ts`, which the scanner misreads as types. The `as NodeJS.ErrnoException` in `image-file-check.ts:31` is the same LOW cast that was in `probe.ts`.
- Every new or edited file is under 200 lines.
- `git status --porcelain` shows only phase files, plus the auditor's report (untracked, written by s11).

### Rulings (round 1)
- **Ruling: the still-frame check runs before the `mine !== ticket` superseded check, and its result is returned after it.**
  - Because: a newer request still wins, the same as with `access`, and the check finishes before any spawn.
  - Cost if wrong: none for safety. In a narrow race, a superseded request answers "superseded" instead of a picture error.
- **Ruling: `checkAssetFile` returns `ok(null)` for video and audio.**
  - Because: the ruling only asks for the kind/extension agreement for those kinds. The video pixel cap is T-120.
  - Cost if wrong: video bombs stay out of scope until T-120.
- **Ruling: the kind check uses only the extension (`imageCodecOf`).**
  - Because: image2 chooses its decoder from the extension, and the header check then requires the magic bytes to match that codec.
  - Cost if wrong: a `.png` file that holds a JPEG is refused as `image-codec-mismatch`, which is the same behaviour as import.

### Unresolved questions (round 1)
1. **Should `checkAssetFile` also re-run the full ffprobe at export, to catch a file that was swapped for another valid picture whose size is different?**
   - Khuyến nghị: no. The header check caps the decode at 50 MP, and the export scales and pads to the preset whatever the size, so a different size only changes the framing.
   - Hệ quả nếu chọn sai: if the owner wants exact-size integrity, a swapped picture exports with different framing and no error. That is low impact.
   - Độ tin cậy: medium-high.
2. **Should the audit's dsof/sof55 cases also get a "no decoded frame" check at export time? Today the export relies on the import probe and on ffmpeg failing to decode.**
   - Khuyến nghị: no. At export such a file decodes to nothing; ffmpeg exits non-zero, which gives an `EXPORT_FAILED` job error, not a hang. The header check has already capped the declared size.
   - Hệ quả nếu chọn sai: a forged project with such a file gets a generic export error instead of `invalid-data`. That is cosmetic.
   - Độ tin cậy: medium. The export path with such a file was not run in this round.

## Fix round 2 (code review M-2, M-3, L-1, L-2; PM delegation C)

Status: completed. Uncommitted. L-3 was skipped as ruled. M-1 and R-01 have no code change; both are under Known limitations below.

### What changed
- **M-2**, in `docs/API_CONTRACT.md` (+6/-5):
  - `media:import` row: accepts `.jpg`/`.jpeg`/`.png` and makes no derived jobs for them. The row lists the image reasons.
  - `media:stillFrame` row:
    - adds `MEDIA_UNSUPPORTED` (`kind-mismatch`, `image-too-large`, `image-codec-mismatch`);
    - adds `MEDIA_PROBE_FAILED` `invalid-data`;
    - adds the image open reasons and `VALIDATION_ERROR` `not-video`;
    - notes that the image chain uses `-loop 1` and no seek.
  - `export:start` row: adds `MEDIA_UNSUPPORTED` / `MEDIA_PROBE_FAILED`, the pre-spawn re-check, and the reasons (`export-service.ts:65-66`).
  - Error table (`MEDIA_*` reasons): adds `image-too-large`, `image-codec-mismatch`, `heic-not-supported`, `kind-mismatch` and `open-failed`.
  - v6 changelog row: adds `open-failed`.
- **M-3**: new `tests/unit/main/media/derived-plan-image.test.ts` (37 lines). It uses the real cache manager and job runner from `derived-service-harness`. No change to `derived-plan.ts`.
- **L-1**, in `src/main/media/image-file-check.ts` (49 lines):
  - ENOENT/ENOTDIR → `MEDIA_NOT_FOUND no-such-file`.
  - EACCES/EPERM → `permission-denied`, as before.
  - Any other error → `MEDIA_NOT_FOUND open-failed`, plus `log.warn('picture could not be opened', { code })`. The code comes from `logCode`: errno-shaped only, never the path.
  - New test file `tests/unit/main/media/image-file-check-open-errors.test.ts` (54 lines).
- **L-2**: `probe.ts` has its blank line back before the `probeFile` JSDoc (64 lines).

### RED → GREEN
| Item | RED | GREEN |
|---|---|---|
| M-3 `missing()` guard (:41) | Mutant A removes only that line. `npx vitest run --project unit tests/unit/main/media/derived-plan-image.test.ts` gives rc 1, `1 failed \| 1 passed`: `test_derivedPlan_missing_for_image_with_empty_cache_needs_nothing`, "expected { proxy, … } to deeply equal { proxy: false, … }" | Original restored (`cmp` equal): rc 0, 2 passed |
| M-3 `ensureDerivedAsset` guard (:49) | Mutant B removes only that line. rc 1, `1 failed \| 1 passed`: `test_derivedPlan_ensureDerivedAsset_image_queues_nothing_and_remembers_no_profile`, "expected '720p-cfr30-v1' to be undefined" | Same as above |
| L-1 | `image-file-check-open-errors.test.ts` gives rc 1, `1 failed \| 2 passed`. The ELOOP case still returned `no-such-file`. | `tests/unit/main/media` + `tests/unit/main/export`: rc 0, 30 files, 251 passed |

How the M-3 tests work:
- With mutant A, `missing()` says a picture needs a proxy, because the cache is empty.
- With mutant B, `missing()` still returns nothing needed, but `ensureDerivedAsset` records a proxy profile for the picture first. The test pins that.
- Each mutant is killed by exactly one test.

### Verification (after the last edit)
| Check | Command | Result |
|---|---|---|
| Typecheck | `npm run typecheck` | exit 0 |
| Lint | `npm run lint` | exit 0 |
| Unit | `npm run test:unit` | exit 0, 260 files, 2090 passed |
| Media + export integration | `node scripts/build-tools/with-out-lock.mjs -- sh -c "npm run build && npm run test:integration -- tests/integration/media tests/integration/export"` | exit 0, 25 files, 147 passed, 1 skipped (the skip was already there) |
| Release gate (last, not wrapped) | `npm run gate:release` | exit 0, "no test hooks in …/out" |

Other checks:
- `git status --porcelain`: only phase files and the plan reports are modified or new.
- Every new or edited file is under 200 lines.

### Rulings (round 2)
- **Ruling: the reason for other open errors is the fixed string `open-failed`, not the errno itself. The errno goes only to the log.**
  - Because: the reasons are documented strings that a client can match on. The errno stays visible to support through the log.
  - Cost if wrong: a client cannot tell ELOOP from EMFILE without reading the log.
- **Ruling: the ENOENT/ENOTDIR message is now "The file could not be found".**
  - Because: it is the same message as the probe's no-such-file. No test or client matches on the message.
  - Cost if wrong: only the wording changes.

### Known limitations (accepted by the PM; ticketed, no code change in T-111)
- **M-1: image export memory and time at the 50 MP cap.**
  - Each picture is one `-i … -loop 1 -framerate <fps>` input. It is decoded once per output frame, and every input of a segment is open at the same time (up to 64).
  - The reviewer's measurement used 8000×6000 = 48 MP JPEGs at 1080×1920 with a null output:
    - 2 clips: 3.3 s for 2.8 s of timeline, 464 MB RSS;
    - **12 clips: 19.5 s for 16.8 s (1.16×), 2.03 GB RSS**;
    - 24 clips: 39.2 s for 33.6 s (1.17×), 2.81 GB RSS.
  - So NF1 (≤ 1× timeline, ≤ 2 GB RSS) is proven only at 12 MP: 11 × 4000×3000 gave 5.9 s for 15.466 s and 506 MB.
  - Follow-up: lower the images per segment or the cap, or decode each picture once (a `loop` filter, which needs an ffmpeg rebuild, T-116).
- **R-01: an undecodable picture that passes the header check spins until the watchdog.**
  - Examples: a second SOF after a valid 16×16 SOF0, a JPEG-LS SOF, or corrupt entropy/IDAT data. It can reach export or a still frame through a forged project, or through a file swapped after import.
  - image2 `-loop 1` keeps retrying the decode and writes no progress. The job ends as `JOB_STALLED` after **about 60 s at export** (the auditor measured 60,185 / 60,180 ms) and **about 20 s for a still frame** (20,008 / 20,003 ms).
  - Cost: CPU only, about 6.6 MB RSS. One export and one still frame can run at a time.
  - Import refuses these files, because the first decoded frame must match the stream size (S-02).
  - Follow-up option (b) from the auditor: re-run `probeFile` for each picture in `assetPathsOf`.

### Unresolved questions (round 2)
1. **Should `open-failed` carry the errno in `details` (for example `details.errno: 'ELOOP'`) so the UI can explain "this is a shortcut/alias, pick the original file"?**
   - Khuyến nghị: not now. The import dialog already resolves symlinks to canonical paths, so ELOOP only happens on a race or a forged project. The log keeps the code.
   - Hệ quả nếu chọn sai: in the rare case, the user sees a generic "could not be opened" with no hint, and support reads the log.
   - Độ tin cậy: medium-high.
