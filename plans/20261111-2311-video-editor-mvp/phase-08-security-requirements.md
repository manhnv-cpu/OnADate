# Phase 08 (phụ lục) — Yêu cầu bảo mật: S-01, S-03, C-1, stderr, cờ spawn

## Context Links
- Phase chính: `phase-08-export-pipeline-core.md` + `phase-08-segment-export.md` (tách vì giới hạn 15 KB; cùng P08, cùng MR). Q4 (link+unlink): PM ruling C 2026-11-24, `PROJECT_STATUS.md` "Owner decisions (2026-11-24, later)".
- Audit `reports/security-auditor-261114-t014-filters-ssim-m2.md`: S-01, S-03, C-1, câu hỏi 3 (stderr). Owner duyệt 2026-11-14 (`PROJECT_STATUS.md`, "Owner decisions (2026-11-14)"). Audit P01 `reports/security-auditor-261113-p01-trust-boundary.md` (owner duyệt 2026-11-13), re-audit N-01.
- Đã có trong code (đối chiếu 2026-11-24, chi tiết `reports/planner-261124-p08-refresh.md`): tag `# @test-only-begin/end` ở `scripts/ffmpeg/configure-flags.txt:83,90`; `parsePolicy(text).testOnlyFilters`, `TEST_ONLY_BEGIN/END` ở `scripts/ffmpeg/buildconf-rules.mjs:19-20,43`; `isInputIdentity`, `sameFileIdentity` ở `src/main/security/file-identity.ts:23,29`; spawn policy `src/main/ffmpeg/ffmpeg-spawn-policy.ts`; N-01 ở `src/main/dialog/save-target.ts:26-34`.

## Overview
- Priority P0 · Status pending · Effort S (~1 ngày cộng vào P08; bất định: số filter/option thật của graph P08 quyết định độ dài schema).
- Phụ thuộc: T-021 DONE, P04 DONE, T-014 DONE (tag C-1 đã có ⇒ bỏ bước sửa `configure-flags.txt` của bản 2026-11-11).
- Lý do: mọi option của mọi filter đọc được file qua `/opt=<path>` và ffmpeg in nội dung ra stderr (S-01); grant ghi cũ vẫn trỏ được vào file vừa thành input (S-03); filter test-only (`ssim` có `stats_file`) vẫn trong binary phát hành (C-1).

## Key Insights
- Graph KHÔNG ghi ra file: spawn policy từ chối `-/…` và `-filter_complex_script`/`-filter_script` (`ffmpeg-spawn-policy.ts:85-86`, test `tests/unit/main/jobs/ffmpeg-spawn-policy.test.ts:153-160`; `job-runner.ts:151-152` ném khi enqueue). P08 truyền `-filter_complex <chuỗi>`; S-01 kiểm chính chuỗi đó.
- Cờ spawn đã do P04 áp: mọi `-i` có `-protocol_whitelist` ∈ {`file,pipe`, `file`} và `-format_whitelist` ∈ {`mov,mp3,aac,wav`, `image2`, `concat,mov`} (`ffmpeg-spawn-policy.ts:27-31,80-96`); `-v error -progress pipe:1 -nostats` thêm ở `run-process.ts:45`. P08 chỉ dựng input qua `buildInputArgs(path, whitelist)`; không tự viết cờ.
- `writeFileAtomic` nhận nội dung trong bộ nhớ (`src/main/project/atomic-write.ts:50,65`) ⇒ không dùng cho file video nhiều GB. Giữ đúng cơ chế owner duyệt (link(2) không thay thế đích rồi unlink, `atomic-write.ts:70,77`) nhưng áp lên `.part` có sẵn: `link(part, output)` rồi `unlink(part)`.
- `finalizeSuccess` bắt mọi lỗi của `onSuccess` thành `INTERNAL`/`DISK_FULL` (`src/main/jobs/job-finalize.ts:20-23`) ⇒ cần đường cho lỗi có kiểu, nếu không renderer không thấy `EXPORT_OUTPUT_EXISTS` `is-input`.
- `assertTypedFilterGraph` (`src/main/ffmpeg/typed-filter-graph.ts:13`) chỉ nhận chuỗi `,` không nhãn, không biểu thức; graph export có nhãn `[..]`, `;` và biểu thức hằng ⇒ cần validator riêng ở `src/shared` (compiler là shared). Gộp hai validator: hoãn (Next Steps).

## Requirements
- S-01 (graph): MỌI `filterGraph` mà `compileExport` sinh ra (audio pass + từng đoạn; mux không có graph) đi qua `validateFilterScript` trước khi trả `ExportPlan`; sai ⇒ `VALIDATION_ERROR`, không spawn.
  - Tên filter ∈ khoá `FILTER_OPTION_SCHEMA`; các khoá này ⊆ (dòng `--enable-filter=` của `configure-flags.txt` − `testOnlyFilters`).
  - Option luôn `tên=giá trị` (không positional); tên ∈ map của filter đó VÀ khớp `^[a-z][a-z0-9_]*$` (chặn `/s=<file>`).
  - Giá trị: `'number'` khớp `^-?\d+(\.\d+)?$`; `'size'` khớp `^\d+x\d+$`; hoặc enum literal cố định trong schema (gồm biểu thức hằng compiler tự sinh: `pad` `x=(ow-iw)/2`, `setpts` `expr=PTS-STARTPTS`). Không nội suy chuỗi vào enum.
  - Nhãn link khớp `^\[([0-9]+:[va]|[a-z0-9_]+)\]$`.
- C-1: không graph app nào dùng `ssim`, `aevalsrc`, `sine`, `testsrc2`, `pan` (tập đọc từ `parsePolicy(...).testOnlyFilters`, không chép thành hằng thứ hai). `settb` ngoài khối (P12 có thể dùng).
- S-03: `export:start` tính `dev:ino` của đích (nếu đã tồn tại) và của mọi input của job; trùng ⇒ `EXPORT_OUTPUT_EXISTS` + `details.reason = 'is-input'`, không spawn. Kiểm lại ngay trước khi đưa `.part` vào đích; trùng ⇒ cùng lỗi, xoá `.part`, đích giữ nguyên.
  - Dùng `isInputIdentity(output, inputs)` (T-021). `inputs` = `inputs[].path` của mọi pass (`audio`, `segments[]`, `mux`: media, PNG, danh sách concat, `audio.m4a`) + `extraFiles[].path`, KHÔNG lấy từ grant đích danh (re-audit T-021, R-01).
  - Thêm so `realpathSync.native(output)` với `realpathSync.native` của mỗi input; trùng ⇒ `is-input`. `dev:ino` vẫn là khoá chính (bắt hard link); realpath bù cho ổ mạng tự sinh inode theo tên (R-02). Owner duyệt 2026-11-14.
  - Ghi đích: `overwrite=false` ⇒ `link(part, output)` (EEXIST ⇒ `EXPORT_OUTPUT_EXISTS` `reason='exists'`) rồi `unlink(part)`, không có khe kiểm-rồi-ghi. Người dùng đã xác nhận ghi đè ⇒ `rename(part, output)` sau lần kiểm danh tính thứ hai.
  - Lỗi của `finalizeExportOutput` đến renderer đúng mã: `onSuccess` ném `JobResultError(appError)`; `finalizeSuccess` trả nguyên `appError` đó (lỗi khác giữ như cũ).
  - Đã chấp nhận: grant ghi lấy trước khi file thành input vẫn còn (thu hồi làm hỏng Ctrl+S). P08 kiểm lại là chốt chặn; thông báo lỗi gợi ý "xuất sang tên khác".
- Đích: chỉ đường có grant ghi từ `dialog:saveExport` (`resolveAllowed(outputPath, 'write')`; N-01 đã chặn ở hộp thoại). ffmpeg ghi `.part.mp4` với `-n` (không ghi đè `.part` có sẵn).
- Danh sách concat (segment): chỉ dòng `file seg-NNNN.mp4` tương đối do compiler sinh, trong thư mục `mkdtemp` của export; input `-f concat` + whitelist `concat,mov` (`ffmpeg-spawn-policy.ts:30`); KHÔNG bao giờ `-safe 0` (mặc định `safe=1` từ chối đường tuyệt đối/ký tự lạ).
- stderr (S-01 rule 3, Q3): giữ chính sách P04 (`job-errors.ts:36-60`): log exit code + lý do + ≤ 20 dòng đã che; `job:failed.error` chỉ có `code`, `message` cố định, `retryable`, `details.reason`. Export-service không đính stderr vào AppError, toast hay `lastExport`.

## Interfaces
Consumes: `FfmpegFailureReason`, `classifyFfmpegStderr`, `redactFfmpegStderrTail`, `buildInputArgs`, `validateFfmpegArgs` (`ffmpeg-spawn-policy.ts`, P04); `appError`, `JobLogger` (`src/main/jobs/job-errors.ts`); `allowRead`, `allowWrite`, `resolveAllowed`, `isReadInput` (`src/main/security/path-guard.ts:165-173`); `isInputIdentity` (`file-identity.ts:29`); `parsePolicy` (`scripts/ffmpeg/buildconf-rules.mjs:43`, chỉ trong test); `compileExport`, `ExportPlan` (phase chính).
Produces:
```ts
// src/shared/export-compiler/filter-option-schema.ts
FilterOptionKind = 'number' | 'size' | readonly string[]
FILTER_OPTION_SCHEMA: Readonly<Record<string, Readonly<Record<string, FilterOptionKind>>>>
// src/shared/export-compiler/validate-filter-script.ts
validateFilterScript(graph: string): Result<{}>
//   lỗi VALIDATION_ERROR, details.reason: 'filter-not-allowed' | 'option-not-allowed' | 'value-not-allowed' | 'label-not-allowed'
// src/main/jobs/job-errors.ts (thêm)
class JobResultError extends Error { constructor(readonly appError: AppError) }
// src/main/export/export-service.ts
finalizeExportOutput(partPath: string, outputPath: string, inputPaths: string[], overwrite: boolean): Promise<Result<{}>>
```
P10/P11/P12 thêm filter/option vào `FILTER_OPTION_SCHEMA` (chỉ `'number'`, `'size'` hoặc enum) cùng test của phase đó.

## Related Code Files
- Create: `src/shared/export-compiler/{filter-option-schema,validate-filter-script}.ts`, `tests/unit/shared/export-compiler/{validate-filter-script,filter-policy}.test.ts`, `tests/unit/main/jobs/job-finalize-typed-error.test.ts`, `tests/integration/export/output-identity.test.ts`.
- Modify: `src/shared/export-compiler/compile-export.ts` (gọi validator), `src/main/export/export-service.ts` (S-03, stderr), `src/main/jobs/job-errors.ts` (thêm `JobResultError`, sau dòng 30), `src/main/jobs/job-finalize.ts:20-23` (nhánh `instanceof JobResultError`), `tests/e2e/export/export.spec.ts` (thêm 1 test).
- KHÔNG sửa: `scripts/ffmpeg/**` (tag đã có), `ffmpeg-spawn-policy.ts`, `job-runner.ts`.

## Implementation Steps
Lệnh là script trong `package.json`: `test:unit`, `test:integration` (dưới `run-awake.mjs`), `e2e:locked`, `test:scripts`. Test theo AAA.
1. `tests/unit/shared/export-compiler/validate-filter-script.test.ts`:
   - `test_compileExport_option_name_with_slash_prefix_is_rejected` (tên do audit S-01 đặt): `validateFilterScript('[0:v]scale=/w=/etc/passwd[o]')` ⇒ `ok:false`, `option-not-allowed`.
   - `test_validateFilterScript_unknown_option_stats_file_rejected`: `scale=w=1:stats_file=x` ⇒ `option-not-allowed`.
   - `test_validateFilterScript_positional_value_rejected`: `scale=1920:1080` ⇒ `option-not-allowed`.
   - `test_validateFilterScript_string_value_outside_enum_rejected`: `format=pix_fmts=/tmp/x` và `setpts=expr=while(1,1)` ⇒ `value-not-allowed`.
   - `test_validateFilterScript_test_only_filter_ssim_rejected` ⇒ `filter-not-allowed`.
   - `test_validateFilterScript_clip_chain_of_phase_08_accepted`: chuỗi clip ở Key Insights phase chính ⇒ `ok:true`.
   Chạy `npm run test:unit -- tests/unit/shared/export-compiler`. Expected: FAIL (module chưa có).
2. Viết `filter-option-schema.ts` (chỉ filter/option graph P08 dùng) + `validate-filter-script.ts` (tách `;` → `,` → `tên=args` → `:`; tôn trọng `'…'` và `\`). Lệnh bước 1. Expected: PASS.
3. `tests/unit/shared/export-compiler/filter-policy.test.ts` (đọc `scripts/ffmpeg/configure-flags.txt` qua `parsePolicy`, import động file `.mjs`):
   - `test_filterPolicy_test_only_block_equals_ssim_aevalsrc_sine_testsrc2_pan`.
   - `test_filterPolicy_schema_filters_subset_of_enabled_minus_test_only`.
   - `test_compileExport_app_graphs_never_use_test_only_filters` (C-1): biên dịch mọi project mẫu của phase chính bước 3 + 1 project đủ tính năng 60 s (2 track, khoảng trống, audio tắt/bật, ≥ 2 đoạn) ⇒ graph audio và mọi đoạn qua `validateFilterScript`, không chứa tên test-only.
   Lệnh bước 1. Expected: FAIL nếu schema chưa đủ; sửa schema ⇒ PASS. `npm run test:scripts`. Expected: PASS (tag không đổi).
4. Test `test_compileExport_stage_emitting_slash_option_returns_VALIDATION_ERROR` trong `compile-export.test.ts`: `vi.mock` `stages/color-adjust-stage` trả `['hue=/s=/etc/passwd']` ⇒ `VALIDATION_ERROR`, không `ExportPlan`. Expected: FAIL. Nối `validateFilterScript` vào cuối `compileExport`. Expected: PASS.
5. `tests/unit/main/jobs/job-finalize-typed-error.test.ts`: `test_finalizeSuccess_onSuccess_throws_JobResultError_returns_its_AppError` (`EXPORT_OUTPUT_EXISTS` `is-input` đi nguyên vẹn), `test_finalizeSuccess_onSuccess_throws_plain_error_still_INTERNAL` (hồi quy). `npm run test:unit -- tests/unit/main/jobs`. Expected: FAIL (ca 1). Thêm `JobResultError` + nhánh trong `catch`. Expected: PASS, mọi test cũ trong thư mục vẫn PASS.
6. `tests/integration/export/output-identity.test.ts` (thư mục tạm, tự dọn; 2 test đầu không cần FFmpeg):
   - `test_exportStart_output_identical_to_job_input_is_refused` (tên do audit S-03 đặt): `allowWrite(clip)` rồi `allowRead(clip)` ⇒ `export:start` với đích = `clip` ⇒ `EXPORT_OUTPUT_EXISTS` `is-input`; `size`+`mtimeMs` của `clip` không đổi; hook `spawnCount` không tăng.
   - `test_exportStart_output_hardlink_of_input_is_refused`.
   - `test_finalizeExportOutput_target_became_input_alias_refused_part_removed`: tạo `.part`, hard link input tại đích ⇒ `is-input`, input nguyên byte, `.part` đã xoá.
   - `test_finalizeExportOutput_no_overwrite_existing_target_returns_exists_target_unchanged` (`link` EEXIST).
   - `test_finalizeExportOutput_unrelated_target_published`.
   `npm run test:integration -- tests/integration/export/output-identity.test.ts`. Expected: FAIL.
7. `export-service.ts`: kiểm danh tính lúc `export:start` (trước `compileExport` với đích, sau với input mọi pass) và trong `finalizeExportOutput` (gọi từ `onSuccess`, lỗi ⇒ ném `JobResultError`). Lệnh bước 6. Expected: PASS.
8. E2E thêm vào `tests/e2e/export/export.spec.ts`: `test_export_ffmpeg_failure_payload_has_reason_no_stderr_no_paths` — SIGKILL ffmpeg qua hook `jobPids`, bắt payload `job:failed`: khoá `error` ⊆ {`code`,`message`,`retryable`,`details`}, khoá `details` = {`reason`}, JSON không chứa `/Users/`, `/private/`, `/var/`, `ffmpeg version`; log main có đúng 1 bản ghi lỗi job với ≤ 20 dòng stderr. `npm run e2e:locked -- tests/e2e/export`. Expected: PASS (FAIL nghĩa là export-service đính thêm stderr).

## Todo List
- [ ] schema + validator (S-01) · [ ] filter-policy (C-1) · [ ] validator trong `compileExport`
- [ ] `JobResultError` qua `finalizeSuccess` · [ ] danh tính đích lúc start + trước publish (S-03) · [ ] e2e payload lỗi

## Success Criteria
- `npm run test:unit -- tests/unit/shared/export-compiler`, `npm run test:unit -- tests/unit/main/jobs`, `npm run test:integration -- tests/integration/export/output-identity.test.ts`, `npm run e2e:locked -- tests/e2e/export`, `npm run test:scripts` PASS.
- `rg -n '@test-only-(begin|end)' scripts/ffmpeg/configure-flags.txt` in đúng 2 dòng (hồi quy, không sửa).
- `rg -n -- 'filter_complex_script|-/filter' src/main/export src/shared` rỗng.

## Risk Assessment
- Schema quá chặt làm hỏng graph hợp lệ của P10-P12 ⇒ mỗi phase thêm option kèm test; không có kiểu "chuỗi tự do".
- Cú pháp graph có escape (`\:`, `'…'`) ⇒ validator từ chối mọi escape compiler không tự sinh (fail closed).
- `JobResultError` đổi hành vi `finalizeSuccess` cho job khác ⇒ chỉ nhánh `instanceof`; test hồi quy bước 5.
- Hard link/đổi đích giữa lần kiểm cuối và `link`/`rename` còn cửa sổ vài ms (TOCTOU); chấp nhận: cần quyền cùng uid.

## Next Steps
- Gộp `assertTypedFilterGraph` (P04, derived jobs) vào `validateFilterScript` khi P04 được chạm lại: hoãn, không thuộc P08.
