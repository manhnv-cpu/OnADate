# T-065 — Sửa lệch audio khi export (F1: `aresample` thay `adelay`) + guard `audio.m4a`

Ngày 2026-12-07 · fullstack-developer · owner duyệt F1 (2026-12-07) · nguồn: `reports/debugger-261207-t065-audio-export-offset.md`.
Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t065-fix/` (log, bản copy mutant, `mutants.py`).

## Summary
- Report: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261207-t065-audio-offset-fix.md`
- Phase: T-065 · Plan: `plans/20261111-2311-video-editor-mvp` · Status: completed
- Tasks: (1) 3 test đỏ trước: done · (2) fix F1: done · (3) guard `audio.m4a`: done · (4) mutant: done (6/6 đỏ) · (5) gate: done (trừ `gate:release`, tester chạy)
- Files changed: xem khối "Đã thay đổi" · trong OWNED: yes
- Typecheck: `npm run typecheck` rc 0 · Tests: unit rc 0 (214 file, 1771 pass) · integration rc 0 (34 file, 193 pass, 1 skip) · golden rc 0 (18 pass) · Lint: `npm run lint` rc 0
- RED evidence: integration kẻ lệch `7.2116…` giây (1 clip) và `0.9787…` giây (2 clip) so với ngưỡng 0.0333 → xanh sau fix
- Contract: `FILTER_OPTION_SCHEMA.aresample = { osr, async: ['1'], first_pts: 'number' }`; `adelay` gỡ khỏi schema. IPC contract v4 KHÔNG đổi (chỉ thêm giá trị `details.reason = 'audio-offset'`, chuỗi tự do)
- Rulings: 4 (cuối báo cáo)
- Needs outside OWNED: sửa tài liệu `docs/API_CONTRACT.md:162` (diff đề xuất bên dưới)
- Unblocks: gate release P13 (tester), gỡ R10 của 11b (đã có cấu hình 255..675 @217 trong suite)
- Deferred / known gaps: guard chạy sau khi mọi segment video đã encode (xem câu hỏi 1)

## Đã thay đổi
Tất cả trong OWNED. Không có git nên không có diff/status; danh sách từ `find -mmin` + tự ghi.

Nguồn (4):
- `src/shared/export-compiler/audio-chain.ts` — `adelay=delays=<ms>` thay bằng `aresample=async=1:first_pts=-N` (N = `round(startUs·48000/1e6)` mẫu), đặt SAU gain/fade của clip; N = 0 thì không chèn filter. Thêm `asetpts=expr=PTS-STARTPTS` ngay sau `amix`, trước `apad,atrim`. 44 dòng.
- `src/shared/export-compiler/filter-option-schema.ts` — `aresample: { osr: 'number', async: ['1'], first_pts: 'number' }` (chỉ dùng kind có sẵn: `number`, enum); gỡ dòng `adelay` (không còn dùng). 41 dòng.
- `src/main/export/export-audio-guard.ts` (MỚI, 53 dòng) — `probeAudioPass` (ffprobe `a:0` `start_time,duration` qua `runProcess` + `buildInputArgs`, theo spawn policy) và `guardAudioPass(audio, {frameUs, probe?})`. Dung sai = 1 khung của project + 21 334 µs (AAC priming 1024 mẫu). Sai / probe không đọc được thì ném `JobResultError(FFMPEG_EXIT_NONZERO, reason 'audio-offset')`, log chỉ số (`expectedUs`, `startUs`, `durationUs`), không đường dẫn.
- `src/main/export/export-service.ts` — gọi `guardAudioPass(plan.audio, …)` ở đầu `onSuccess`, trước `finalizeExportOutput`. Chọn chỗ này vì `finalizeSuccess` chạy trước `cleanup`, nên `audio.m4a` còn trên đĩa. Thêm dep tuỳ chọn `probeAudio` (chỉ cho test; mặc định ffprobe thật nên harness integration dùng guard thật). 156 dòng.
- Không sửa `export-job-spec.ts`, `export-ipc.ts`, `src/main/jobs/**`.

Test (7 file, 2 mới + 4 mới + 3 sửa):
- MỚI `tests/unit/shared/export-compiler/audio-chain-first-pts.test.ts` (81 dòng, 6 test, gồm `test_compileExport_audio_clip_at_nonzero_start_pads_with_sample_exact_first_pts`).
- MỚI `tests/unit/shared/export-compiler/validate-filter-script-aresample.test.ts` (24 dòng, 2 test: `aresample async/first_pts` chấp nhận, giá trị khác bị từ chối; `adelay` giờ là `filter-not-allowed`). Tách file riêng vì `validate-filter-script.test.ts` sẽ vượt 200 dòng (nay 199).
- MỚI `tests/integration/export/audio-offset-off-keyframe.test.ts` (66 dòng, 2 test: `test_export_audio_clip_trimmed_off_keyframe_at_nonzero_start_av_offset_le_1_frame`, `test_export_audio_two_clips_off_keyframe_each_keeps_its_timeline_position`).
- MỚI `tests/unit/main/export/export-audio-guard.test.ts` (93 dòng): pass, triệu chứng T-065, đuôi thiếu, cạnh dung sai ±1 µs, priming, probe null, không có audio pass, log chỉ số.
- MỚI `tests/unit/main/export/export-service-audio-guard.test.ts` (73 dòng): guard nối vào `onSuccess`, không publish khi sai, dung sai theo fps project (30 so với 60), không probe khi không có audio pass.
- SỬA `compile-export.test.ts` (chuỗi `adelay` thành `aresample…first_pts=-48000` + `asetpts` sau `amix`), `audio-gain-stage.test.ts` (clip đặt ở 1 s để chuỗi `afade…,aresample=async=1:first_pts=-48000`), `validate-filter-script.test.ts` (dòng 76 dùng `aresample…first_pts=-72000`).

Thay đổi ngoài ý muốn: chạy `test:golden` ghi lại thư mục sinh ra `golden-artifacts/` (đầu ra của chính gate, không phải sửa tay).

## Đã kiểm chứng
RED (cây thật, trước fix; log `red-unit.log`, `red-int.log`, `red-guard.log`):
- Unit: `Tests 11 failed | 93 passed (104)`, ví dụ `AssertionError: expected '[0:a]asetpts=expr=PTS-STARTPTS,aresam…' to contain 'aresample=async=1:first_pts=-347200'`.
- Integration: `AssertionError: expected 7.2116659999999975 to be less than or equal to 0.03333333333333333` (1 clip), `expected 0.9786669999999997 …` (2 clip). Khớp 7,21 s của debugger.
- Guard: `Cannot find module '…/export-audio-guard'` và `expected "vi.fn()" to be called 1 times, but got 0 times`.
- Sau fix: unit 104/104, integration 2/2.
- Một test của tôi sai tiền đề (start 21 µs): lưới khung làm tròn start về khung nên không có "0,48 mẫu". Đổi thành `test_compileExport_audio_start_one_frame_in_rounds_to_whole_samples` (frame 1 = 33 333 µs = 1600 mẫu, `adelay` cũ làm tròn 33 ms = 1584 mẫu). Đây là sửa test sai, không nới lỏng.

Gate (cây thật, sau cùng):
| Lệnh | rc | Kết quả |
|---|---|---|
| `npm run typecheck` | 0 | (lần đầu rc 2 do `src/main/update/update-ipc.ts` của agent khác đang sửa dở, không phải file của tôi; chạy lại rc 0) |
| `npm run lint` | 0 | sạch |
| `npm run test:unit` | 0 | 214 file, 1771 pass |
| `npm run test:integration` lần 1 | 1 | 1 failed, 192 passed, 1 skipped: `import.test.ts:144 test_proxy_vfr_5min_av_offset_le_1_frame` (hết giờ 110 s, flaky đã biết) |
| `npx vitest run --project integration tests/integration/media/import.test.ts` | 0 | 7/7 pass (chạy riêng) |
| `npm run test:integration` lần 2 (đủ bộ) | 0 | 34 file, 193 pass, 1 skip |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 pass |
| `npm run test:scripts` (thêm) | 0 | 130 pass |
- Type-safety scan trên file đổi: chỉ có 1 HIGH có sẵn (`apad: {}` trong schema, đã có từ trước) và `as` cast có sẵn ở `export-service.ts`. Không thêm `any`/`@ts-ignore`.
- Các bộ có sẵn `av-sync.test.ts` (VFR 5 phút), `detach-av-sync.test.ts` (150 @217, tách audio) và golden vẫn xanh.

Mutant (bản copy `scratchpad/t065-fix/copy`, `node_modules` symlink; gồm unit 7 file + integration 2 test; log `mut-*.log`):
| Mutant | Unit | Integration | Test đỏ chính |
|---|---|---|---|
| M0 không đột biến (đối chứng) | rc 0, 124 pass | rc 0, 2 pass | — |
| M1 trả về `adelay` (cả schema) | rc 1, 7 fail | rc 1, 2 fail | `…pads_with_sample_exact_first_pts`, `adelay_no_longer_allowed…` |
| M2 `first_pts` đổi dấu (`+N`) | rc 1, 6 fail | rc 1, 2 fail | `…first_pts…`, 2 test integration |
| M3 bỏ `asetpts` sau `amix` | rc 1, 2 fail | rc 1, 2 fail | `…amix_output_is_rebased_to_pts_zero…` |
| M4 dung sai guard = 0 | rc 1, 5 fail | rc 0 (xem ghi chú) | `guardAudioPass_AAC…`, `…exactly…`, `…uses_one_frame_of_the_project_fps…` |
| M5 bỏ kiểm tra của guard (`onTime \|\| true`) | rc 1, 9 fail | rc 0 | `…the_T065_symptom…`, `…ends_early_fails`, `…unreadable_probe_fails_closed` |
| M6 service không gọi guard | rc 1, 3 fail | rc 0 | 3 test `exportService_onSuccess_*` |
- M4 integration xanh vì `audio.m4a` thật có duration đúng từng µs (21,233333 s = 21 233 333 µs), nên dung sai 0 chưa làm export thật hỏng; unit bắt nó nhờ ca priming/cạnh.
- Bằng chứng cây thật không bị đụng: mutant chỉ sửa trong `…/t065-fix/copy`. Sau đó `rg` cây thật không còn dấu mutant (`onTime || true`, `tolerance = 0`, `adelay` ngoài chú thích), và 4 file nguồn đã `cmp` giống bản copy đã khôi phục. Hash toàn cây (`real-hash-before/after.txt`) KHÁC nhau, nhưng do tôi sửa test sau mốc "before" và agent khác sửa `src/main/update/update-ipc.ts` lúc 21:39; không dùng làm bằng chứng.

Fix đúng triệu chứng gốc: ca 255..675 @217 nay audio dài bằng video ± 1 khung và `events = 2`, `maxAbsOffsetFrames ≤ 1` (test integration xanh).

## Chưa kiểm chứng
- `gate:release` (theo yêu cầu, tester chạy).
- Nguồn chỉ có audio (mp3/m4a/wav), file camera thật `~/BETO-media/real-clips`, GOP khác 1 s: không thử. Chỉ có fixture beepflash (keyframe mỗi 1 s) và VFR 5 phút có sẵn.
- Ngưỡng "2048 mẫu sau keyframe" của debugger chỉ là quan sát thực nghiệm; nay không còn phụ thuộc vì không còn `adelay`.
- `async=1` bù gián đoạn pts > 0,1 s giữa clip: chỉ phủ bằng test hiện có, không có ca gián đoạn riêng.
- Trễ nhỏ hơn 1 ms không được bù (`min_comp` mặc định); lưới khung làm start luôn là bội của khung nên ≥ 33 ms, không ảnh hưởng thực tế.
- Preview (không dùng FFmpeg) không đổi; không chạy Electron cho ticket này ngoài golden.
- Review của security-auditor cho mục schema `aresample` (PROJECT_STATUS yêu cầu): chưa có, cần bên review.

## Còn lại
- docs-manager cập nhật `docs/API_CONTRACT.md:162` (diff đề xuất, ngoài OWNED):
  `…\`details.reason = 'segment-frame-count'\` khi một đoạn video …` thêm một mệnh đề: `; và \`details.reason = 'audio-offset'\` khi \`audio.m4a\` của lượt export bắt đầu lệch 0 hoặc dài khác timeline quá 1 khung + 21 ms (\`src/main/export/export-audio-guard.ts\`, kiểm trong \`onSuccess\`; payload không có số hay đường dẫn)`. Tương tự thêm 1 dòng vào `docs/TECHNICAL_DESIGN.md` gần dòng 99.
- Đưa T-065 sang Done trong `progress.md` (project-manager). Tôi không sửa phase/plan/PROJECT_STATUS.
- `scripts/ffmpeg/configure-flags.txt` vẫn bật `adelay` (và `check-ffmpeg-filter-allow-list.test.mjs` liệt kê nó): giữ nguyên, bỏ khỏi build đòi build lại ffmpeg.
- Chạy `gate:release` (tester).

## Rulings
- Ruling: N = 0 thì không chèn filter nào (không `first_pts=0`) · because clip ở khung 0 không có đoạn đệm nên không dính lỗi, giữ chuỗi cũ nhất có thể; test `…at_timeline_start_has_no_leading_gap_filter` · cost if wrong: nếu sau này cần `async=1` cho clip ở 0 thì thêm một nhánh.
- Ruling: guard nằm trong `onSuccess` của `export-service.ts` (đọc `audio.m4a` sau mux, trước publish), không phải một bước giữa audio và video · because chỉ được sửa `src/main/export/**`; `run-job-steps.ts`/`job-types.ts` (có sẵn cơ chế `verifyFrames`) nằm ngoài OWNED, và `audio.m4a` còn trên đĩa lúc `onSuccess` (`job-finalize.ts` chạy trước `cleanup` của `job-runner.ts`) · cost if wrong: lỗi báo muộn, sau khi các segment video đã encode xong (xem câu hỏi 1).
- Ruling: tên reason mới `audio-offset` dưới code có sẵn `FFMPEG_EXIT_NONZERO`, probe không đọc được cũng thành lỗi này (fail closed) · because cùng cách `segment-frame-count`; `details.reason` là chuỗi tự do nên IPC contract v4 không đổi (không có union nào bị mở rộng) · cost if wrong: renderer có map reason cố định thì cần thêm chuỗi (đã `rg`: không có chỗ nào ở renderer đọc `segment-frame-count`).
- Ruling: gỡ `adelay` khỏi `FILTER_OPTION_SCHEMA` · because không còn dùng; để lại là mở rộng bề mặt tấn công không cần thiết (rule S-01); `filter-policy.test.ts` vẫn xanh · cost if wrong: một chỗ khác muốn dùng `adelay` phải thêm lại cùng test.

## Câu hỏi còn mở
1. Có làm guard chạy NGAY sau bước audio (bước đầu của job) để fail sớm, thay vì sau mux?
   Khuyến nghị: để sau, chỉ làm khi thấy cần. Hiện lỗi báo sau khi toàn bộ segment video đã encode (có thể vài phút với 60 phút); sửa đúng chỗ cần thêm `verifyAudio` vào `JobStep` + `run-job-steps.ts` (ngoài OWNED, giống `verifyFrames`). Guard hiện chỉ là lưới an toàn; lỗi gốc đã sửa nên hiếm khi kích hoạt.
   Hệ quả nếu chọn sai: không làm mà guard kích hoạt thật thì người dùng chờ hết export mới thấy lỗi; làm ngay thì chạm vào module jobs đang dùng chung và cần review thêm.
   Độ tin cậy: trung bình.
2. Có cần security-auditor review mục `aresample` mới trước khi đóng T-065 không (PROJECT_STATUS đã yêu cầu)?
   Khuyến nghị: có, nhẹ. Chỉ thêm 2 option dạng số/enum vào danh sách đóng (`async` chỉ `1`, `first_pts` theo regex NUMBER, không kind mới), và gỡ `adelay`; có test hostile `async=2`, `first_pts=n`, `first_pts=-1e3`, `min_comp`.
   Hệ quả nếu chọn sai: bỏ qua review thì quy trình S-01 (đòi review khi mở rộng schema) bị thủng; review sẽ không chặn việc đóng ticket nếu chỉ là xác nhận.
   Độ tin cậy: cao.
3. Có thử lại trên file camera thật (GOP > 1 s, VFR, nguồn chỉ audio) trước release không?
   Khuyến nghị: có, một ca trước gate P13: trim lệch keyframe đặt ở > 0 trên một clip trong `~/BETO-media/real-clips`, đo bằng `tests/support/av-sync.ts`. Fixture hiện tại chỉ có keyframe mỗi 1 s.
   Hệ quả nếu chọn sai: nếu có nguồn mà `aresample first_pts` cư xử khác (ví dụ pts audio gián đoạn) thì lỗi lệch vẫn ra mà test xanh; guard sẽ bắt thành lỗi export thay vì file sai.
   Độ tin cậy: trung bình.

## Fix round 1 (2026-12-08)

Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/t065-fix1/` (logs, `copy/`, `mutants.py`, `own-hash.sh`, `final-hash-*.txt`). Input: spike A3, security S-01..S-04, review H-1 + L-1..L-5. All files in OWNED.

### Summary
- Status: completed. F1 (`aresample=async=1:first_pts=-N`) replaced by the A3 chain per clip: `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB`, after gain/fade; nothing after `amix` changed. N = 0 adds nothing.
- Tasks: A3 chain: done · S-01 (RAM): done · S-02 (drop/clamp/refuse): done · S-03 (`osr` enum): done · S-04 (hostile rows): done · L-1: done · L-2: done · L-3: done · L-4: done · L-5: done.
- Contract: `FilterOptionKind` gains `'adelay-samples'` = `/^[1-9]\d{0,8}S$/` (`validate-filter-script.ts`); schema `adelay: { delays: 'adelay-samples', all: ['1'] }`, `asetpts: { expr: ['PTS-STARTPTS','N/SR/TB'] }`, `aresample: { osr: ['48000'] }` (`async`/`first_pts` gone). New `MAX_AUDIO_GAP_SAMPLES = 172_800_000` (`export-limits.ts`). `buildAudioPass` now returns `Result<ExportPass | null>`. IPC v4 unchanged (new free-string reasons `audio-gap-too-long`, `audio-probe-failed`). Fail-closed `never` tail of the validator intact.

### Source changes (4 + guard/service)
- `audio-chain.ts` (A3; S-02: clip with `startUs >= totalUs` dropped, `-t` clamped to `totalUs - startUs`, gap above 172 800 000 samples refused `audio-gap-too-long`); `filter-option-schema.ts`; `validate-filter-script.ts`; `export-limits.ts`; `compile-export.ts` (propagates the refusal).
- `export-audio-guard.ts`: probe failure now throws reason `audio-probe-failed` with its own log line (L-4); optional `jobId` in the log (L-3). `export-service.ts`: passes the job id (`started.jobId`, set right after enqueue; `onSuccess` runs after the steps).

### Tests
- Renamed (mv, no rm): `audio-chain-first-pts.test.ts` -> `audio-chain-leading-gap.test.ts`; `validate-filter-script-aresample.test.ts` -> `validate-filter-script-audio-gap.test.ts` (adelay-samples accepted rows, 23 hostile rows incl. `0S -1S 1s 1 1S|2S 1S\:x 1e3S １S 1234567890S 01S "1S " "'1S'"`, asetpts/aresample/all rows, kind-user check).
- New: `audio-chain-timeline-end.test.ts` (S-02, 6 tests), `validate-filter-script-lutyuv.test.ts` (split out of `validate-filter-script.test.ts`, 199 -> 119 lines; L-2), `tests/integration/export/audio-pass-render.ts` (helper: runs ONLY the compiled audio pass in real ffmpeg; PCM slice / peak RSS via `ps`), `audio-offset-long-timeline.test.ts` (`test_export_audio_clip_at_50_min_starts_on_its_exact_sample`; plus gain -6 dB + fade-in at 10 s reads bit-identical to the same clip at 0, gap digital silence: L-5), `audio-pass-memory.test.ts` (`test_export_audio_eight_clips_spread_over_8_min_peak_rss_below_100mb`).
- Updated: `compile-export`, `audio-gain-stage`, `validate-filter-script` graph strings; `export-audio-guard.test.ts` (L-1: `for` loops with real names, AAA comments; probe-failed reason + log + jobId tests); `export-service-audio-guard.test.ts` (jobId in log).
- Max file size 186 lines.

### RED -> GREEN
- Unit RED (before src edit, `red-unit.log`): `Tests 27 failed | 337 passed (364)`, e.g. `expected '[0:a]asetpts=…' to contain 'adelay=delays=347200S:all=1,asetpts=e…'`; S-02 `expected { inputs: [...] } to be null`; `expected { ok: true } to match { ok: false }`. After: 364/364.
- Integration RED: the new integration tests were first run after the src change (the helper needs the new `audioPassOf`), so RED is shown on the F1-restored mutant copy: 50 min test `expected 5824 to be 4800` (first sound 1 024 samples late), RSS test `expected 1142.125 to be less than 100` (1074-1410 MB over 4 runs). GREEN on A3: RSS 26.1 MB (8 clips), 50 min exact sample.
- Finding: the 50 min test only goes RED on F1 when the clip's first sound is at its first sample (source 10.0 s = beep at clip start). With the beep 0.5 s into the clip (my first draft) F1 gave diff 0 at 40..55 min (stderr still `Failed to compensate for timestamp delta`): F1 damages the first ~1 024 samples of the clip, not the whole clip. I dropped a "gap silent at 2^27" test because it was green on F1 too (no proof value).

### Mutants (scratch copy, real tree untouched)
Real-tree sha256 over all 81 OWNED files, before and after the final mutant batch: both `cda4a10d9579c33a9efdacf74fa53fba77e5fd058101bd9b320e69e19520392a`, `diff` empty (`final-hash-before/after.txt`). 22 mutants (19 unit runs, 3 integration runs; gap-before-gain ran in both), 0 survivors:
- F1 back: unit 9 fail; integration 2 fail (above). `S`->ms: unit 27 fail; integration `expected 4784 to be 4800` (16 samples). Drop `asetpts` after `adelay`: unit 6 fail; integration 3 fail (export fails the audio guard: sound 7.2 s of 21.2 s). Gap filters before gain/fade: unit 3 fail, integration 1 fail.
- S-02: drop+clamp removed 4 fail · only the drop 3 · only the clamp 1 · no gap limit 1 · `>=` to `>` 1.
- Regex widened: `S?` 1 · `^\d{1,9}S$` (0S/01S) 2 · 10 digits 1 · unanchored 7 · `[Ss]` 1. Schema: `all` accepts 0 · asetpts extra literal · `osr: number`: 1 each. Guard: probe-failed reason reverted 1 · no jobId 2.

### Verification (cwd `src/OnADate`, after the last edit)
| Command | rc | Result |
|---|---|---|
| `npm run typecheck` | 0 | clean |
| `npm run lint` | 0 | clean (an earlier `prefer-const` on `jobId` was fixed) |
| `npm run test:unit` | 0 | 219 files, 1831 passed |
| `npx vitest run --project integration tests/integration/export` | 0 | 15 files, 73 passed, 1 skipped |
| `npm run test:integration` run 1 | 1 | 1 failed: `import.test.ts test_proxy_vfr_5min_av_offset_le_1_frame` (`jobs did not finish in time: proxy 72%`, the known 110 s flake); same file alone rc 0, 7/7 |
| `npm run test:integration` run 2 (full) | 0 | 36 files, 196 passed, 1 skipped |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` | 0 | 18 passed (2.9 m) |
| `npm run gate:release` (last) | 0 | build ok, `no test hooks in …/out` |
- Type-safety scan of 19 changed files: 11 HIGH + 4 low, all pre-existing patterns (`data: {}` in `toEqual`, `apad: {}`, `as` casts in `export-service.ts`/tests); no new `any`, `@ts-ignore` or `as unknown as`.
- Not run: nothing from the brief. Not covered: real camera files (GOP > 1 s), audio-only sources, 32 x 59 min (kept out of scope as in the spike).

### Rulings
- Ruling: the fade-out/gain stage keeps the clip's FULL grid duration while `-t` is clamped to the timeline end · because the fade belongs to the clip's own end, which lies past the cut; clamping both would move the fade into the audible part · cost if wrong: a clip cut by the end of the picture would fade earlier than the user set; test `…running_past_the_end_is_cut_at_the_end_and_keeps_its_gap` pins it.
- Ruling: all audio clips dropped by S-02 give `audio: null` (no audio pass, no audio in the mux) · because "no audible clip has no audio pass" is the existing rule · cost if wrong: a project whose only sound is past the picture exports silent (it was cut by `atrim` anyway).
- Ruling: refusal reason `audio-gap-too-long` (VALIDATION_ERROR) checked after the drop, so only audible gaps count · because a dropped clip has no gap · cost if wrong: none for valid projects (the 60 min cap already makes this unreachable through the UI).
- Ruling: L-3 solved with a `jobId` taken from `started.jobId` (set after enqueue) instead of changing `onSuccess(…)` in `src/main/jobs/**` · because jobs are outside OWNED · cost if wrong: if a runner ever runs `onSuccess` before `enqueue` returns, the log has no jobId (still a valid log).
- Ruling: the RSS test samples `ps` every 20 ms (portable) instead of `/usr/bin/time -l` · because CI platform is not fixed · cost if wrong: a short spike between samples is missed; the limit (100 MB) is 4x the measured 26 MB and F1 held 1.1 GB for the whole run.

### Needs outside OWNED
- `docs/TECHNICAL_DESIGN.md:110`: replace `adelay theo timelineStartUs` by `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB (N = mẫu 48 kHz của timelineStartUs; clip bắt đầu từ cuối timeline bị bỏ, vượt cuối bị cắt, N > 172 800 000 bị từ chối audio-gap-too-long)`.
- `docs/API_CONTRACT.md:162`: add reasons `audio-gap-too-long` (compile) and `audio-probe-failed` (guard, ffprobe unreadable) next to `audio-offset`.
- `scripts/ffmpeg/configure-flags.txt:75` still enables `adelay`: now required, no change needed.

### Unresolved questions
1. Should `checkProjectConstraints` (outside OWNED) also reject any clip END above 60 min, so S-02 is closed at load as well as at compile?
   - Khuyến nghị: not now; compile-time drop/clamp is enough and does not reject saved projects.
   - Hệ quả nếu chọn sai: if never done, odd stored data stays but is harmless; if done, old projects with a stray far clip fail to open.
   - Độ tin cậy: cao.
2. Run one real-camera case (GOP > 1 s, VFR, audio-only source) through the audio pass before release?
   - Khuyến nghị: yes, in tester run #2 (read-only `~/BETO-media/real-clips`), using `audio-pass-render.ts`.
   - Hệ quả nếu chọn sai: a source with discontinuous audio pts could behave differently (A3 no longer has `async=1` gap compensation); the guard would fail the export instead of shipping a wrong file.
   - Độ tin cậy: trung bình.
