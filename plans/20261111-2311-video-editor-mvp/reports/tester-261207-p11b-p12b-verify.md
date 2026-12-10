## Summary
- Mode: run + audit · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (không git) · Scope: toàn bộ cổng, sau fix round 1 của 11b (T-062) và 12b (T-063) · Range: sha256 `before-11b12b-1207.sha` (703 file); `before-fix1-11b12b-1207.sha` (721 file)
- Thư mục thô (`$T`): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-1207b/`
- Typecheck: pass (rc 0) · Lint: pass (rc 0, không output)
- Result: unit 1733 passed, 0 failed · integration 189 passed, 1 failed, 1 skipped (1 flaky, xem dưới) · e2e 155 passed · golden 18 passed · gate:release rc 0
- Verdict: **red-preexisting** (không có fail `new`; 1 test flaky nằm ngoài file đổi, qua khi chạy lại riêng; quy định tính flaky là không xanh)
- Failures:
  - `mediaImport derived files > test_proxy_vfr_5min_av_offset_le_1_frame` tests/integration/media/import.test.ts:144 · `Error: jobs did not finish in time: proxy 76%` (wait-for-jobs-idle.ts:34, quá hạn sau 110 s) · pre-existing (unverified): file, `wait-for-jobs-idle.ts` và code proxy không đổi so với mốc · **flaky**: chạy lại riêng một lần qua `test:integration:run` pass trong 26 s · suspicion: tranh tài nguyên khi chạy cả bộ (load average 5,35 lúc chạy, máy còn việc khác)
- Not run: `test:perf`, `test:scripts`, `BETO_LONG=1` (av-sync 60 phút vẫn skip, 1 skipped trong integration) · không chạy lại mutant của các ca còn lại ngoài mẫu yêu cầu
- Coverage: không yêu cầu
- (audit) Mutant mẫu: 12 mutant, 12 caught, 0 survived · limit: thử trên bản copy, mỗi mutant 1 chỗ; không phải mutation testing đầy đủ

## 1. Đã thay đổi
- Cây thật: **không đổi**. `shasum -a 256` 723 file (`src tests scripts docs`) chụp trước cổng, sau gate, sau mutant, sau repro: `diff` rỗng cả 3 lần (`$T/tree-start.sha` so `tree-final.sha`). `gate:release` và `test:golden` có ghi lại `out/` (ngoài 4 thư mục băm).
- Tệp mới tôi tạo toàn nằm trong `$T`: bản copy `mut/repo` (rsync, symlink `node_modules`, `vendor`), `run-mutant.sh`, test repro tạm `mut/repo/tests/integration/audio/tester-repro.test.ts` (không có trong cây thật).
- Phạm vi đổi so với mốc `before-11b12b-1207.sha` (16 file lệch + file mới): `AudioInspector.tsx`, locale audio/effects, `EffectsInspector.tsx`, `timeline-commands.ts`, `transition-pass.ts`, `filter-option-schema.ts`, `segment-plan.ts`, `transition-stage.ts`, `video-clip-chain.ts`, `effects-inspector.spec.ts`, `effects-pixels.ts`, `effects-transitions.spec.ts`, `timeline-commands-delete-tracks.test.ts`. Danh sách: `$T/changed-vs-base.txt`.
- So với `before-fix1-11b12b-1207.sha`: lệch đúng 4 file (`detach-audio-command.ts`, `segment-plan.ts`, `detach-av-sync.test.ts`, `timeline-commands-delete-tracks.test.ts`) + 2 file test mới (`detach-audio-target-track.test.ts`, `export-fade-segment-cuts.test.ts`). Khớp báo cáo dev.

## 2. Đã kiểm chứng
| # | Lệnh | rc | Số | Output (sha256 16 ký tự) |
|---|---|---|---|---|
| 1a | `npm run typecheck` | 0 | tsc node + web sạch | `$T/typecheck.txt` 19eb51a1dc1b7487 |
| 1b | `npm run lint` | 0 | không output | `$T/lint.txt` 672a13c6cfa37005 |
| 2 | `npm run test:unit` | 0 | 207 file, 1733 test pass, 0 fail, 15 s | `$T/unit.txt` e174c8987ff76ad0 |
| 3 | `npm run test:integration` | **1** | 32 file: 31 pass, 1 fail; 191 test: 189 pass, 1 fail, 1 skip; 188 s | `$T/integration.txt` 2eaecd14dd790294 |
| 3b | chạy lại riêng `test:integration:run -- tests/integration/media/import.test.ts -t test_proxy_vfr_5min_av_offset_le_1_frame` | 0 | 1 pass (26 s) | `$T/integration-rerun.txt` 44ee739318455b57 |
| 4 | `npm run e2e:locked` | 0 | 155 pass, 0 fail, 0 flaky, 3,7 phút | `$T/e2e.txt` 4e4d038421fa5f89 |
| 5 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 pass, 2,8 phút | `$T/golden.txt` 15dc3d4371597ca0 |
| 6 | `npm run gate:release` (chạy cuối) | 0 | `no test hooks in .../out` | `$T/gate.txt` 7b95a11457de8d8d |

- Số unit lệch kỳ vọng "≈208 file / ~1736 test": thực tế 207 / 1733. Đối chiếu: `find tests/unit -name '*.test.ts*'` = 207 file trên đĩa, nên mọi file đều chạy; chạy riêng `tests/unit/renderer/audio` = 7 file / 46 test (có 3 test mới của `detach-audio-target-track`). Kỳ vọng 208/1736 là cộng thừa; số 207/1733 trùng với số dev 12b báo sau M2.
- Golden, min SSIM (hai lần số đo y hệt báo cáo trước, tới 6 chữ số):

| Ca | Trước | Nay | Ngưỡng |
|---|---|---|---|
| text-vi-1080p | 0,992778 | 0,992778 | 0,95 |
| burnin-on-1080p | 0,990397 | 0,990397 | 0,95 |
| burnin-off-with-cues | 0,951486 | 0,951486 (biên 0,0015 so với 0,95, không đổi) | 0,95 |
| effects-colour-1080p (ca 1) | 0,985281 | 0,985281 | 0,95 |
| effects-colour-bars-1080p (ca 2, có đỏ) | 0,986603 | 0,986603 (đỏ preview 213/10/11, export 213/10/9) | 0,95 |
| effects-colour-letterbox-vertical (ca 3) | 0,994274 | 0,994274 | 0,95 |
| crossfade-4k-1080p60 (mới, AC-027) | - | 0,990327 | 0,95 |
| crossfade-colour-a (mới) | - | 0,98454 | 0,95 |
| fade-black (mới, AC-028) | - | **0,965785** (khung 1: 0,9660; khung 88: 0,9658) | 0,95 |
| baseline-cuts-1080p / boundaries | - | 0,991551 / 0,991731 | 0,95 |

- Fade-black biên 0,0158 so với ngưỡng, khớp báo cáo dev (0,965785).
- Pixel crossfade-colour-a khớp báo cáo dev: khung 60 preview (186,2/233,9/188,2), khung 75 (156,7/197,1/158,2), khung 89 (128,9/161,1/128,4), khung 90 (127,5/159/128,9).

### Audit mutant (bản copy `$T/mut/repo`, baseline copy xanh trước: unit 3 thư mục rc 0; integration 2 file 6/6 pass; log `$T/mut/out-<nhãn>.txt`)
| Mutant | Sửa trong copy | Test chạy | Kết quả |
|---|---|---|---|
| 11b MU1 | bỏ ` && !t.muted` ở `freeAudioTrack` | `tests/unit/renderer/audio` | **caught** 3/46 (cả 3 ca `detach-audio-target-track`) |
| 11b MI1 | clip audio `timelineStartUs + 33_334` | `detach-av-sync.test.ts` | **caught** 1/2 (`..._trimmed_clip_at_nonzero_start_...`; ca 30 s cũ vẫn xanh) |
| 11b D1 | xoá dòng `if (source.locked) throw` | `tests/unit/renderer/audio` | **caught** 1/46 (`..._locked_video_track_rejected_project_unchanged`) |
| 12b M9 | xoá dòng lọc `d.transitions` ở `deleteItemsCommand` | `tests/unit/renderer/timeline` | **caught** 3/121 (2 test `delete-clip-drops-transitions` + test C1 `..._with_ripple_accepted_and_transition_removed`) |
| 12b X1b (unit) | đảo: fade trước màu trong `video-clip-chain.ts` | `compile-export-transitions.test.ts` | **caught** 1/7 (`..._colour_before_fade`) |
| 12b X1b (integration) | như trên | `fade-black-export.test.ts` | **caught** 1/4 (`..._brightened_colour_first_and_last_frame_still_black`) |
| 12b P3 | `reach = f(t.durationUs) - 1` | `tests/unit/shared/export-compiler` | **caught** 5/215 (4 test M2 + `segment-plan.test.ts > ..._transition_zone_never_contains_cut`) |
| 12b VDOT | `\.` phía C thành `.` | cùng thư mục | **caught** 4/215 (hostile: backslash, slash, space, x) |
| 12b VDOT2 | `\.` phía K thành `.` | cùng thư mục | **caught** 3/215 |
| 12b TAIL | đuôi `valueAllowed` `return false` thành `return true`, **đứng một mình** | cùng thư mục | **caught** 1/215 (`..._unknown_string_kind_refuses_every_value_even_empty_or_its_own_name`) |
- Tổng: 10 dòng mutant (X1b 2 lần chạy), 0 survived. MI1 bị bắt chỉ nhờ ca so sánh có dấu thêm ở fix round 1; ca 30 s cũ vẫn xanh với MI1, nghĩa là ca cũ một mình không đủ.

### Tái hiện lỗi export ngoài phạm vi (kết quả: **xác nhận**)
Test tạm trong copy (không thêm vào suite), file `beepflash-1080p30-30s.mp4`, xuất bằng export service thật. Ghi chú: `console.log` bị vitest nuốt nên kết quả ghi bằng `appendFileSync` ra `$T/repro-lines.txt`.

| Nguồn (khung) @ vị trí | Tách audio | Video (s) | Audio (s) | maxAbsOffsetFrames |
|---|---|---|---|---|
| 255..675 @217 | không | 21,233333 | **14,021667** | **216,4** |
| 255..675 @217 | có | 21,233333 | 14,021667 | 216,4 |
| 255..675 @30 | không / có | 15,000000 | 14,021333 | 29,4 |
| 255..675 @0 | không / có | 14,000000 | 14,000000 | 0,3 |
| 150..650 @217 | không / có | 23,9 | 23,9 | 0,4 |
| 300..600 @217 | không / có | 17,233333 | 17,233333 | 0,1 |
- Khớp từng số với báo cáo dev (21,23 s / 14,02 s / 216,4). Đường chưa tách và đã tách cho cùng kết quả, nên lỗi không do lệnh tách audio.
- Có từ trước 11b/12b: pass audio (`audio-chain.ts`, `audio-gain-stage.ts`, `frame-grid.ts`, `graph-builder.ts`, `timeline-index.ts`, `compile-export.ts`, `shared/time.ts`) có sha256 **giống hệt** mốc `before-11b12b-1207.sha`; 11b/12b chỉ đổi phía video (`segment-plan`, `video-clip-chain`, `transition-stage`, `filter-option-schema`). Audio chạy một pass riêng, độ dài audio không phụ thuộc phần video. Vì vậy lỗi là di sản của P08/P11a, không phải do 11b/12b. Giới hạn: tôi không dựng được bản code trước 11b (không có git, không có snapshot nguyên cây), nên đây là suy ra từ đồng nhất mã nguồn của đường audio, chưa chạy trên bản baseline thật.
- Không điều tra nguyên nhân gốc (việc của `debugger`).

## 3. Chưa kiểm chứng
- Test `test_proxy_vfr_5min_av_offset_le_1_frame` fail trong chạy cả bộ, pass khi chạy riêng. Chưa xác định nguyên nhân (nghi tải máy); chưa chạy cả bộ lần 2 nên không biết tần suất flaky. Chưa có bằng chứng kiểm trên mốc cũ rằng nó đã flaky trước 11b/12b (không check out mốc; phân loại dựa vào file không đổi).
- Lỗi export ở trên chưa chạy trên bản baseline thật (xem giới hạn). Chưa tìm nguyên nhân gốc.
- Mỗi lệnh golden/e2e/integration chạy 1 lần (golden SSIM bằng số cũ tới 6 chữ số, có tính tất định cao nhưng chưa đo flaky sâu).
- Preview lúc phát có crossfade, pool `<video>`, âm thanh vùng chồng crossfade (D8), crossfade trên track video không phải đáy (M3 của review), đường dốc `inside` của shader: không thuộc cổng, chưa test (đã ghi ở P14).
- Audit chỉ có cấu trúc: không phải mutation testing đầy đủ; không chạy 20 mutant còn lại của dev 11b và 8 mutant bổ sung của 12b.
- `test:perf`, `test:scripts`, `BETO_LONG=1` không chạy.
- Chưa nghe thử âm thanh thật; nút "Tách audio" cho track mute chỉ có test unit (không có e2e).

## 4. Còn lại
- Flaky `test_proxy_vfr_5min_av_offset_le_1_frame`: báo user/PM, không sửa trong phạm vi 11b/12b. Cổng `test:integration` full có thể đỏ ngẫu nhiên khi máy bận; nếu cần xanh để nâng 11b/12b lên done, chạy lại full một lần (không dùng `-t` che).
- Lỗi export (audio mất đoạn trễ đầu khi clip có `sourceIn > 0` và `timelineStart > 0`): cần ticket riêng cho phase sở hữu export compiler (`audio-chain.ts`), kèm bảng đo trên, `debugger` tìm nguyên nhân gốc. Khi sửa, thêm cấu hình 255..675 @217 làm test hồi quy (hiện đỏ).
- 11b: không còn việc nào ở phía tester; 12b: C1/M2 đã đóng (unit 207/1733 xanh). L1, L2, L4, M3 của review vẫn là mục không chặn.
- Phiên có `out/` sau `gate:release`: bản build sạch test hook (đã kiểm `no test hooks`).

## Câu hỏi treo
1. Có coi lỗi export audio/video lệch (255..675 @217 = 216 khung) là chặn việc nâng 11b/12b lên done không?
   Khuyến nghị: không chặn (có từ trước, cùng xảy ra với clip chưa tách, pass audio không đổi so với mốc); mở ticket riêng cho owner export compiler, mức ưu tiên cao vì người dùng trim clip rồi dời xa đầu timeline sẽ nghe tiếng lệch hàng giây mà không có cảnh báo.
   Hệ quả nếu chọn sai: nếu chặn thì trễ 11b/12b mà không có gì sửa trong phạm vi; nếu bỏ qua và không ticket thì lỗi lọt vào bản MVP.
   Độ tin cậy: cao về hiện tượng (tái hiện 3 lần: dev, tôi, và 2 cấu hình), trung bình về "có từ trước" (suy từ mã nguồn giống hệt mốc, chưa chạy trên baseline thật).
2. Flaky proxy 5 phút VFR: chạy lại cổng integration full để lấy bản xanh, hay chấp nhận kết quả chạy riêng làm bằng chứng?
   Khuyến nghị: chạy lại full integration một lần khi máy rảnh (không có agent khác chạy ffmpeg) để lấy bằng chứng sạch, không chỉnh timeout; ghi flaky vào nợ test.
   Hệ quả nếu chọn sai: chấp nhận rồi flaky tái diễn thì mỗi cổng sau lại đỏ ngẫu nhiên; chạy lại mà vẫn đỏ thì đó là lỗi tải/độ chờ thật cần `debugger`.
   Độ tin cậy: trung bình (1 mẫu fail, 1 mẫu pass).
3. Test `av-sync` bản đã tách nên đưa cấu hình lệch hơn (ví dụ trim nguồn 255..675 @217) vào suite dạng `it.fails` hay chờ ticket sửa?
   Khuyến nghị: chờ ticket sửa rồi thêm test thường cùng lúc (khớp khuyến nghị dev 11b), tránh gỡ cờ về sau.
   Hệ quả nếu chọn sai: `it.fails` làm suite đỏ khi lỗi được sửa mà quên gỡ cờ; không thêm thì lỗi chỉ được ghi ở báo cáo.
   Độ tin cậy: trung bình.
