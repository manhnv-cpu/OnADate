# Phase 13c — (Tuỳ chọn) cert tự ký ghim hash + thử phương án B (hardened runtime)

## Context Links
- Chỉ mục (D2, D6, D9, "Owner duyệt" Q3, Q-A, Q-C): `phase-13-packaging-signing-notarize-update.md` · nền: `phase-13b-adhoc-signed-app-build-verify-install.md`
- Audit `[A8 S-0x]`: `reports/security-auditor-261208-p13-hardened-runtime-off.md` (S-00, S-07, Q-A, Q-C) · finding → bước: `reports/planner-261208-p13b-security-amend.md`
- electron-builder chọn identity theo chuỗi con: `spike/sign/node_modules/app-builder-lib/out/codeSign/macCodeSign.js:229`

## Overview
- Priority P2 · Status pending · Effort S (bước 1 ~1 giờ; bước 2 tối đa 30 phút). Phụ thuộc 13b bước 9 (AC-035 đạt). Hai bước độc lập, đều tuỳ chọn; không AC nào phụ thuộc phase này.
- Bước 1: cert tự ký giữ designated requirement ổn định ⇒ TCC/keychain không hỏi lại sau mỗi build (Q3: chỉ làm khi hộp thoại hỏi quyền gây phiền). Bước 2: thử hardened runtime + đúng 2 entitlement; chỉ chuyển khi app chạy, preview, export được (Q-A).

## Requirements
- Functional: cert chỉ tin cho Code Signing, identity truyền bằng SHA-1, `verify:dist` + install ghim leaf (Q-C, [A8 S-07]); phương án B chỉ `allow-jit` + `disable-library-validation` (Q-A, [A8 S-00]).
- Non-functional: khoá riêng không rời login keychain; B không bao giờ có `allow-dyld-environment-variables`, `get-task-allow`.

## Interfaces
- Consumes (13b): `npm run dist` (đọc `BETO_SIGN_IDENTITY` 40 hex qua `scripts/release/run-electron-builder.mjs`), `npm run verify:dist` (check `[codesign-leaf-pin]`, `[entitlements]` chế độ `runtime`), `scripts/release/install-local-app.mjs` (ghim leaf khi có `BETO_SIGN_IDENTITY`), biến `DEST` (13b bước 9), project `ac042` (13b bước 10).

## Related Code Files
- Create: `scripts/release/self-signed-cert-runbook.md` (bước 1); `build/entitlements.option-b.plist` (bước 2, chỉ giữ nếu chuyển B).
- Modify (chỉ khi bước 2 chuyển B): `electron-builder.yml` key `mac.hardenedRuntime`, `mac.entitlements`, `mac.entitlementsInherit`.

## Implementation Steps
Gốc repo, máy M2 (macOS 15.7.4), sau 13b bước 9.
1. Cert tự ký (Q3/Q-C, [A8 S-07]). Viết `scripts/release/self-signed-cert-runbook.md`: Keychain Access → Certificate Assistant → Create a Certificate, `BETO Local Signing`, Self Signed Root, Code Signing; Trust: chỉ "Code Signing" = Always Trust, mục khác "no value specified"; khoá ở login keychain, cấm `security export`, cấm xuất `.p12`, không lệnh nào in khoá. Ngay sau khi tạo cert, 1 lần duy nhất: `security find-identity -v -p codesigning | rg -F '"BETO Local Signing"'` ⇒ đúng 1 dòng; ghi hash 40 hex vào runbook (mục "Hash đã ghim") và report phase [R-07]. Mọi lần sau: `H=<hash đã ghi trong runbook>`, không lấy lại từ keychain. Expected: `H` đúng 40 hex; 2 dòng cùng tên ⇒ dừng, xoá cert thừa. Hộp thoại keychain cho `/usr/bin/codesign`: "Always Allow" chỉ được chọn vì `verify:dist` + install ghim `H`. `BETO_SIGN_IDENTITY=$H npm run dist && BETO_SIGN_IDENTITY=$H npm run verify:dist -- dist/mac-arm64/BETO.app`. Expected: exit 0, có `[codesign-leaf-pin] exit 0`; `codesign -d -r- dist/mac-arm64/BETO.app` có `certificate leaf = H"`, không `cdhash`. `BETO_SIGN_IDENTITY=$H node scripts/release/install-local-app.mjs dist/mac-arm64/BETO.app "$DEST"`. Expected: `[install-verify] exit 0`. TCC: mở 1 project trong `~/Documents`, cho phép; build + cài lại cùng cert; mở lại từ danh sách gần đây ⇒ không hỏi quyền lần 2.
2. Phương án B (Q-A; tối đa 30 phút; build riêng, không cài). Tạo `build/entitlements.option-b.plist` đúng 2 key = true: `com.apple.security.cs.allow-jit`, `com.apple.security.cs.disable-library-validation`. `npm run gate:release && node scripts/build-tools/with-out-lock.mjs -- npx --no-install electron-builder --mac dir --arm64 --publish never -c.mac.identity=- -c.mac.hardenedRuntime=true -c.mac.entitlements=build/entitlements.option-b.plist -c.mac.entitlementsInherit=build/entitlements.option-b.plist -c.directories.output=dist/option-b`. Expected: `codesign -dvv dist/option-b/mac-arm64/BETO.app` có `runtime` (không có ⇒ dừng B); `npm run verify:dist -- dist/option-b/mac-arm64/BETO.app` exit 0. Thoát bản đã cài, `open dist/option-b/mac-arm64/BETO.app`: log `"packaged":true`; project `ac042` preview chạy (chủ sản phẩm nhìn); export 1 file ngắn, `vendor/ffmpeg/bin/ffprobe -v error -show_streams <file>.mp4` có `codec_type=video`.
3. Quyết định B. Cả 3 đạt trong 30 phút ⇒ sửa `electron-builder.yml`: `hardenedRuntime: true`, `entitlements` + `entitlementsInherit` → `build/entitlements.option-b.plist`; chạy lại 13b bước 6, 7, 9, 11. Expected: như 13b, `[entitlements] exit 0` ở chế độ `runtime`. Một mục trượt hoặc quá giờ ⇒ giữ D2, xoá `build/entitlements.option-b.plist` và `dist/option-b/`. Report phase ghi kết quả + lỗi đầu tiên (`main.log` hoặc Console).

## Todo List
- [ ] (tuỳ chọn) cert tự ký + ghim hash + quan sát TCC · [ ] (tuỳ chọn) thử B ≤ 30 phút · [ ] quyết định B + ghi report

## Success Criteria
- Bước 1 (nếu làm): `[codesign-leaf-pin] exit 0`, `[install-verify] exit 0`, không hỏi TCC lần 2. Bước 2-3 (nếu làm): kết quả đạt/trượt ghi trong report; nếu chuyển B thì 13b bước 7, 9, 11 đạt lại.

## Risk Assessment
- `-c.mac.hardenedRuntime=true`: electron-builder bật hardened runtime với mọi giá trị khác `false` (`MacTargetHelper.js:177`, re-check audit); vẫn kiểm cờ `runtime`, thiếu ⇒ dừng B, giữ D2.
- B mở app có cdhash khác ⇒ keychain "BETO Safe Storage" hỏi lại 1 lần; không đổi dữ liệu userData.
- "Always Allow" + máy có mã độc cùng user ⇒ ký được bản giả bằng cert; giảm: ghim leaf chỉ chặn cert khác, không chặn ký bằng chính cert ⇒ chấp nhận cho máy 1 người (Q-C).

## Security Considerations
- Cert: trust chỉ Code Signing, khoá không export, không in. Identity bằng SHA-1 vì electron-builder chọn theo chuỗi con; hash ghi 1 lần lúc tạo cert, không đọc lại từ keychain mà nó bảo vệ [R-07]. Ghim leaf khiến `codesign --verify` bắt được bản ký bằng cert khác (ad-hoc chỉ bắt hỏng file, [A8 S-08]).
- B: tối đa 2 entitlement; `allow-dyld-environment-variables`, `get-task-allow`, `allow-unsigned-executable-memory` là vi phạm ở `verify:dist`.

## Rollback
- Cert: build lại không đặt `BETO_SIGN_IDENTITY` (ad-hoc) rồi cài; xoá cert trong Keychain Access; `tccutil reset All vn.beto.editor`.
- B đã chuyển: trả `electron-builder.yml` về `hardenedRuntime: false`, `entitlements` + `entitlementsInherit` → `build/entitlements.empty.plist`; xoá `build/entitlements.option-b.plist`; chạy lại 13b bước 6, 7, 9. userData không đổi.
