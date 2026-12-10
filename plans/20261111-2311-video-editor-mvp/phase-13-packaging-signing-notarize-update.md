# Phase 13 — Đóng gói dùng cá nhân: `.app` ký ad-hoc, About + bảng giấy phép (chỉ mục)

> Tên file giữ từ bản cũ để link không gãy. Từ 2026-12-06 phase này **không** có DMG phát hành, notarize, Developer ID hay auto-update (`PROJECT_STATUS.md:145`, mục "Personal use (owner 2026-12-06)").

## Context Links
- FR-031 · NFR-009, NFR-010, NFR-013, NFR-014 · AC-034, AC-035, AC-042 (+ AC-038 chạy ở P14) · ADR-002, ADR-006 (cần thay, xem report) · OQ-003, OQ-008, OQ-014
- Quyết định chủ sản phẩm: `PROJECT_STATUS.md:145` (dùng cá nhân, ký ad-hoc, tuỳ chọn cert tự ký, không notarize, không feed update, giữ About + bảng giấy phép, bundle ID `vn.beto.editor`)
- Bằng chứng + câu hỏi: `reports/planner-261207-p13-personal-use-refresh.md` · spike E5: `reports/fullstack-developer-261113-spike-wave3-e3-e5.md`, `spike/sign/electron-builder.yml`
- Nghĩa vụ LGPL: `licenses/ffmpeg/SOURCE.md` · cổng P02: `scripts/ffmpeg/{check-ffmpeg-buildconf,check-macho-bundle}.mjs`

## Overview
- Priority P0 · Status done 2026-12-09 (13a, 13b done; 13c tuỳ chọn chưa làm) · Effort tổng M (~4 ngày, 1 dev). Phụ thuộc P02, P04 (done). Chạy song song 11b/12b được: không chung file (xem 13b "Conflict Prevention").
- Phần việc nằm ở 3 file con; file này không chứa bước.

| Phase | Nội dung | AC | Phụ thuộc | Effort |
|---|---|---|---|---|
| [13a](phase-13a-about-licence-table-app-info-update-stub.md) | `app:getInfo` thật → dialog About (phiên bản, FFmpeg, dòng configure, bảng giấy phép) → `update:*` trả giá trị cố định, không mạng | AC-034 (About) | P02, P04 | S-M (~1,5 ngày) |
| [13b](phase-13b-adhoc-signed-app-build-verify-install.md) | `electron-builder` → `.app` ký ad-hoc, entitlements rỗng + fuses → `verify:dist` → script cài/rollback (kiểm chữ ký, staging) → smoke + luồng cập nhật = build lại | AC-034 (bundle), AC-035, AC-042 | 13a | M (~2 ngày; bất định: TCC/keychain khi ký lại, chép symlink dylib, App Management) |
| [13c](phase-13c-optional-self-signed-cert-and-hardened-runtime-trial.md) | (tuỳ chọn) cert tự ký ghim hash SHA-1 + thử phương án B (hardened runtime, 2 entitlement, ≤ 30 phút) | — (không AC) | 13b bước 9 | S |

## Key Insights (đọc code 2026-12-07)
- `electron-builder` **chưa có** trong `package.json`; script `dist`/`verify:dist` (`package.json:34-35`) gọi công cụ và file chưa tồn tại. `electron` nằm ở `dependencies` (`package.json:40`): electron-builder 26.18.0 từ chối build (`spike/sign/node_modules/app-builder-lib/out/util/packageMetadata.js:114-121`).
- electron-builder 26.18.0 (bản spike E5 đã chạy với Electron 45.3.0) nhận `identity: "-"` = ký ad-hoc và cảnh báo ad-hoc + `hardenedRuntime` cần `disable-library-validation` (`app-builder-lib/out/mac/MacTargetHelper.js:37-43`). Cert tự ký đi đường "non-Apple certificate" (`codeSign/macCodeSign.js:236-252`). Key `electronFuses` có sẵn (`configuration.d.ts:260,507-545`).
- Stub chờ P13: `src/main/app/app-ipc.ts`, `src/main/update/update-ipc.ts` (kênh chưa đăng ký trả INTERNAL), `src/renderer/features/about/index.tsx` (Panel rỗng ở statusbar, `src/renderer/app/AppShell.tsx:25`).
- Contract v4 đủ dùng, không đổi: `app:getInfo` (`src/shared/ipc-contract.ts:35`, lỗi duy nhất `FFMPEG_NOT_FOUND` theo `docs/API_CONTRACT.md:31`), `update:check/install` + event (`ipc-contract.ts:69-70,78-79`).
- Bản đóng gói tìm ffmpeg ở `<resourcesPath>/bin` (`src/main/ffmpeg/ffmpeg-paths.ts:27`), mọi spawn qua `runProcess` (`src/main/ffmpeg/run-process.ts:44`). Main bundle `require("ajv/dist/2020.js")`, `require("ajv-formats")` (`out/main/index.js:26-27`) ⇒ asar phải chứa `node_modules` production.
- Bản đóng gói chỉ nạp `app://beto` (`src/main/window/renderer-url.ts:4`, `create-main-window.ts:48`), file đọc từ `__dirname/../renderer` (`app-protocol.ts:14`) tức trong `app.asar`. About là dialog trong cửa sổ chính, không mở cửa sổ mới (`PROJECT_STATUS.md:79`).

## Quyết định (planner chốt; cái cần chủ sản phẩm duyệt có câu hỏi trong report)
- **D1 thêm devDependency `electron-builder` 26.18.0 (ghim chính xác) + chuyển `electron` 45.3.0 sang `devDependencies`.** Phương án khác: script tự chép `Electron.app` (0 dep) nhưng mất asar, asar integrity và fuses, tự viết ký trong-ra-ngoài. Khuyến nghị D1 (cùng công cụ D1 cũ của plan.md, đã chạy ở spike). **Chủ sản phẩm duyệt (Q1).**
- **D2 `hardenedRuntime: false`** cho cả ad-hoc lẫn cert tự ký: cả hai không có Team ID nên library validation của hardened runtime chặn nạp `Electron Framework`/dylib ffmpeg; cách duy nhất giữ hardened runtime là entitlement `disable-library-validation` (audit 2026-11-13 cấm khi còn giả định Team ID; audit 2026-12-08 cho thử lại = phương án B, 13c bước 2-3). Đánh đổi: biến `DYLD_*` và gắn debugger có hiệu lực với tiến trình BETO (S-00 Low, chấp nhận). **Chủ sản phẩm + security-auditor duyệt (Q2, Q-A).**
- **D3 target `dir`** (chỉ `dist/mac-arm64/BETO.app`), không DMG/zip; cài bằng script: kiểm `codesign --verify --deep --strict` + quarantine, `ditto` vào staging rồi đổi tên thành `/Applications/BETO.app` (bị từ chối ⇒ `~/Applications/BETO.app`, Q-B), bản cũ chuyển (không chép) sang `dist/app-backup/` (= rollback; S-03, S-04, S-08).
- **D4 `update:check` → `{ available: false }`, `update:install` → `UPDATE_NOT_DOWNLOADED`**, không `electron-updater`, `publish: null` (không sinh `app-update.yml`). Contract v4, `IPC_CONTRACT_VERSION` giữ 4.
- **D5 "Cập nhật" = build lại + cài đè** (AC-042 viết lại). Dữ liệu ở `~/Library/Application Support/BETO` (tên từ `productName`, `src/main/paths/app-paths.ts:12-14`) không bị chạm.
- **D6 identity chọn bằng biến môi trường** `BETO_SIGN_IDENTITY` = SHA-1 40 hex của cert (trống = ad-hoc `-`; không dùng tên vì electron-builder chọn identity theo chuỗi con, `codeSign/macCodeSign.js:229`), số phiên bản thử bằng `BETO_BUILD_VERSION` (→ `-c.extraMetadata.version`); cả hai kiểm định dạng trong `scripts/release/run-electron-builder.mjs` rồi truyền bằng argv, không qua shell (S-06, S-07). Không sửa `package.json` để thử.
- **D7 fuses đọc bằng parser riêng** trong `verify-dist.mjs`: sentinel đúng 1 lần, đọc byte độ dài (Electron 45.3.0 = 9, yêu cầu ≥ 8), đọc vị trí 0-7 theo chỉ số; không import gói bắc cầu `@electron/fuses` (S-05).
- **D8 macOS 13 chỉ kiểm tĩnh** (`LSMinimumSystemVersion` 13.0 + `minos` 13.0 của ffmpeg/dylib); bỏ máy macOS 13 sạch vì chỉ có máy chủ sản phẩm (macOS 15.7.4). **Chủ sản phẩm xác nhận (Q4).**
- **D9 bỏ** `.github/workflows/release.yml`, `tests/release/**`, icon riêng. **Entitlements tường minh:** `mac.entitlements` + `mac.entitlementsInherit` trỏ `build/entitlements.empty.plist` (`<dict/>` rỗng; thay `build/entitlements.mac.plist` cũ). Thiếu 2 key này electron-builder ký app và mọi Mach-O lồng bằng template có `allow-jit`, `allow-unsigned-executable-memory`, `disable-library-validation` (`mac/MacTargetHelper.js:146-171`, S-01 High). `verify:dist` check `entitlements`: 0 key ở mọi Mach-O khi không hardened runtime; chỉ `allow-jit` + `disable-library-validation` khi có (phương án B ở 13c, `build/entitlements.option-b.plist`). CI `ci-verify.yml` không đổi (job `scripts` tự chạy test mới).

## Success Criteria (AC → bước → lệnh → ngưỡng)
| AC | Bước | Lệnh | Ngưỡng PASS |
|---|---|---|---|
| AC-034 (About) | 13a/6-8 | `npm run test:unit -- tests/unit/renderer/about` · `npm run e2e:locked -- tests/e2e/about` | About hiện `FFmpeg 9.0.2`, `LGPL-2.1-or-later`, URL nguồn + sha256 khớp `licenses/ffmpeg/SOURCE.md`, dòng configure có `--enable-videotoolbox`, không có `--enable-gpl`/`--enable-nonfree` |
| AC-034 (bundle) | 13b/7 | `npm run verify:dist -- dist/mac-arm64/BETO.app` | `[check-ffmpeg-buildconf] exit 0`, `[check-macho-bundle] exit 0`, `[licence-files] exit 0` |
| AC-035 | 13b/7, 13b/9 | `npm run verify:dist -- dist/mac-arm64/BETO.app` rồi `npm run verify:dist -- "$DEST"` (`/Applications/BETO.app`, bị từ chối ⇒ `~/Applications/BETO.app`, Q-B); `open "$DEST"` | exit 0 cả hai (gồm `[entitlements] exit 0`); không hộp thoại Gatekeeper; `main.log` có `BETO starting {"version":"0.1.0","packaged":true}`, 0 dòng `renderer failed to load` |
| AC-042 | 13a/5, 13b/10 | `npm run test:unit -- tests/unit/main/update` · `BETO_BUILD_VERSION=0.1.1 npm run dist` + `node scripts/release/install-local-app.mjs dist/mac-arm64/BETO.app` | About = 0.1.1, project `ac042` còn trong danh sách gần đây và mở được; `dist/app-backup/BETO-0.1.0.app` tồn tại; cài lại bản backup ⇒ About = 0.1.0, project mở được; `update:check` = `{available:false}` |

## Risk Assessment (chi tiết ở từng file con)
- Gatekeeper chặn app ad-hoc **khi có** `com.apple.quarantine` (tải về, AirDrop) → chỉ cài từ `dist/` cục bộ; `verify:dist` fail nếu bundle có xattr này.
- Ký lại ad-hoc đổi `cdhash` ⇒ quyền TCC (Desktop/Documents/Downloads, ổ ngoài) và mục keychain "BETO Safe Storage" hỏi lại sau mỗi lần build → cert tự ký (13c bước 1) giữ designated requirement ổn định.

## Owner duyệt (2026-12-08)
- Q1 duyệt D1: `electron-builder` 26.18.0 ghim chính xác + `electron` sang devDependencies, chỉ đổi `package.json` ở bước 1 của 13b.
- Q2 duyệt D2 (`hardenedRuntime: false`) có điều kiện: security-auditor duyệt plan 13b trước khi bắt đầu 13b; kết quả báo chủ sản phẩm trước khi build app.
- Q3 bắt đầu ad-hoc; cert tự ký (13c bước 1) chỉ làm khi hộp thoại hỏi quyền gây phiền.
- Q4 duyệt D8: macOS 13 chỉ kiểm tĩnh.
- Điều kiện bảo mật (2026-12-08, `reports/security-auditor-261208-p13-hardened-runtime-off.md`): Q-A giữ D2, thử phương án B sau AC-035 (≤ 30 phút, bản sao); Q-B thử `/Applications` trước, lùi về `~/Applications`, không để quyền App Management; Q-C "Always Allow" chỉ khi `verify:dist` ghim hash cert. 13b bắt đầu sau khi security-auditor xác nhận lại 0 Critical/High.
- Plan 13b đã sửa theo S-01..S-08 + Q-A/Q-B/Q-C (2026-12-08): bảng finding → bước → lệnh ở `reports/planner-261208-p13b-security-amend.md`; S-02 thành P14 bước 8; bước tuỳ chọn (cert, phương án B) tách sang 13c.
