# Phase 13 — Đóng gói DMG, ký Developer ID, notarize, notice LGPL, auto-update

## Context Links
- FR-031 · NFR-009, NFR-010, NFR-014 · AC-034, AC-035, AC-042 · ADR-002, ADR-006 · OQ-003, OQ-008, OQ-014 · R-002
- `docs/SYSTEM_ARCHITECTURE.md` Deployment view · `docs/TECHNICAL_DESIGN.md` Configuration and secrets · `docs/API_CONTRACT.md` `app:getInfo`, `update:*`
- Báo cáo spike E5 (cách ký trong-ra-ngoài đã chạy) · phase-02 (`vendor/ffmpeg`, checker, `licenses/ffmpeg/SOURCE.md`) · phase-04 (`resolveFfmpegPaths` packaged) · plan.md Q1, Q4, Q5

## Overview
- Priority P0 · Status pending · Effort M (1 dev, ~1,5 tuần). Chạy sau P06 trong cùng tuần 5-6, song song P07, P08.
- Lát dọc: `npm run dist` → `.app` có `Resources/{bin,lib,licenses}` → ký mọi Mach-O lồng + app (hardened runtime) → notarize + staple → DMG + zip → máy sạch mở được; About hiển thị notice LGPL; app kiểm/tải/cài bản mới, từ chối bản ký sai.

## Key Insights
- `electron-updater` trên macOS cần target `zip` (Squirrel.Mac) cạnh `dmg`; Squirrel.Mac kiểm chữ ký bản tải khớp designated requirement của app đang chạy ⇒ đáp ứng "chữ ký sai thì từ chối".
- Không thêm biến môi trường đổi feed trong code phát hành: bản test feed build bằng `-c.publish.url=http://127.0.0.1:8765/`.
- Bundle ID `vn.beto.editor` + tên app `BETO` (đã chốt 2026-11-12, plan.md Q5) khoá đường dẫn Application Support và kênh update — KHÔNG đổi sau phát hành.

## Requirements
- Functional: `app:getInfo` trả `appVersion`, `ipcContractVersion`, `ffmpegVersion`, `ffmpegBuildconf`, `licensesDir`; About hiển thị FFmpeg LGPL 2.1+, link nguồn, dòng configure (AC-034); kiểm update 5 s sau khởi động (chỉ khi `app.isPackaged`), tải nền, cài khi khởi động lại; lỗi chữ ký → `UPDATE_SIGNATURE_INVALID`, không cài (AC-042).
- Non-functional: `codesign --verify --deep --strict` pass, `spctl --assess --type execute` chấp nhận trên macOS 13 arm64 sạch, `ffmpeg`/`ffprobe` + dylib có hardened runtime (AC-035); `minimumSystemVersion: 13.0`, chỉ arm64 (NFR-014).

## Interfaces
Consumes: `resolveFfmpegPaths` (P04); `check-ffmpeg-buildconf.mjs`, `vendor/ffmpeg/{bin,lib,licenses,ffmpeg-configure.txt}`, `licenses/ffmpeg/SOURCE.md` (P02); `registerHandler`, `sendToRenderer`, `IPC_CONTRACT_VERSION`, `log` (P01); script `dist`, `verify:dist` (P01).
Produces:
```ts
// src/main/update/updater.ts
startUpdater(): void          // no-op khi !app.isPackaged
mapUpdaterError(e: Error): AppError   // lỗi chữ ký Squirrel → UPDATE_SIGNATURE_INVALID, mạng → UPDATE_NETWORK_ERROR
// src/main/app/app-info.ts
getAppInfo(): Promise<Result<IpcChannels['app:getInfo']['res']>>
```
Config key bắt buộc (`electron-builder.yml`):
```yaml
mac: { target: [dmg, zip], arch: [arm64], hardenedRuntime: true, minimumSystemVersion: "13.0",
       entitlements: build/entitlements.mac.plist, notarize: true,
       binaries: [Contents/Resources/bin/ffmpeg, Contents/Resources/bin/ffprobe] }
extraResources: [{ from: vendor/ffmpeg/bin, to: bin }, { from: vendor/ffmpeg/lib, to: lib }, { from: licenses, to: licenses },
                 { from: vendor/ffmpeg/ffmpeg-configure.txt, to: licenses/ffmpeg/ffmpeg-configure.txt }]
publish: { provider: generic, url: <FEED_URL theo plan.md Q4> }
```

## Related Code Files
- Modify (stub P01): `src/main/app/app-ipc.ts`, `src/main/update/update-ipc.ts`, `src/renderer/features/about/index.tsx`.
- Create: `electron-builder.yml`, `build/{entitlements.mac.plist,icon.icns}`, `scripts/release/{verify-dist-signing.sh,publish-release.md}`, `.github/workflows/release.yml`, `src/main/app/app-info.ts`, `src/main/update/updater.ts`, `src/renderer/features/about/{AboutDialog.tsx,locales/vi.json,locales/en.json}`, `src/renderer/features/update/{UpdateToast.tsx,locales/vi.json,locales/en.json}`, `tests/unit/main/{app-info,updater}.test.ts`, `tests/e2e/about/about.spec.ts`, `tests/release/{update-feed-server.mjs,update-flow-runbook.md,clean-machine-checklist.md}`.

## Implementation Steps
Lệnh là script npm do P01 định nghĩa. Ký/notarize cần chứng chỉ trong keychain + biến `APPLE_API_KEY`, `APPLE_API_KEY_ID`, `APPLE_API_ISSUER` (không commit).
1. Test `tests/unit/main/app-info.test.ts`: `test_appInfo_parses_ffmpeg_version_9_0_2_and_buildconf`, `test_appInfo_missing_binary_returns_FFMPEG_NOT_FOUND`. Chạy `npm run test:unit -- tests/unit/main/app-info.test.ts`. Expected: FAIL. Viết `app-info.ts` + nối `app-ipc.ts`. Expected: PASS.
2. Test `updater.test.ts`: `test_mapUpdaterError_squirrel_code_signature_message_returns_UPDATE_SIGNATURE_INVALID`, `test_mapUpdaterError_enotfound_returns_UPDATE_NETWORK_ERROR`, `test_startUpdater_not_packaged_is_noop`. FAIL → viết `updater.ts` + `update-ipc.ts` (`update:check`, `update:install` → `quitAndInstall`; event `update:available`, `update:downloaded`) → PASS.
3. About + toast update. E2E `tests/e2e/about/about.spec.ts`: `test_about_shows_lgpl_notice_source_link_and_configure_line` (AC-034 phần About; configure line khớp `vendor/ffmpeg/ffmpeg-configure.txt`). Chạy `npm run test:e2e -- tests/e2e/about`. Expected: FAIL trước, PASS sau.
4. `electron-builder.yml` (khoá ở mục Interfaces), entitlements tối thiểu (`com.apple.security.cs.allow-jit`). Chạy `npm run dist`. Expected: `dist/*.dmg`, `dist/*.zip`, `latest-mac.yml`; ghi kích thước DMG (OQ-014).
5. `scripts/release/verify-dist-signing.sh BETO.app`: `codesign --verify --deep --strict --verbose=2`; với từng file trong `Contents/Resources/{bin,lib}`: `codesign -dv` có `flags=0x10000(runtime)`; `spctl --assess --type execute -vv`; `xcrun stapler validate <dmg>`; `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs <app>/Contents/Resources/bin/ffmpeg` và `node scripts/ffmpeg/check-macho-bundle.mjs <app>/Contents/Resources` (S-07, chạy với `env -u DYLD_LIBRARY_PATH -u DYLD_FALLBACK_LIBRARY_PATH -u DYLD_INSERT_LIBRARIES`; mỗi check in `[<tên>] exit <n>`, check nào ≠ 0 ⇒ script exit ≠ 0); có `Contents/Resources/licenses/ffmpeg/{LGPL-2.1.txt,ffmpeg-configure.txt}`. Chạy `npm run verify:dist -- dist/mac-arm64/BETO.app`. Expected: exit 0 (AC-034 bundle, AC-035 phần máy build). Kiểm S-07: `mv vendor/ffmpeg vendor/ffmpeg.off && npm run verify:dist -- dist/mac-arm64/BETO.app; mv vendor/ffmpeg.off vendor/ffmpeg` ⇒ vẫn exit 0 và in `[check-ffmpeg-buildconf] exit 0`, `[check-macho-bundle] exit 0` (chứng minh check đọc binary trong bundle, không đọc `vendor/`).
6. `tests/release/clean-machine-checklist.md`: cài DMG trên macOS 13 arm64 sạch (VM hoặc máy mượn), mở app không cảnh báo, chạy lại `spctl`/`codesign` (AC-035). Người phát hành chạy, ghi kết quả vào `testing/TEST_REPORT.md`.
7. `tests/release/update-feed-server.mjs` + `update-flow-runbook.md` (AC-042, chạy trên máy M1): build v0.1.0 và v0.1.1 với `-c.publish.url=http://127.0.0.1:8765/`; phục vụ v0.1.1 → mở v0.1.0 → thấy "Có bản mới" → tải xong → khởi động lại = 0.1.1. Lần 2: ký lại zip v0.1.1 bằng chữ ký ad-hoc (`codesign --force --deep -s -`), cập nhật `sha512` trong `latest-mac.yml` → app báo `UPDATE_SIGNATURE_INVALID`, vẫn 0.1.0.
8. `.github/workflows/release.yml`: chỉ `workflow_dispatch`, environment `release` có reviewer (CLAUDE.md §7), runner macOS arm64; secrets: chứng chỉ p12 base64 + mật khẩu, API key notarize; bước: build FFmpeg (cache) → checker → `npm run dist` → `npm run verify:dist` → upload artifact. Upload lên feed là bước tay trong `scripts/release/publish-release.md` (kèm tarball nguồn FFmpeg + configure line cùng host, NFR-009).

## Todo List
- [ ] app-info · [ ] updater + IPC · [ ] About + toast + e2e AC-034 · [ ] electron-builder + dist
- [ ] verify-dist-signing · [ ] checklist máy sạch AC-035 · [ ] runbook update AC-042 · [ ] release workflow + publish runbook

## Success Criteria
- `npm run test:unit -- tests/unit/main/app-info.test.ts tests/unit/main/updater.test.ts`, `npm run test:e2e -- tests/e2e/about`, `npm run verify:dist -- <app>` PASS.
- Checklist máy sạch (AC-035) và runbook update (AC-042) có kết quả PASS ghi trong `testing/TEST_REPORT.md`.

## Risk Assessment
- Notarize từ chối vì dylib lồng chưa ký runtime → liệt kê dylib trong `mac.binaries` hoặc ký trước bằng `codesign --options runtime` trong `afterPack`; kết quả spike E5 là chuẩn.
- Thiếu tài khoản Apple (plan.md Q1) → bước 4-8 BLOCKED; vẫn làm được bước 1-3.
- Đổi bundle ID sau phát hành → mất dữ liệu + gãy update (plan.md Q5).

## Security Considerations
- Chứng chỉ, API key notarize chỉ trong keychain máy ký hoặc secrets của environment `release`; không in ra log. Feed chỉ HTTPS (trừ feed test localhost). Release cần người duyệt.
- Bổ sung (audit `reports/security-auditor-261113-p01-trust-boundary.md`, owner duyệt 2026-11-13):
  - Electron fuses: `RunAsNode=false`, `EnableNodeOptionsEnvironmentVariable=false`, `EnableNodeCliInspectArguments=false`, `EnableEmbeddedAsarIntegrityValidation=true` + `OnlyLoadAppFromAsar=true` (asar bật), `GrantFileProtocolExtraPrivileges=false`, `EnableCookieEncryption=true`; `verify:dist` assert fuses.
  - Hardened runtime chỉ entitlement `allow-jit`; KHÔNG `allow-dyld-environment-variables`, KHÔNG `disable-library-validation`. ffmpeg/ffprobe + dylib ký cùng Team ID (layout `@rpath` đã đúng từ P02, không cần `install_name_tool`). Chạy lại gate giấy phép P02 trên bundle; `minos` của ffmpeg phải là 13.0.
  - Giữ `check:test-hooks` trong `dist`. Ghim GitHub Actions theo SHA.
  - Renderer phục vụ qua `app://beto` từ trong `app.asar` chưa được kiểm (code review P01 Re-review 2): e2e trên `.app` đã đóng gói phải assert `location.origin === 'app://beto'` và `fetch('app://beto/index.html')` trả 200.
- Bổ sung (audit `reports/security-auditor-261114-t014-filters-ssim-m2.md`, owner duyệt 2026-11-14):
  - S-07: gate T-014 hiện chỉ chạy trên `vendor/ffmpeg` (`ffmpeg:check-license`, CI `ffmpeg-build.yml`), còn `ffmpeg -filters` liệt kê filter của `libavfilter.dylib` nạp qua `@rpath` ⇒ dylib sai chép vào `Resources/lib` lọt qua. `verify:dist` (`scripts/release/verify-dist-signing.sh`, bước 5) PHẢI chạy `check-ffmpeg-buildconf.mjs <app>/Contents/Resources/bin/ffmpeg` VÀ `check-macho-bundle.mjs <app>/Contents/Resources` trên app ĐÃ đóng gói, `DYLD_*` đã unset; bất kỳ check ≠ 0 ⇒ `verify:dist` ≠ 0 và workflow release dừng trước upload artifact. Kiểm: lệnh `mv vendor/ffmpeg …` ở bước 5.

## Conflict Prevention
- Song song P07/P08: chỉ ghi file gốc đóng gói, `build/**`, `scripts/release/**`, `release.yml`, `src/main/{app,update}/**`, `features/{about,update}/**`, test release/about. Không sửa `package.json` (script đã có từ P01).

## Rollback
- Bản lỗi đã lên feed: trỏ `latest-mac.yml` về bản trước (`scripts/release/publish-release.md` mục Rollback). Người đã cập nhật giữ bản mới (updater không hạ cấp) ⇒ phát hành bản vá số cao hơn. Dữ liệu người dùng (project, autosave) không đổi giữa bản vì schemaVersion vẫn 1.
