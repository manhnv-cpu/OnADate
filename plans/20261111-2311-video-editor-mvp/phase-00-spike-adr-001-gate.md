# Phase 00 — Spike 1 tuần: cổng ADR-001 (+ OQ-016, OQ-013, ngưỡng "chốt sau spike")

## Context Links
- `docs/ARCHITECTURE_DECISIONS.md` ADR-001 (tiêu chí thoát 1-6), ADR-002, ADR-004, ADR-005, ADR-006.
- `requirements/OPEN_QUESTIONS.md` OQ-001, 002, 003, 006, 009, 010, 013, 014, 016.
- `requirements/ACCEPTANCE_CRITERIA.md` AC-008, 010, 015, 016, 030, 040 (ngưỡng "mục tiêu, chốt sau spike").
- `reports/brainstormer-261111-video-editor-stack-options.md` §4.3, §5 · `reports/researcher-261111-video-editing-engine-facts.md` Q1, Q2, Q5.
- `PROJECT_STATUS.md` R-001..R-004 · `plan.md`.

## Overview
- Priority: P0 (chặn mọi phase khác). Status: done 2026-11-13 — **GO có điều kiện** (chủ sản phẩm duyệt; báo cáo `reports/fullstack-developer-261113-spike-adr001-results.md`). Effort: L — 5 ngày làm việc, 2 dev; dev thứ 3 lo ký/notarize nếu có tài khoản Apple.
- Code vứt bỏ trong `spike/`, không chép sang `src/`. Mục tiêu là **đo**, không làm sản phẩm. Đầu ra: báo cáo số đo + buổi go/no-go với chủ sản phẩm.

## Key Insights
- Tiêu chí 1-2 (fps, seek) quyết định stack (R-003). Tiêu chí 3 (SSIM) là rủi ro WYSIWYG (R-001), không đổi stack.
- `eq` có thể phụ thuộc `--enable-gpl` (OQ-016, CHƯA XÁC MINH). Nếu đúng, màu phải dùng filter LGPL khác; shader phase 12 viết theo đúng công thức đó.
- `<video>` phát proxy qua custom protocol cần HTTP Range để seek; chưa ai kiểm trên Electron 45.
- VideoToolbox trên runner GitHub `macos-15` (máy ảo) CHƯA XÁC MINH → quyết định nơi chạy integration/golden (plan.md D4).
- Export đọc option từ file: FFmpeg mới dùng cú pháp `-/filter_complex <file>`; cần xác nhận trên 9.0.2.

## Requirements
Functional (nguồn: ADR-001 + AC):
- E1 preview 2 track 1080p30 proxy + 3 chữ + 1 crossfade + nhạc nền: ≥ 30 fps, rơi khung ≤ 5% trong 60 s (AC-015).
- E2 50 lần seek ngẫu nhiên: p95 ≤ 200 ms (AC-016).
- E3 export cùng project (FFmpeg 9.0.2 LGPL + `h264_videotoolbox`): 20 khung SSIM ≥ 0,95.
- E4 thời gian export project 5 phút 1080p30 (OQ-002, AC-030).
- E5 DMG chứa `ffmpeg`/`ffprobe` ký + notarize, `spctl` chấp nhận trên máy sạch (OQ-003, AC-035).
- E6 RAM + thời gian graph 10/50 clip (OQ-010).
- Thêm: OQ-016 filter màu; OQ-013 ánh xạ chất lượng; AC-008 proxy 4K HEVC VFR 60 s; AC-010 thumbnail + waveform; AC-040 mở 200 clip, kéo clip; OQ-014 kích thước DMG; protocol Range; VideoToolbox trên runner CI.
Non-functional: đo trên máy chủ sản phẩm có (Apple M2, macOS 15), cắm sạc, không app nặng khác. M2 nhanh hơn máy chuẩn M1 8 GB nên mọi ngưỡng hiệu năng phải đạt với **hệ số an toàn ≥ 1,4** (vd ngưỡng 30 fps ⇒ M2 phải ≥ 42 fps; ngưỡng thời gian T ⇒ M2 phải ≤ T/1,4). Ghi rõ chip + RAM vào từng số đo. Số trên M1 8 GB được xác nhận lại trước release candidate (P14). Mỗi số đo ghi lệnh tái lập.
- Ghi chú 2026-11-27 (sau spike; mọi câu về M1 trong file này là lịch sử): chủ sản phẩm không có M1, máy chuẩn mọi tiêu chí hiệu năng = Apple M2 16 GB (8 nhân, macOS 15.7.4), ngưỡng không đổi, M1/8 GB không xác minh (`PROJECT_STATUS.md` Owner decisions 2026-11-27).

## Architecture
```
spike/ffmpeg/build.sh      FFmpeg n9.0.2 LGPL → spike/ffmpeg/out/{bin,lib}
spike/app/                 Electron 45.3.0 tối thiểu (package.json riêng): main + protocol spike-media:// (Range),
                           renderer: 2 <video> + WebGL2 + 3 canvas chữ + crossfade + Web Audio nhạc nền
spike/export/              script sinh filter_complex viết tay cho cùng project
spike/measure/             Playwright _electron + ffmpeg ssim
spike/sign/                electron-builder tối thiểu để ký + notarize
```
Configure keys (phải đúng; không thêm flag GPL):
```
--enable-shared --disable-static --enable-videotoolbox --enable-audiotoolbox
--disable-ffplay --disable-doc --disable-network
CẤM: --enable-gpl --enable-nonfree --enable-libx264 --enable-libx265
```

## Related Code Files
- Create: `spike/**` (vứt bỏ sau quyết định); `plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-<YYMMDD>-spike-adr001-results.md`.

## Implementation Steps
Repo chưa có `package.json` gốc. Lệnh Node chạy trong `spike/app/` (`npm install`, `npx playwright test ...`).

Ngày 1 — FFmpeg LGPL
1. Viết `spike/ffmpeg/build.sh` (tải `ffmpeg-9.0.2.tar.xz`, configure keys trên, `make -j`, install vào `spike/ffmpeg/out`). Chạy `bash spike/ffmpeg/build.sh`. Expected: `spike/ffmpeg/out/bin/ffmpeg -version` in `9.0.2`.
2. Gate giấy phép: `spike/ffmpeg/out/bin/ffmpeg -hide_banner -buildconf | rg -n 'enable-gpl|enable-nonfree|libx26'`. Expected: không dòng nào (rg exit 1).
3. OQ-016: `ffmpeg -hide_banner -filters | rg -w 'eq|lutyuv|hue|colorlevels|xfade|fade|fps|overlay|amix|afade|volume|adelay|ssim|signalstats'`. Quy tắc chọn: có `eq` → dùng `eq`; không → `lutyuv` (brightness/contrast trên Y) + `hue=s=` (saturation); thiếu tiếp → `colorlevels` + `hue`. Ghi công thức đã chọn (biểu thức đầy đủ theo 3 tham số `brightness` -1…1, `contrast` 0…2, `saturation` 0…3) vào báo cáo.
4. OQ-013: `ffmpeg -h encoder=h264_videotoolbox` xác nhận `q:v`, `b:v`, `realtime`, `allow_sw`. Encode cùng clip 1080p30 60 s với `-q:v 45/60/75` và `-b:v 6M/10M/16M`; đo `ffprobe -v error -show_entries format=bit_rate`. Quy tắc: `-q:v` cho bitrate tăng đơn điệu và QuickTime phát được → map theo q; ngược lại → bitrate 3 mức/preset. Ghi bảng `QUALITY_MAP` cho `1080p`, `720p`, `vertical1080`.
5. Xác nhận cú pháp đọc filter graph từ file: `ffmpeg -/filter_complex graph.txt ...` chạy được; nếu không, ghi option thay thế.

Ngày 2-3 — preview
6. Proxy: từ clip điện thoại thật 4K HEVC VFR 60 s (plan.md Q7) chạy `ffmpeg -i src -vf fps=30,scale=-2:720,format=yuv420p -c:v h264_videotoolbox -g 15 -c:a aac -ar 48000 -fps_mode cfr proxy.mp4`; đo thời gian (AC-008 mục tiêu ≤ 30 s). Đo sprite thumbnail (1 ảnh/s, 160 px, `tile`) + waveform (`-ac 1 -ar 8000 -f s16le`) (AC-010 mục tiêu ≤ 5 s).
7. Protocol: `spike-media://` bằng `protocol.handle`, trả file proxy, hỗ trợ `Range` (206). Test `test_spike_protocol_range_request_returns_206_partial_body` (fetch `Range: bytes=0-99` từ renderer). Chạy `npx playwright test measure/protocol.spec.ts`. Expected: 206, 100 byte. Không đạt → thử `net.fetch(pathToFileURL(p))` có chuyển header Range; ghi cách chạy được.
8. Renderer prototype: 2 track video + 3 lớp chữ canvas → texture + crossfade 1 s + nhạc nền; đồng hồ chính = `AudioContext.currentTime`, `<video>` chỉnh khi lệch > 1 khung.
9. E1: `measure/preview-fps.spec.ts`, test `test_spike_preview_2tracks_3text_crossfade_60s_fps_ge_30_drop_le_5pct` (đếm `requestVideoFrameCallback` 60 s). Chạy `npx playwright test measure/preview-fps.spec.ts`. Expected: in fps trung bình + % rơi khung.
10. E2: `measure/seek.spec.ts`, test `test_spike_preview_50_random_seeks_p95_le_200ms` (đo từ lệnh seek tới callback khung đúng). Expected: in p50/p95.
11. Nếu E1/E2 trượt: 1 vòng tối ưu, tối đa 1 ngày: proxy 540p (OQ-006), GOP 1-10, canvas DPR 1; có thể thử `VideoDecoder.isConfigSupported({ codec: 'avc1.64001f' })` (OQ-009). Ghi số trước/sau.

Ngày 3-4 — export
12. `spike/export/build-graph.mjs` sinh graph cho cùng project: mỗi clip `-ss/-t` + `setpts=PTS-STARTPTS,fps=30,scale,pad,format=yuv420p,setsar=1` → `xfade=transition=fade` → `overlay` PNG chữ `enable='between(t,a,b)'`; audio `atrim,asetpts,aresample=48000,adelay,amix`. Export 1080p. Expected: exit 0, file phát được.
13. E3: `measure/ssim.spec.ts`, test `test_spike_export_vs_preview_20_frames_ssim_ge_095`: chụp 20 khung preview 1920×1080, trích cùng timestamp từ export (`ffmpeg -i out.mp4 -ss <t> -frames:v 1 f.png`), so `ffmpeg -i a.png -i b.png -lavfi ssim -f null -` lấy `All:`. Expected: in 20 giá trị + min.
14. E4: nhân timeline thành 5 phút (10 chữ, 50 PNG cue), `time` lệnh export. Ghi tỉ lệ thời gian/thời lượng (AC-030 mục tiêu ≤ 150 s).
15. E6: graph 10 và 50 clip 1080p: `/usr/bin/time -l ffmpeg ...` → max RSS + giây; thử 200 clip nếu 50 clip < 4 GB RSS. Quy tắc: 50 clip > 4 GB RSS hoặc > 1× thời lượng → khuyến nghị export theo segment cho phase 08.
16. AC-040: sinh JSON 200 clip/60 phút; đo parse + validate + dựng index; prototype 200 khối clip, đo độ trễ `pointermove` → paint khi kéo. Expected: in ms (mục tiêu mở ≤ 3 s, kéo ≤ 100 ms).

Ngày 4-5 — ký và CI
17. E5: `spike/sign/electron-builder.yml` (dmg arm64, `hardenedRuntime: true`, `extraResources` ffmpeg/ffprobe + dylib, ký trong-ra-ngoài, notarize). Build bằng Developer ID của chủ sản phẩm (đã có). `appId: vn.beto.editor`, `productName: BETO`. Trên máy ảo macOS 13 sạch (UTM hoặc Tart chạy trên M2): `spctl --assess --type execute -vv BETO.app` và `codesign --verify --deep --strict BETO.app`. Expected: `accepted`, exit 0. Ghi kích thước DMG (OQ-014). Thiếu tài khoản → ghi BLOCKED (không phải FAIL).
18. VideoToolbox trên CI: chỉ khi chủ sản phẩm cho phép push nhánh `spike/adr-001` — workflow chạy `ffmpeg -f lavfi -i testsrc2=d=2 -c:v h264_videotoolbox out.mp4` trên `macos-15`. Ghi chạy được/không.
19. Viết báo cáo: bảng E1-E6 + mục thêm (số đo, PASS/FAIL/BLOCKED, lệnh tái lập), filter màu + công thức, `QUALITY_MAP`, cú pháp `-/filter_complex`, cách protocol Range chạy, đề xuất ngưỡng mới cho AC-008/010/030/040.

## Go / no-go rule
- **GO:** E1, E2, E3 PASS trên M2 với hệ số an toàn ≥ 1,4 (sau tối đa 1 vòng tối ưu ở bước 11); E5 PASS hoặc BLOCKED vì tài khoản. ⇒ chủ sản phẩm chuyển ADR-001 sang Accepted; PM mở P01, P02.
- **GO có điều kiện:** E3 FAIL ⇒ stack giữ nguyên nhưng ADR-004/ADR-005 xem lại trước P07/P08. E5 FAIL kỹ thuật ⇒ ADR-006 xem lại trước P13. E4, E6, AC-008/010/030/040 trượt ⇒ không chặn; chủ sản phẩm chọn sửa ngưỡng AC (BA cập nhật `requirements/ACCEPTANCE_CRITERIA.md`) hoặc thêm việc tối ưu (segment export OQ-010).
- **NO-GO:** E1 hoặc E2 FAIL sau vòng tối ưu ⇒ dừng P01-P14. Chủ sản phẩm quyết: (a) giữ UI Electron + engine preview native (helper Swift/Metal; cần người ngoài team, trái Q9), hoặc (b) đánh giá lại Qt/C++ + MLT (ADR-001 option C): brainstormer + planner làm lại. Plan này hết hiệu lực sau P00.

## Todo List
- [x] FFmpeg LGPL build + buildconf sạch
- [x] OQ-016 filter màu + công thức
- [x] OQ-013 `QUALITY_MAP`; cú pháp `-/filter_complex`
- [x] Proxy/thumbnail/waveform đo (AC-008, AC-010)
- [x] Protocol Range
- [x] E1, E2 (+ vòng tối ưu nếu cần)
- [x] E3, E4, E6 (đã đo; E3 FAIL 19/20)
- [x] AC-040 đo
- [ ] E5 ký + notarize + máy sạch — BLOCKED: đã chuẩn bị DMG chưa ký và checklist, chủ sản phẩm ký trước P13
- [ ] VideoToolbox trên `macos-15` — BLOCKED: chưa có quyền push `spike/adr-001`
- [x] Báo cáo + buổi go/no-go (GO có điều kiện, 2026-11-13)

## Success Criteria
- Báo cáo tồn tại, mỗi mục E1-E6 + mục thêm có số đo thật, lệnh tái lập, PASS/FAIL/BLOCKED.
- Quyết định GO / GO có điều kiện / NO-GO được chủ sản phẩm nói rõ; PM ghi vào `PROJECT_STATUS.md`.

## Risk Assessment
- Không có tài khoản Apple ngày 1 → E5 BLOCKED; rủi ro notarize dồn về P13 (plan.md Q1).
- Build FFmpeg lỗi trên toolchain → dùng Xcode CLT mới nhất; ghi phiên bản clang vào báo cáo.
- Đo trên M2 (mạnh hơn máy chuẩn M1 8 GB) cho số đẹp giả → chỉ tính PASS khi vượt ngưỡng với hệ số ≥ 1,4; xác nhận lại trên M1 8 GB (mượn hoặc thuê Mac cloud) trước release candidate.
- Spike phình thành sản phẩm → timebox cứng 5 ngày; không viết test sản phẩm, không chép code sang `src/`.

## Security Considerations
- Chứng chỉ Developer ID và khoá notarize chỉ nằm trong keychain máy ký; không commit, không in ra log.
- `spike/` không bao giờ được đóng gói phát hành.

## Rollback
- Spike không sửa `src/` hay config sản phẩm. Hoàn tác: xoá `spike/` và nhánh `spike/adr-001` (nếu đã push, cần chủ sản phẩm đồng ý). Không có dữ liệu người dùng.

## Next Steps
- GO → P01 ‖ P02. P01 đọc báo cáo để chốt runner CI (bước 18), cú pháp `-/filter_complex`, cách protocol Range. P02 lấy configure line. P08 lấy `QUALITY_MAP`, P12 lấy filter màu.
