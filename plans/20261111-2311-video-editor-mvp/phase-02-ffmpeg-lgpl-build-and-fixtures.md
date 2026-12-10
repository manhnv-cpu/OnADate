# Phase 02 — Build FFmpeg 9.0.2 LGPL tái lập, gate giấy phép, bộ sinh fixture

## Context Links
- ADR-002 · `docs/SYSTEM_ARCHITECTURE.md` Deployment view · NFR-009, BR-006 · R-002
- `reports/researcher-261111-video-editing-engine-facts.md` Q1 (nghĩa vụ LGPL), Q2 · báo cáo spike (configure line, filter màu, runner CI)
- `requirements/ACCEPTANCE_CRITERIA.md` AC-034 và các AC cần media chuẩn (AC-008, 012, 013, 023, 025, 027, 036, 037)

## Overview
- Priority P0 · Status pending · Effort M (1 dev, ~1 tuần). Song song P01.
- Biến script spike thành script build tái lập + gate CI không cho bản GPL lọt (AC-034, R-002). Sinh media test tất định (khung đánh mã nhị phân, bíp + nháy) cho mọi test integration/golden.

## Key Insights
- Không cần libass/freetype (chữ đi qua PNG, ADR-005). PNG decoder cần zlib hệ thống (autodetect).
- Link động bắt buộc (checklist LGPL). Layout bundle: `Resources/bin/ffmpeg` + `Resources/lib/*.dylib` ⇒ rpath `@executable_path/../lib`.
- Mã khung đọc bằng độ sáng khối, không cần OCR, chịu được scale + nén.
- Phase này chạy song song P01 nên workflow và lệnh gọi thẳng `bash`/`node`, không qua `npm run`. Alias npm (`ffmpeg:build`, `ffmpeg:check-license`, `fixtures:gen`) do P01 định nghĩa, trỏ đúng các file dưới đây.

## Requirements
- Functional: build từ tarball `ffmpeg-9.0.2.tar.xz` có kiểm sha256; output `vendor/ffmpeg/{bin,lib}` + `vendor/ffmpeg/ffmpeg-configure.txt`; checker fail khi buildconf có `--enable-gpl`, `--enable-nonfree`, `libx264`, `libx265`, `libfdk`, hoặc version ≠ 9.0.2, hoặc thiếu encoder/filter bắt buộc (NFR-009, AC-034).
- Fixture tất định (cùng tham số → cùng sha256 khung), không commit media (gitignore).
- Non-functional: build chạy trên macOS arm64 (Xcode CLT); cache CI theo hash `scripts/ffmpeg/**`.

## Interfaces
Produces:
```
scripts/ffmpeg/build-ffmpeg-lgpl.sh            [--out vendor/ffmpeg]  → exit 0, vendor/ffmpeg/{bin,lib,licenses}
scripts/ffmpeg/configure-flags.txt             nguồn duy nhất của dòng configure (cũng chép vào ffmpeg-configure.txt)
scripts/ffmpeg/check-ffmpeg-buildconf.mjs <ffmpeg-path>   → exit 0 | exit 1 + JSON {violations[], missing[]}
scripts/fixtures/generate-fixtures.mjs [--long]           → tests/fixtures/media/generated/* + manifest.json
scripts/fixtures/frame-code.mjs:
  FRAME_CODE_BITS = 16
  encodeFrameCodeRgb(n: number, width: number, height: number): Buffer   // rgb24, 16 khối trắng/đen ở dải trên
  decodeFrameCode(gray: Uint8Array, width: number, height: number): number
Cache key CI: ffmpeg-n9.0.2-${{ hashFiles('scripts/ffmpeg/**') }}  → path vendor/ffmpeg
```
Fixture (tên cố định, phase sau dùng):
| File | Nội dung | Dùng cho |
|---|---|---|
| `coded-1080p30-h264-10s.mp4` | mã khung + sine 1 kHz −20 dBFS | AC-012/013/014/023/029/031 |
| `coded-1080p60-h264-10s.mp4` | mã khung, 60 fps | AC-027 |
| `coded-2160p30-hevc-vfr-60s.mp4` | 4K HEVC, timestamp VFR | AC-008, AC-027 |
| `beepflash-1080p30-30s.mp4` | nháy trắng 1 khung + bíp 100 ms mỗi 10 s | AC-024 |
| `beepflash-1080p30-vfr-5min.mp4` | như trên, VFR | AC-037 |
| `beepflash-1080p30-60min.mp4` | như trên, chỉ khi `--long` | AC-036 |
| `music-7min.m4a`, `sine-1khz-10s.wav`, `audio-only-30s.m4a`, `silent-video-1080p30-5s.mp4` | audio | AC-022, 023, 025 |
| `corrupt-truncated.mp4`, `not-media.mp4` | file hỏng / không phải media | AC-009 |

## Related Code Files
Create: `scripts/ffmpeg/{build-ffmpeg-lgpl.sh,configure-flags.txt,ffmpeg-9.0.2.sha256,check-ffmpeg-buildconf.mjs,check-ffmpeg-buildconf.test.mjs}`, `scripts/fixtures/{generate-fixtures.mjs,frame-code.mjs,frame-code.test.mjs}`, `licenses/ffmpeg/{LGPL-2.1.txt,SOURCE.md}`, `.github/workflows/ffmpeg-build.yml`.

## Implementation Steps
1. Lấy configure line PASS từ báo cáo spike vào `scripts/ffmpeg/configure-flags.txt`, thêm `--prefix`, `--install-name-dir=@rpath`, `--extra-ldflags=-Wl,-rpath,@executable_path/../lib`. Tải tarball, kiểm chữ ký `.asc` một lần bằng `gpg --verify`, ghi sha256 vào `ffmpeg-9.0.2.sha256`.
2. Test trước cho checker: `scripts/ffmpeg/check-ffmpeg-buildconf.test.mjs` (`node:test`): `test_buildconfCheck_enable_gpl_line_exits_1`, `test_buildconfCheck_libx264_line_exits_1`, `test_buildconfCheck_clean_lgpl_buildconf_exits_0`, `test_buildconfCheck_missing_h264_videotoolbox_reports_missing` (đưa chuỗi buildconf/encoder giả qua stdin `--from-stdin`). Chạy `node --test scripts/ffmpeg/`. Expected: FAIL (chưa có checker). Viết checker: chạy `<ffmpeg> -hide_banner -buildconf`, `-version`, `-encoders`, `-filters`; bắt buộc có `h264_videotoolbox`, `hevc_videotoolbox`, `aac`, `png`, và filter `fps scale pad format setsar xfade fade overlay concat amix afade volume adelay aresample atrim apad ssim` + filter màu theo spike (T-014, 2026-11-14: `signalstats` đã bỏ; gate so allow-list `--enable-filter=` trong `configure-flags.txt`). Expected: PASS.
3. Viết `build-ffmpeg-lgpl.sh` (`set -euo pipefail`; kiểm sha256; configure từ file; `make -j$(sysctl -n hw.ncpu)`; install; chép `COPYING.LGPLv2.1` vào `vendor/ffmpeg/licenses/`). Chạy `bash scripts/ffmpeg/build-ffmpeg-lgpl.sh`. Expected: exit 0.
4. Kiểm link động + rpath: `otool -L vendor/ffmpeg/bin/ffmpeg | rg '@rpath/libavcodec'` (có dòng) và `otool -l vendor/ffmpeg/bin/ffmpeg | rg -A2 LC_RPATH | rg 'executable_path/../lib'` (có dòng).
5. Gate: `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg`. Expected: exit 0.
6. Test trước cho mã khung: `scripts/fixtures/frame-code.test.mjs`: `test_frameCode_roundtrip_0_to_65535_sampled_exact`, `test_frameCode_decode_after_scale_1080_to_720_exact`. Chạy `node --test scripts/fixtures/`. Expected: FAIL. Viết `frame-code.mjs`. Expected: PASS.
7. `generate-fixtures.mjs`: dùng `vendor/ffmpeg/bin/ffmpeg` (hoặc `BETO_FFMPEG_DIR`); clip mã khung = khung rgb24 từ Node pipe vào `-f rawvideo`; 4K = scale từ 1080p; VFR = `setpts` lệch đều có kiểm soát + `-fps_mode vfr`; bíp/nháy = `color` + `overlay=enable='lt(mod(n,FPS*10),1)'` và `sine=f=1000,volume=0:enable='gte(mod(t,10),0.1)'`. Ghi `manifest.json` (tên, tham số, sha256). Chạy `node scripts/fixtures/generate-fixtures.mjs`. Expected: mọi file trong bảng (trừ `--long`) tồn tại.
8. Tự kiểm fixture: `ffprobe -v error -show_entries stream=codec_name,r_frame_rate,avg_frame_rate -of json tests/fixtures/media/generated/coded-2160p30-hevc-vfr-60s.mp4` → `hevc`, `r_frame_rate ≠ avg_frame_rate` (VFR). Ghi vào `manifest.json` trường `verified: true`.
9. `licenses/ffmpeg/SOURCE.md`: nơi tải tarball nguồn đúng phiên bản (URL host chốt ở plan.md Q4), dòng configure, cách build lại.
10. `.github/workflows/ffmpeg-build.yml` (runner theo báo cáo spike; trigger: thay đổi `scripts/ffmpeg/**`, `scripts/fixtures/**`, chạy tay): restore/save cache key ở mục Interfaces; `bash scripts/ffmpeg/build-ffmpeg-lgpl.sh` khi cache trượt; `node scripts/ffmpeg/check-ffmpeg-buildconf.mjs vendor/ffmpeg/bin/ffmpeg`; `node --test scripts/`; `node scripts/fixtures/generate-fixtures.mjs`. Expected: workflow xanh; cố ý thêm `--enable-gpl` vào nhánh thử → job đỏ.

## Todo List
- [ ] configure-flags + sha256 · [ ] checker (test trước) · [ ] build script · [ ] otool rpath
- [ ] frame-code (test trước) · [ ] generate-fixtures + manifest · [ ] licenses · [ ] workflow

## Success Criteria
- `node --test scripts/` PASS; `check-ffmpeg-buildconf.mjs` exit 0 trên build thật, exit 1 trên buildconf có `--enable-gpl` (AC-034 phần CI).
- Mọi fixture trong bảng sinh được trên máy dev và runner CI đã chọn.

## Risk Assessment
- VideoToolbox không chạy trên runner ảo → fixture/integration chuyển runner tự host Apple Silicon (plan.md D4).
- Build FFmpeg 10-20 phút → cache theo hash script.
- Thiếu filter màu đã chọn → checker báo `missing`, quay lại báo cáo spike (OQ-016).

## Security Considerations
- Kiểm sha256 tarball mỗi lần build; không dùng binary bên thứ ba (BR-006). Script chạy `set -euo pipefail`, không `eval`.
- Filter = allow-list (T-014, finding N1): `--disable-filters` + một `--enable-filter=<tên>` cho mỗi filter app dùng (43 filter gồm 4 filter `buffer*` luôn có; lý do từng filter ghi trong `configure-flags.txt`). Cổng so `ffmpeg -filters` với danh sách đó: thừa → violation, thiếu → `missing`, rỗng → fail. `--disable-filter=` giữ làm lớp phụ cho 14 filter đọc/ghi file theo tên option (`movie`, `lut3d`, `curves`, `arnndn`, `fieldhint`, `metadata`, `ametadata`, `psnr`, `vmafmotion`, ...). `./configure` ép bật `aformat anull atrim crop format hflip null rotate transpose trim vflip` khi dựng chương trình `ffmpeg`, nên các tên này luôn nằm trong danh sách. `ssim` còn lại cho golden test; `stats_file` của nó ghi file nên app không bao giờ đặt (xem P08/P12; `security-auditor` quyết định giữ hay bỏ). Thêm filter = sửa file cờ + build lại + ghi lý do.

## Conflict Prevention
- Không sửa `package.json` hay file nào của P01; workflow riêng `ffmpeg-build.yml`.

## Rollback
- Revert MR + `rm -rf vendor/ffmpeg` trên máy dev; xoá cache CI key `ffmpeg-n9.0.2-*` trong GitHub Actions. Không có dữ liệu người dùng.

## Next Steps
- P04 dùng `vendor/ffmpeg` + fixture; P13 đóng gói `vendor/ffmpeg/{bin,lib,licenses}` và chạy lại checker trên bundle.
