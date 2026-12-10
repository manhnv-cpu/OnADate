# Font đóng gói: nguồn, phiên bản, sha256 (SIL OFL-1.1)

BETO đóng gói 6 file TTF để vẽ chữ/phụ đề giống hệt ở preview và export (ADR-005). Không dùng font hệ thống cho 3 họ này, không subset (nguyên glyph của upstream). Văn bản giấy phép: [`OFL-1.1.txt`](OFL-1.1.txt). OFL cho phép đóng gói và nhúng cùng phần mềm; font không bán riêng; tên font giữ nguyên, file không bị sửa.

File nằm ở `src/renderer/assets/fonts/` (trong root của Vite renderer, `electron.vite.config.ts`). Bảng dưới là nguồn duy nhất cho sha256: `tests/unit/renderer/text/font-registry.test.ts` đọc bảng này và so với file thật.

## File

Mỗi dòng: tên file, họ, bản trong bảng `name` của font (id 5), số byte, sha256, URL tải (ghim theo commit, không theo nhánh).

| File | Họ | Version | Bytes | sha256 | URL |
|---|---|---|---|---|---|
| `BeVietnamPro-Regular.ttf` | Be Vietnam Pro | 1.002 | 132948 | `cd1ef6e9d7db28ad5cdb88a65ccbe693870e60d340b791f349d248342b4fe4c3` | https://raw.githubusercontent.com/google/fonts/c13390277dfb1fcc7415d84ef7ef9cfc1e52f8c1/ofl/bevietnampro/BeVietnamPro-Regular.ttf |
| `BeVietnamPro-Bold.ttf` | Be Vietnam Pro | 1.002 | 140300 | `7f738fe5c43c8872807b20e2d30d42163618de8a4daf7f48a939adac32c16847` | https://raw.githubusercontent.com/google/fonts/c13390277dfb1fcc7415d84ef7ef9cfc1e52f8c1/ofl/bevietnampro/BeVietnamPro-Bold.ttf |
| `NotoSans-Regular.ttf` | Noto Sans | 2.015 | 431364 | `f3961a9cde016d41a4879aecda1474d3a36d6bf54fa0e4643de029cc2248b0e8` | https://raw.githubusercontent.com/notofonts/notofonts.github.io/28b15b4b43b7bed62b5cf6e6b0b5ff5846270535/fonts/NotoSans/unhinted/ttf/NotoSans-Regular.ttf |
| `NotoSans-Bold.ttf` | Noto Sans | 2.015 | 432376 | `87cb2d84472a7d66da659ee47b6cdb9552326e8c128245231f191b6ac72529d9` | https://raw.githubusercontent.com/notofonts/notofonts.github.io/28b15b4b43b7bed62b5cf6e6b0b5ff5846270535/fonts/NotoSans/unhinted/ttf/NotoSans-Bold.ttf |
| `NotoSerif-Regular.ttf` | Noto Serif | 2.015 | 482540 | `a15cfbbc1539d707115111d672d590a3d70d4f74b4c0a315956da20ae19a14e1` | https://raw.githubusercontent.com/notofonts/notofonts.github.io/28b15b4b43b7bed62b5cf6e6b0b5ff5846270535/fonts/NotoSerif/unhinted/ttf/NotoSerif-Regular.ttf |
| `NotoSerif-Bold.ttf` | Noto Serif | 2.015 | 481892 | `24ad531e6b05ddad8c3d89572d2c93eb86a6b74e652ce7ee3c3e171de68e84c3` | https://raw.githubusercontent.com/notofonts/notofonts.github.io/28b15b4b43b7bed62b5cf6e6b0b5ff5846270535/fonts/NotoSerif/unhinted/ttf/NotoSerif-Bold.ttf |

Tổng 6 file: **2 101 420 byte (2,0 MiB)**, dưới mức 3,5 MB của phase (OQ-014 chưa có trần).

## Nguồn

- Be Vietnam Pro: repo `google/fonts`, thư mục `ofl/bevietnampro`, commit `c13390277dfb1fcc7415d84ef7ef9cfc1e52f8c1` (2026-03-03). Bản gốc của họ font: https://github.com/bettergui/BeVietnamPro. Copyright 2021 The Be Vietnam Pro Project Authors. Hai file là bản `ttfautohint` do upstream phát hành.
- Noto Sans, Noto Serif: bản phát hành của chính họ Noto, repo `notofonts/notofonts.github.io`, commit `28b15b4b43b7bed62b5cf6e6b0b5ff5846270535` (2024-11-21), thư mục `fonts/<Họ>/unhinted/ttf`. Mã nguồn font: https://github.com/notofonts/latin-greek-cyrillic. Copyright 2022 The Noto Project Authors. `google/fonts` chỉ có Noto Sans/Serif dạng variable, nên lấy bản static từ upstream của Noto.
- Bản OFL của Noto: https://raw.githubusercontent.com/notofonts/latin-greek-cyrillic/main/OFL.txt (sha256 `cee9892f9f0cc8fe882c9e9537ee6a89621d86ee7ceaf70b02e2b2b1c25c061a`); bản OFL của Be Vietnam Pro: `ofl/bevietnampro/OFL.txt` cùng commit trên (sha256 `6b7f8f73609a25ea78c891e34cf37b06f8a676b7ea986e941e43b009110f2a85`). Hai bản chỉ khác nhau ở dòng copyright và khoảng trắng cuối dòng; `OFL-1.1.txt` giữ cả hai dòng copyright rồi tới văn bản giấy phép.

## Chọn bản unhinted cho Noto

Upstream có ba bản của mỗi họ Noto (`full`, `hinted`, `unhinted`) với cùng bộ glyph. Chọn `unhinted` (431-483 KB mỗi file thay vì 620-750 KB): canvas của Chromium trên macOS vẽ bằng CoreText, bỏ qua hint TrueType, nên hình chữ không đổi. Không subset: bộ glyph không bị cắt.

## Cập nhật font

Đổi file font là đổi ảnh PNG của chữ, tức là đổi kết quả golden của chữ/phụ đề (phase 10c). Khi đổi: tải bản mới, cập nhật bảng trên (URL, byte, sha256), chạy lại `npm run test:unit -- tests/unit/renderer/text/font-registry.test.ts`, rồi chạy golden và ghi lại SSIM.
