## Summary
- Mode: run · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (không git) · Scope: toàn bộ cổng sau T-065, T-068, T-070, T-072 · Range: none (không phải git; đối chiếu với `tester-261207-p11b-p12b-verify.md` và flake đã biết)
- Thư mục thô (`$T`): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/tester-run2/`
- Typecheck: pass (rc 0) · Lint: pass (rc 0, không output)
- Result: unit 1831 pass, 0 fail · scripts 222 pass · integration 195 pass, 1 fail, 1 skip (1 flaky) · golden 18 pass · e2e 162 pass · gate:release rc 0 · audio clip thật 12/12 ca pass
- Verdict: **red-preexisting** (không có fail `new`; chỉ 1 fail là flake đã biết, qua khi chạy lại riêng; quy định tính flaky là không xanh)
- Failures:
  - `mediaImport derived files > test_proxy_vfr_5min_av_offset_le_1_frame` tests/integration/media/import.test.ts:144 · `Error: jobs did not finish in time: proxy 74%` (wait-for-jobs-idle.ts:34, quá hạn sau 110 s) · pre-existing (known flake, cũng fail ở lần chạy trước với `proxy 76%`) · **flaky**: chạy lại riêng một lần pass trong 26 s · suspicion: tải máy khi chạy cả bộ (load average 4,2 đầu lượt, 6,2 lúc chạy lại)
- Not run: `test:perf`, `BETO_LONG=1` (1 test skip trong integration, như lần trước) · `npm run dist`, `install-local-app`, mở BETO.app (theo lệnh)
- Coverage: không yêu cầu
- Lưu ý quy trình: tôi gõ nhầm lệnh e2e (bọc `with-out-lock` ngoài `npm run e2e:locked`, vốn đã khóa), gây tự khóa chết; xem mục 3.

## 1. Đã thay đổi
- Cây thật: **không sửa**. Tôi không băm lại cây (không có git, lần này không chụp `.sha` trước/sau), nên chỉ khẳng định "không chủ ý sửa"; `test:golden`, `e2e:locked`, `gate:release` ghi lại `out/` và `golden-artifacts/` như mọi lần.
- `~/BETO-media/real-clips`: không đổi. `stat` (tên, size, mtime) của 6 file lấy trước và sau bước 6, `diff` rỗng. Chỉ đọc.
- Tệp tôi tạo đều nằm trong `$T`: `real/` và `real-aonly/` (test scratch, config vitest, kết quả), `e2e-deadlocked-attempt.txt`, các file output.

## 2. Đã kiểm chứng
| # | Lệnh | rc | Số | Output (sha256 16 ký tự) |
|---|---|---|---|---|
| 1a | `npm run typecheck` | 0 | tsc node + web sạch (3,5 s) | `$T/typecheck.txt` 19eb51a1dc1b7487 |
| 1b | `npm run lint` | 0 | không output | `$T/lint.txt` 672a13c6cfa37005 |
| 2a | `npm run test:unit` | 0 | 219 file, 1831 test pass, 0 fail, 15,7 s | `$T/unit.txt` 7e925b4144e60ba7 |
| 2b | `npm run test:scripts` | 0 | 222 test pass, 0 fail, 0 skip, 3,1 s | `$T/scripts.txt` 8179bc3ff9ccb2af |
| 3 | `npm run test:integration` | **1** | 36 file: 35 pass, 1 fail; 197 test: 195 pass, 1 fail, 1 skip; 192,6 s | `$T/integration.txt` afa06d0efab4fe8b |
| 3b | `npm run test:integration:run -- tests/integration/media/import.test.ts -t test_proxy_vfr_5min_av_offset_le_1_frame` | 0 | 1 pass, 6 skip theo `-t` (25,7 s) | `$T/integration-rerun.txt` d6c13ac203671d2a |
| 4 | `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 pass, 2,8 phút | `$T/golden.txt` 52e421a50457e627 |
| 5 | `BETO_OUT_LOCK_DIR=$T/out.lock npm run e2e:locked` (xem mục 3) | 0 | 162 pass, 0 fail, 0 flaky, 3,5 phút | `$T/e2e.txt` 4e04014ce37a5eba |
| 6 | scratch vitest, audio pass trên clip thật | 0 | 12/12 pass (9 ca trên 3 clip + 3 ca audio-only) | `$T/real/results.jsonl` 104b7d6f9d09df4a |
| 7 | `BETO_OUT_LOCK_DIR=$T/out.lock npm run gate:release` (chạy cuối) | 0 | `no test hooks in .../out` | `$T/gate.txt` c2f2a411839d10e4 |

- So với lần trước (`tester-261207`): unit 207 file/1733 test thành 219/1831 (+12 file, +98 test); scripts 222 (lần trước không chạy); integration 191 thành 197 test, 32 thành 36 file; e2e 155 thành 162. Typecheck và lint cho sha output y hệt lần trước.
- T-070: `tests/e2e/shortcuts/modal-blocks-shortcuts.spec.ts` chạy trong e2e, 5 test pass: about / export / relink "open keys change nothing and work again after escape", và `cmd_n` / `cmd_o` ở màn hình khởi đầu vẫn hoạt động. T-068: `tests/e2e/about/about.spec.ts` 2 test pass (hộp About, Escape đóng).
- `DEFAULT_MIN_SSIM = 0.95` vẫn nguyên (`tests/golden/golden-harness.ts:20`); các spec dùng chính hằng số đó cho ngưỡng 0,95.
- Golden, min SSIM: các ca đã có trong báo cáo lần trước **trùng tới 6 chữ số** (baseline-cuts 0,991551 / 0,991731; effects-colour 0,985281; bars 0,986603; letterbox 0,994274; crossfade-4k 0,990327; crossfade-colour-a 0,98454; fade-black 0,965785; text-vi 0,992778; burnin-on 0,990397; burnin-off-with-cues 0,951486 (biên 0,0015); default-subtitle-with 0,992774). Ca khác: self-check-720p 0,983918, text-cut 0,992878, text-range-with/without 0,99183 / 0,991627, text-vertical1080 0,996091, burnin-off-no-cues 0,991351.

### Bước 6: audio clip thật, T-065 Q2 (chỉ đọc)
Cách làm: test scratch (`$T/real/real-clip-audio.test.ts`, config `$T/real/vitest.scratch.config.mjs`) nhập `audioPassOf`, `renderSlice`, `firstSoundFrame`, `peakRssMegabytes` từ `tests/integration/export/audio-pass-render.ts`, chạy bằng vitest của repo với `--root $T/real`. Với mỗi clip và mỗi cấu hình: render clip ở vị trí dời (late) và cùng clip ở 0 (ref, cùng `sourceIn`); đo mẫu âm đầu tiên của late so với ref. Mong đợi: late = ref + khoảng dời, sai tối đa 1 khung = 1600 mẫu. Thêm: đoạn trước clip phải im tuyệt đối; thân late phải trùng từng mẫu với ref; `peakRssMegabytes` render cả mix qua null muxer (ffmpeg exit khác 0 thì ném lỗi) làm bằng chứng export audio hoàn tất.

Ba cấu hình mỗi clip: A sourceIn 0 @ khung 90 (3 s); B sourceIn khung 45 (1,5 s, lệch keyframe) @ khung 217 (7,233 s); C sourceIn khung 75 @ 50 phút (khung 90000, trên ngưỡng 2^27 mẫu = 46,6 phút).

| Clip | Đặc điểm (đo bằng ffprobe) | A / B / C: lệch mẫu đầu | gap im | thân = ref | hoàn tất |
|---|---|---|---|---|---|
| IMG_8884.MOV | 25,57 s, h264, aac 44,1 kHz, GOP 1,0 s, **VFR** (r 30, avg 29,99; dt khung 0,0317..0,0350) | 0 / 0 / 0 mẫu | có | có | có |
| IMG_7067.MOV | 13,54 s, h264, 2 audio (aac 2ch + apple_apac 4ch), GOP 0,967 s, **VFR** (r 29,97, dt 0,0333..0,0350) | 0 / 0 / 0 mẫu (ref onset 176 mẫu ở A) | có | có | có |
| IMG_7069.MOV | 4,0 s, h264 CFR 30, 2 audio, GOP 0,967 s | 0 / 0 / 0 mẫu | có | có | có |
| `aonly-8884.m4a` (audio-only, tôi tách từ IMG_8884 bằng ffmpeg `-vn`, ghi vào `$T/real-aonly/`) | 25,57 s, aac | 0 / 0 / 0 mẫu | có | có | có |

- Kết quả: mọi cấu hình lệch **0 mẫu** (ngưỡng ≤ 1600), RSS đỉnh 15 đến 47 MB, mỗi ca 0,05 đến 0,9 s.
- Giới hạn, nói thẳng:
  - **Không có clip GOP > 1 s** trong `real-clips`: cả 6 file có keyframe cách nhau 0,967 đến 1,0 s (đo packet flag K). Vì vậy ca "long GOP > 1 s" **chưa được phủ bằng clip thật**; ca B (sourceIn lệch keyframe tới 0,5 s) là ca gần nhất.
  - **Không có file chỉ-audio** trong `real-clips`; ca audio-only dùng file tôi tạo ra từ IMG_8884 (không phải clip gốc của người dùng).
  - Không chạy IMG_7068, IMG_7070, IMG_8876 (yêu cầu 1 đến 3 clip; tôi chạy 3 clip + 1 audio-only).
  - Chỉ chạy pass audio (không dựng video), đúng như helper; không đo khớp hình/tiếng cuối cùng trên clip thật. Chưa nghe thử âm thanh.
  - Tôi không chạy test này trên bản code trước T-065, nên không chứng minh được test sẽ đỏ với bản lỗi. Ngoài ra `firstSoundFrame` dùng ngưỡng 0,01; ca A của IMG_7067 có onset 176 mẫu (nguồn bắt đầu nhỏ), vì so với ref nên không ảnh hưởng kết luận.
  - Cả hai file test scratch dùng `ref` cùng đường code audio; nếu `ref` ở 0 sai theo cùng cách thì phép so sánh không bắt được. Mức độ này khớp thiết kế của `audio-offset-long-timeline.test.ts` trong repo.

## 3. Chưa kiểm chứng / sự cố
- **Tự khóa chết do tôi gõ nhầm (bước 5):** tôi chạy `node scripts/build-tools/with-out-lock.mjs -- npm run e2e:locked`, nhưng `e2e:locked` đã tự bọc `with-out-lock`. Tiến trình ngoài (pid 44200) giữ khóa, tiến trình trong (pid 44212) đợi chính khóa đó. Output ghi ở `$T/e2e-deadlocked-attempt.txt`. Quy định cấm kill nên tôi **không** dừng nó. Các pid 44200, 44201, 44212 (khởi động lúc 02:40) vẫn chạy ở lúc ghi báo cáo; script có hạn 30 phút nên chúng tự lỗi ra khoảng 03:10 và nhả `<tmpdir>/onadate-out.lock`. Không ai khác dùng `out/` trong lúc đó (khóa mặc định bị tôi chiếm).
- **Cách tôi lách:** để không chờ 30 phút, chạy bước 5 và 7 bằng lệnh đúng (`npm run e2e:locked`, `npm run gate:release`) nhưng đặt `BETO_OUT_LOCK_DIR=$T/out.lock` (biến script tài liệu hóa). Vẫn là script khóa `out/`, chỉ khác thư mục khóa. Bước 4 (golden) chạy trước khi có sự cố, dùng khóa mặc định, đúng lệnh yêu cầu. Nếu coi việc đổi thư mục khóa là lệch yêu cầu thì cần chạy lại bước 5 và 7 sau 03:10 với khóa mặc định.
- `test_proxy_vfr_5min_av_offset_le_1_frame`: **2 lần chạy cả bộ liên tiếp đều fail** (lần trước 76%, lần này 74%, cùng hạn 110 s), cả 2 lần chạy riêng đều pass (26 s, 25,7 s). Cho thấy đây ít giống "ngẫu nhiên", nhiều giống "luôn quá hạn khi chạy cả bộ trên máy này". Chưa tìm nguyên nhân (việc của `debugger`).
- `tests/unit/main/project/recent-round3.test.ts` (flake đã biết, 62 ms vs 50 ms): lần này **không tái diễn**, unit 219/219 pass.
- Dòng `ERROR export could not be published {"code":"ENOENT"}` và các dòng `WARN ensureDerived ... skipped` xuất hiện trong output integration (dòng 33 đến 36); chúng là log của test đã pass, tôi không tìm nguồn.
- Mỗi lệnh chạy 1 lần (trừ lần chạy lại riêng). Không đo tần suất flaky. Golden trùng số 6 chữ số hai lần liên tiếp, nhưng vẫn là 2 mẫu.
- Hai bộ tiến trình `fake-ffmpeg.mjs` cũ (pid 90723 đến 90746) vẫn treo từ 24 ngày trước (không phải của tôi, không đụng tới).

## 4. Còn lại
- Flake proxy VFR 5 phút: cổng integration full đỏ 2/2 lần; nên cho `debugger` xem hoặc đo trên máy rảnh. Không sửa trong phạm vi T-065/068/070/072.
- Việc cũ từ báo cáo lần trước (export lệch 255..675 @217, T-065) **đã có bằng chứng sửa**: `audio-offset-off-keyframe.test.ts` và `audio-offset-long-timeline.test.ts` nằm trong 195 test integration pass (cùng lần chạy; tôi không chạy riêng từng file), và 12/12 ca clip thật lệch 0 mẫu.
- Sau 03:10, các pid 44200/44201/44212 sẽ tự thoát; nếu vẫn còn, owner tự xử lý (tôi không được kill).
- `out/` hiện là bản build sạch test hook (đã kiểm `no test hooks`).

## Câu hỏi treo
1. Chấp nhận kết quả e2e và gate chạy với `BETO_OUT_LOCK_DIR` riêng, hay chạy lại với khóa mặc định sau 03:10?
   Khuyến nghị: chấp nhận (cùng script, cùng lệnh npm, không ai khác dùng `out/`), không cần chạy lại.
   Hệ quả nếu chọn sai: nếu coi là lệch quy trình mà không chạy lại thì bằng chứng bị nghi; nếu chạy lại thì tốn khoảng 5 phút máy và có thể trượt thêm flake khác.
   Độ tin cậy: cao (output 162 pass và `no test hooks` nguyên vẹn).
2. Flake proxy VFR 5 phút đỏ 2/2 lần chạy cả bộ: có nên chuyển cho `debugger` và đặt vào nợ test thay vì coi là flake?
   Khuyến nghị: chuyển `debugger`; kiểm tra hạn 110 s so với thời gian proxy khi chạy song song với các file integration khác trên máy này.
   Hệ quả nếu chọn sai: nếu coi là flake ngẫu nhiên thì mọi cổng integration full sẽ đỏ đều đặn và `red-preexisting` che mất một lỗi hiệu năng/tải thật; nếu điều tra mà chỉ là máy chậm thì tốn công vô ích.
   Độ tin cậy: trung bình (2 mẫu fail, 2 mẫu pass khi chạy riêng, chưa đo tải).
3. Có cần bổ sung clip thật GOP > 1 s và một file audio-only thật vào `~/BETO-media/real-clips` để đóng hẳn T-065 Q2?
   Khuyến nghị: có (owner tự thêm; tôi không được ghi vào thư mục này). Tạm thời coi Q2 đóng một phần: VFR + lệch keyframe + 50 phút đã pass trên clip thật, long GOP chỉ pass trên beepflash tổng hợp.
   Hệ quả nếu chọn sai: nếu coi đã đóng hẳn thì có thể bỏ sót lỗi `-ss` quá keyframe lớn (gốc của T-065) trên máy quay có GOP dài; nếu đòi mà không có clip thì chặn không cần thiết.
   Độ tin cậy: trung bình (test tổng hợp có keyframe 1 s và nguồn lệch tới 0,5 s đã bắt được lỗi cũ theo báo cáo T-065, nhưng chưa thử GOP dài thật).
