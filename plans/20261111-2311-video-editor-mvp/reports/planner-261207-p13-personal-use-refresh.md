# Planner T-066 — Refresh P13 cho dùng cá nhân (2026-12-07)

Nguồn quyết định: `PROJECT_STATUS.md:145` ("Personal use (owner 2026-12-06)"). Không sửa `src/`, `tests/`, `requirements/`, `docs/`. Không chạy Electron, không git.

## File đã ghi
- `phase-13-packaging-signing-notarize-update.md` → viết lại thành **chỉ mục** (giữ tên file để link không gãy; 49 dòng, 8,0 KB): Key Insights từ code, quyết định D1-D9, bảng AC → bước → lệnh → ngưỡng.
- Mới `phase-13a-about-licence-table-app-info-update-stub.md` (80 dòng, 10,5 KB): `app:getInfo` thật, dialog About + bảng giấy phép, `update:*` cố định.
- Mới `phase-13b-adhoc-signed-app-build-verify-install.md` (106 dòng, 15,2 KB < 15 360 B): electron-builder, ký ad-hoc/tự ký, fuses, `verify:dist`, script cài/rollback, smoke, luồng cập nhật.
- `plan.md` (79 dòng): hàng 13 (owns, deps 13a → 13b, rollback, status `pending (plan refreshed 2026-12-07, chờ owner duyệt)`), dòng phụ thuộc, AC-034, AC-035/AC-042, AC-038, D1 (bỏ `electron-updater`), dòng "Chốt" Q1/Q4 (viết lại thành lịch sử), mục Hoãn.
- `phase-14-i18n-ux-polish-usability-perf.md`: chỉ sửa chữ AC-038 (dòng 10, 14, 31, 39, bỏ rủi ro tuyển 5 người, câu bảo mật usability) để khỏi mâu thuẫn bảng AC của `plan.md`. Ngoài phạm vi brief gốc — báo để chủ sản phẩm biết.

## Bằng chứng code chính (đọc 2026-12-07)
- `electron-builder` không có trong `package.json`; `dist`/`verify:dist` (`package.json:34-35`) trỏ tới công cụ/file chưa có. `electron` ở `dependencies` (`package.json:40`) ⇒ electron-builder từ chối (`spike/sign/node_modules/app-builder-lib/out/util/packageMetadata.js:114-121`).
- electron-builder 26.18.0: `identity: "-"` = ad-hoc, kèm cảnh báo ad-hoc + hardened runtime cần `disable-library-validation` (`app-builder-lib/out/mac/MacTargetHelper.js:37-43`); cert tự ký qua nhánh non-Apple (`codeSign/macCodeSign.js:236-252`); `electronFuses` (`configuration.d.ts:260,507-545`).
- Stub P13: `src/main/app/app-ipc.ts`, `src/main/update/update-ipc.ts`, `src/renderer/features/about/index.tsx`. Contract v4 đủ, không đổi (`src/shared/ipc-contract.ts:35,69-70`; lỗi `app:getInfo` chỉ `FFMPEG_NOT_FOUND`, `docs/API_CONTRACT.md:31`).
- Main bundle `require` `ajv`, `ajv-formats` (`out/main/index.js:26-27`) ⇒ asar cần `node_modules` production.
- Tổng: P13 cũ có `tests/release/**`, `release.yml`, `build/entitlements`, UpdateToast — đều bỏ.

## AC viết lại (văn bản đề xuất cho `requirements/ACCEPTANCE_CRITERIA.md`, docs-manager ghi)
- **AC-035** | US-025 / NFR-010, NFR-014 | Bản build cục bộ `dist/mac-arm64/BETO.app` và bản đã cài `/Applications/BETO.app` trên máy chuẩn M2 (macOS 15.7.4) | Chạy `npm run verify:dist -- <app>`; mở app bằng `open` | Exit 0: `codesign --verify --deep --strict` pass, Identifier `vn.beto.editor`, chữ ký ad-hoc (hoặc Authority = cert tự ký đã chọn), mọi Mach-O trong `Resources/{bin,lib}` verify pass, không file nào có `com.apple.quarantine`, `LSMinimumSystemVersion` 13.0 + `minos` 13.0, fuses đúng audit, không có `app-update.yml`; app mở không bị Gatekeeper chặn, `main.log` có `"packaged":true`.
- **AC-042** | US-025 / FR-031 | BETO 0.1.0 đã cài, có 1 project đã lưu | Build 0.1.1 (`BETO_BUILD_VERSION=0.1.1 npm run dist`), cài bằng `install-local-app.mjs` | About = 0.1.1; project còn trong danh sách gần đây và mở được; `settings.json` không đổi; bản 0.1.0 ở `dist/app-backup/`; cài lại bản đó chạy được (rollback); `update:check` trả `{available:false}`, không gọi mạng.
- **AC-038** | US-023 / NFR-013 | Chủ sản phẩm, bản đã cài | Tự bấm giờ "bài dựng chuẩn" từ mở app tới file MP4 | ≤ 10 phút, MP4 có stream video.

## Việc cho docs-manager (sau khi chủ sản phẩm duyệt; planner không sửa)
- `requirements/ACCEPTANCE_CRITERIA.md:50,53,57` thay AC-035, AC-038, AC-042 bằng văn bản trên.
- `requirements/FRD.md:69` FR-031 → "Cập nhật = build lại + cài đè, có bản backup" (giữ Should); `:83` NFR-010 → ký ad-hoc/tự ký, không notarize, không hardened runtime (theo Q2); `:86` NFR-013 → chủ sản phẩm ≤ 10 phút; `:87` NFR-014 ghi "kiểm tĩnh minos 13.0".
- `requirements/USER_STORIES.md:36` US-025 (bỏ "từ DMG", "tự động"); `requirements/BRD.md:80-81` (Bộ cài, Usability).
- `requirements/OPEN_QUESTIONS.md:14,19,25`: OQ-003 → không áp dụng (không notarize); OQ-008 → đóng: không auto-update; OQ-014 → đo ở 13b bước 6.
- `docs/ARCHITECTURE_DECISIONS.md:5,106-112` ADR-006 → Superseded bởi ADR-007 mới "Phân phối cá nhân: `.app` ký ad-hoc/tự ký, không notarize, không auto-update" (soạn bằng skill `architecture-decision-records`, chủ sản phẩm duyệt).
- `docs/SYSTEM_ARCHITECTURE.md:13,24-26,49,56,67,74-80,95` (bỏ feed/notary/Updater; đóng gói `dir` + fuses); `docs/TECHNICAL_DESIGN.md:24` (`main/updater` → `main/update` trả cố định), `:183` (không secret ký), `:192-193`.
- `docs/API_CONTRACT.md` thêm ghi chú hành vi (không đổi chữ ký, contract vẫn 4): `update:check` luôn `{available:false}`, `update:install` luôn `UPDATE_NOT_DOWNLOADED`, 2 event `update:*` không bao giờ phát.
- `PROJECT_STATUS.md` T-036: phần `dist` được 13b làm (`dist` tự giữ khoá `out/`); còn `golden:locked`.
- Tuỳ chọn: đổi tên `phase-13-packaging-signing-notarize-update.md` khi refresh plan lần sau (tên còn chữ notarize/update; đã ghi chú ở dòng 3 file).

## Rủi ro chính
- Hardened runtime tắt (D2) ⇒ `DYLD_INSERT_LIBRARIES` vào được BETO; fuses vẫn chặn `RunAsNode`/`NODE_OPTIONS`/`--inspect`.
- Ký lại ad-hoc đổi `cdhash` ⇒ TCC + keychain "BETO Safe Storage" hỏi lại mỗi lần build; giảm bằng cert tự ký (13b bước 11).
- App có `com.apple.quarantine` bị Gatekeeper chặn; chỉ cài từ `dist/` cục bộ, `verify:dist` chặn xattr.

## Câu hỏi cho chủ sản phẩm
1. **Q1 — Thêm devDependency `electron-builder` 26.18.0 và chuyển `electron` sang `devDependencies`?**
   Khuyến nghị: duyệt. Bản này đã chạy với Electron 45.3.0 ở spike E5; một công cụ cho asar, fuses, ký ad-hoc/tự ký. Phương án 0 dep (tự chép `Electron.app`) mất asar integrity + fuses mà audit 2026-11-13 yêu cầu.
   Hệ quả nếu chọn sai: không duyệt ⇒ 13b dừng ở bước 1 (13a vẫn làm được); tự viết đóng gói ~2-3 ngày và bỏ fuses.
   Độ tin cậy: cao (đọc code app-builder-lib 26.18.0 tại chỗ).
2. **Q2 — Tắt hardened runtime (không entitlement) thay cho mục audit 2026-11-13 "hardened runtime chỉ `allow-jit`"?**
   Khuyến nghị: tắt, kèm 1 lượt security-auditor ngắn. Không có Team ID thì library validation chặn nạp framework/dylib; cách giữ hardened runtime duy nhất là `disable-library-validation`, audit cấm.
   Hệ quả nếu chọn sai: bật hardened runtime không entitlement ⇒ app/ffmpeg không chạy; bật kèm `disable-library-validation` ⇒ trái audit, thêm entitlement cho helper và ffmpeg chưa thử.
   Độ tin cậy: trung bình (cảnh báo của electron-builder là bằng chứng; cert tự ký chưa thử thật).
3. **Q3 — Dùng cert tự ký ngay hay để ad-hoc?**
   Khuyến nghị: bắt đầu ad-hoc (mặc định, 0 thao tác); làm 13b bước 11 khi hộp thoại TCC/keychain sau mỗi lần build làm phiền.
   Hệ quả nếu chọn sai: ad-hoc lâu dài ⇒ hỏi quyền sau mỗi build, mục TCC cũ chồng lên; tự ký quá sớm ⇒ thêm 5 phút thao tác Keychain, không hại.
   Độ tin cậy: trung bình (hành vi TCC theo designated requirement; chưa đo trên máy này).
4. **Q4 — Chấp nhận macOS 13 chỉ kiểm tĩnh (`LSMinimumSystemVersion` + `minos` 13.0), không chạy máy macOS 13 sạch?**
   Khuyến nghị: chấp nhận; chỉ có máy chủ sản phẩm macOS 15.7.4.
   Hệ quả nếu chọn sai: nếu sau này cài lên máy macOS 13 thì lỗi runtime (API chỉ có từ 14+) lộ muộn.
   Độ tin cậy: cao.
