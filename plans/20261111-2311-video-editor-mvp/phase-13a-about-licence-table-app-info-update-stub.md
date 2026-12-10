# Phase 13a — `app:getInfo` thật, dialog About + bảng giấy phép, `update:*` cố định (không mạng)

## Context Links
- Chỉ mục + quyết định D4, D9: `phase-13-packaging-signing-notarize-update.md` · AC-034 (`requirements/ACCEPTANCE_CRITERIA.md:49`), NFR-009 (`requirements/FRD.md:82`)
- Contract v4: `src/shared/ipc-contract.ts:35,69-70`, `docs/API_CONTRACT.md:31,98-99` · mã lỗi `src/shared/ipc-error-codes.ts`
- Mẫu code: service không import Electron + file `*-ipc.ts` chỉ gắn handler (`src/main/subtitle/subtitle-ipc.ts`); gọi ffmpeg qua `runProcess` như `src/main/media/probe.ts:22-26`; dialog portal + Escape như `src/renderer/features/project/NewProjectDialog.tsx:16-23`; test đọc file giấy phép trong repo như `tests/unit/renderer/text/font-registry.test.ts:10`
- Nguồn FFmpeg: `licenses/ffmpeg/SOURCE.md:10-13`, `scripts/ffmpeg/ffmpeg-9.0.2.sha256`

## Overview
- Priority P0 · Status pending · Effort S-M (~1,5 ngày). Phụ thuộc P02, P04 (done).
- Lát dọc trong bản dev: main trả thông tin thật của app + ffmpeg → statusbar có nút "Giới thiệu" mở dialog: phiên bản app, contract, FFmpeg 9.0.2, dòng configure, thư mục giấy phép, thông báo LGPL + URL nguồn + sha256, bảng giấy phép. Hai kênh `update:*` trả kết quả cố định để contract v4 không có kênh "not implemented".

## Requirements
- Functional
  - `app:getInfo` → `{ appVersion, ipcContractVersion: 4, ffmpegVersion: "9.0.2", ffmpegBuildconf, licensesDir }`. `licensesDir` = `<resourcesPath>/licenses` khi `app.isPackaged`, `<appPath>/licenses` khi dev. Mọi lỗi (thiếu binary, exit ≠ 0, timeout, không đọc được dòng version) → `FFMPEG_NOT_FOUND` với `details.reason` (lỗi duy nhất contract cho kênh này, `docs/API_CONTRACT.md:31`). Nguồn: AC-034, D4.
  - `update:check` → `ok({ available: false })`; `update:install` → `fail('UPDATE_NOT_DOWNLOADED')`. Không import `electron-updater`, không gọi mạng. Nguồn: `PROJECT_STATUS.md:145`, AC-042 mới.
  - Bảng giấy phép: FFmpeg (LGPL-2.1-or-later, `licenses/ffmpeg/LGPL-2.1.txt`, URL nguồn), 3 họ font (OFL-1.1, `licenses/fonts/OFL-1.1.txt`), mọi gói trong `dependencies` của `package.json` + `electron` (MIT). Nguồn: `PROJECT_STATUS.md:145` ("About + licence table kept"), NFR-009.
- Non-functional: contract v4 không đổi chữ ký, `IPC_CONTRACT_VERSION` = 4; About là dialog trong cửa sổ chính (không cửa sổ mới, `PROJECT_STATUS.md:79`); chuỗi VI + EN cùng bộ key (OQ-015).

## Interfaces
Consumes (đã có): `resolveFfmpegPaths(c?): Result<FfmpegPaths>` (`src/main/ffmpeg/ffmpeg-paths.ts:32`), `runProcess(o: RunProcessOptions): RunningProcess` + `ProcessOutcome` (`src/main/ffmpeg/run-process.ts:13,44`), `PROBE_TIMEOUT_MS` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:16`), `registerHandler` (`src/main/ipc/ipc-router.ts:17`), `ok`/`fail` (`src/shared/app-error.ts:5,9`), `IPC_CONTRACT_VERSION`, `IpcChannels`, `Result`, `Empty` (`src/shared/ipc-contract.ts`), `api.invoke` (`src/renderer/api.ts`), `useT` (`src/renderer/i18n/i18n`), `Panel` (`src/renderer/app/Panel.tsx`).
Produces:
```ts
// src/main/app/app-info-service.ts  (không import 'electron')
export type AppInfo = IpcChannels['app:getInfo']['res'];
export interface AppInfoDeps { appVersion: string; licensesDir: string; resolvePaths: () => Result<FfmpegPaths>; run: (binPath: string, args: string[]) => Promise<ProcessOutcome> }
export function parseFfmpegVersion(stdout: string): string | null;   // /^ffmpeg version (\S+)/m
export function createAppInfoService(d: AppInfoDeps): { getInfo(): Promise<Result<AppInfo>> };
// src/main/update/update-service.ts
export function checkForUpdate(): Result<{ available: boolean; version?: string }>;
export function installUpdate(): Result<Empty>;
// src/renderer/features/about/about-licences.ts
export interface LicenceRow { name: string; licence: string; file?: string; source?: string }
export const FFMPEG_SOURCE_URL: string;      // 'https://ffmpeg.org/releases/ffmpeg-9.0.2.tar.xz'
export const FFMPEG_SOURCE_SHA256: string;   // giá trị trong scripts/ffmpeg/ffmpeg-9.0.2.sha256
export const LICENCE_ROWS: readonly LicenceRow[];
```

## Related Code Files
- Modify: `src/main/app/app-ipc.ts:1-4` (cả file stub), `src/main/update/update-ipc.ts:1-4` (cả file stub), `src/renderer/features/about/index.tsx:1-6` (cả file stub), `licenses/ffmpeg/SOURCE.md:13` (1 dòng bảng "URL bản sao nguồn").
- Create: `src/main/app/app-info-service.ts`, `src/main/update/update-service.ts`, `src/renderer/features/about/{AboutDialog.tsx,about-licences.ts,about.css,locales/vi.json,locales/en.json}`, `tests/unit/main/app/app-info-service.test.ts`, `tests/unit/main/update/update-service.test.ts`, `tests/integration/app/app-info.test.ts`, `tests/unit/renderer/about/about-licences.test.ts`, `tests/e2e/about/about.spec.ts`.
- Không đụng: `src/shared/**` (contract), `package.json` (13b sở hữu).

## Implementation Steps
1. Test `tests/unit/main/app/app-info-service.test.ts` (fake `resolvePaths`/`run`, không spawn thật):
   - `test_appInfo_parses_ffmpeg_version_9_0_2_and_buildconf`: stdout `ffmpeg version 9.0.2 Copyright…` + `  configuration:\n    --enable-videotoolbox` ⇒ `ffmpegVersion` `9.0.2`, buildconf chứa `--enable-videotoolbox`, `ipcContractVersion` 4, `licensesDir` giữ nguyên.
   - `test_appInfo_runs_only_version_and_buildconf_args`: `run` được gọi đúng 2 lần với `['-version']` và `['-buildconf']`.
   - `test_appInfo_missing_binary_returns_FFMPEG_NOT_FOUND`: `resolvePaths` trả `fail('FFMPEG_NOT_FOUND')` ⇒ trả nguyên lỗi, `run` không được gọi.
   - `test_appInfo_nonzero_exit_returns_FFMPEG_NOT_FOUND_with_reason_exit`: outcome `{ kind: 'exit', code: 1 }` ⇒ `details.reason` `exit`.
   - `test_appInfo_unparsable_version_line_returns_FFMPEG_NOT_FOUND_with_reason_unparsable`.
   `npm run test:unit -- tests/unit/main/app/app-info-service.test.ts`. Expected: FAIL (module chưa có).
2. Test `tests/integration/app/app-info.test.ts`: `test_appInfo_real_vendor_ffmpeg_reports_9_0_2_and_lgpl_buildconf` (service + `runProcess` + `resolveFfmpegPaths` ngữ cảnh dev; buildconf có `--enable-videotoolbox`, không có `--enable-gpl`, `--enable-nonfree`). `npm run test:integration -- tests/integration/app`. Expected: FAIL (module chưa có).
3. Viết `app-info-service.ts`: chạy `-version` rồi `-buildconf`, outcome ≠ `ok` → `FFMPEG_NOT_FOUND` `{ reason: outcome.kind }`. Chạy lại lệnh bước 1 và 2. Expected: PASS.
4. `app-ipc.ts`: `registerHandler('app:getInfo', () => service.getInfo())`, deps = `app.getVersion()`, `licensesDir` theo Requirements, `resolvePaths: () => resolveFfmpegPaths()`, `run = (binPath, args) => runProcess({ bin: 'ffmpeg', binPath, args, timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: 256 * 1024 }).done`. `npm run typecheck`. Expected: exit 0.
5. Test `tests/unit/main/update/update-service.test.ts`: `test_updateService_check_returns_not_available`, `test_updateService_install_returns_UPDATE_NOT_DOWNLOADED`. `npm run test:unit -- tests/unit/main/update`. Expected: FAIL. Viết `update-service.ts`, gắn 2 handler trong `update-ipc.ts`. Expected: PASS. Rồi `rg -n "electron-updater|net\.request|fetch\(" src/main/update` → không in gì (exit 1).
6. Test `tests/unit/renderer/about/about-licences.test.ts`:
   - `test_aboutLicences_rows_cover_ffmpeg_fonts_electron_and_every_runtime_dependency` (đọc `package.json` `dependencies`; 3 họ font có trong `licenses/fonts/SOURCES.md`).
   - `test_aboutLicences_ffmpeg_url_and_sha256_match_SOURCE_md_and_sha_file`.
   - `test_aboutLicences_js_rows_match_node_modules_license_field` (`node_modules/<tên>/package.json` `license` = cột licence).
   `npm run test:unit -- tests/unit/renderer/about`. Expected: FAIL. Viết `about-licences.ts`; sửa `SOURCE.md:13` thành dòng "Bản sao nguồn | Không có: BETO không phát hành (dùng cá nhân, chủ sản phẩm 2026-12-06); nguồn là tarball upstream ở dòng trên, khớp sha256". Expected: PASS.
7. Test `tests/e2e/about/about.spec.ts`: `test_about_dialog_shows_version_ffmpeg_lgpl_source_and_configure_line` (bấm nút trong `section.about`; dialog có `0.1.0`, `9.0.2`, `LGPL-2.1-or-later`, `FFMPEG_SOURCE_URL`, sha256, `--enable-videotoolbox`; không có `--enable-gpl`; số hàng bảng = `LICENCE_ROWS.length`), `test_about_dialog_escape_closes`. `npm run e2e:locked -- tests/e2e/about`. Expected: FAIL (chưa có nút).
8. `index.tsx` = `Panel` + nút mở `AboutDialog`; `AboutDialog.tsx` gọi `api.invoke('app:getInfo', {})` khi mở, lỗi → chuỗi `about.error` kèm `error.code`; URL/đường dẫn hiện dạng text chọn được (không link: `window.open` bị chặn ở `src/main/security/web-contents-hardening.ts:12`). Key VI/EN giống nhau. Chạy lại lệnh bước 7. Expected: PASS.
9. Cổng cuối: `npm run lint && npm run typecheck && npm run test:unit && npm run test:integration -- tests/integration/app && npm run gate:release`. Expected: exit 0 (`gate:release` chạy sau cùng).

## Todo List
- [ ] test + service `app:getInfo` (unit + integration) · [ ] gắn `app-ipc.ts`
- [ ] `update-service` + `update-ipc.ts` · [ ] bảng giấy phép + dòng `SOURCE.md`
- [ ] dialog About + locales + e2e · [ ] lint/typecheck/unit/gate:release

## Success Criteria
- Lệnh bước 3, 5, 6, 8, 9 exit 0; 13 test mới PASS; AC-034 (About) theo bảng ở file chỉ mục.
- `rg -n "update:check|update:install" src/main/update/update-ipc.ts` in 2 dòng; `src/shared/ipc-contract.ts` không đổi.

## Risk Assessment
- `-buildconf` in cả `--prefix=<đường dẫn máy build>` (có tên user) → chấp nhận cho bản cá nhân; không lọc để dòng configure khớp `ffmpeg -buildconf`.
- Test đọc `node_modules/*/package.json` đỏ khi `npm ci` thiếu gói → đúng ý: bảng phải khớp gói thật.
- 13b chuyển `electron` sang `devDependencies` → test bước 6 vẫn xanh vì bảng giữ hàng `electron` riêng, không suy từ `dependencies`.

## Rollback
- Trả 3 file stub về nội dung cũ (`app-ipc.ts`, `update-ipc.ts`, `about/index.tsx`, mỗi file ≤ 6 dòng, nội dung ở `src/` trước phase), xoá file tạo mới, trả dòng `SOURCE.md:13`. Không dữ liệu, không migration; contract không đổi nên renderer cũ/mới đều chạy.
