## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261207-t062-phase-11b.md
- Phase: phase-11b-detach-audio-command-inspector-av-sync · Plan: plans/20261111-2311-video-editor-mvp · Status: completed cho phần 11b (1 test unit ngoài phạm vi đang đỏ do 12b, xem "Chưa kiểm chứng")
- Tasks: 1 lệnh: done · 2 không phát đôi: done · 3 AV sync AC-024: done · 4 action: done · 5 nút + e2e: done · 6 cổng: done (trừ 1 test unit của 12b)
- D1 (owner, khoá track): done, có test unit + mutant.
- Tất cả file nằm trong OWNED: yes (không có git nên đối chiếu bằng `shasum` 21 file của audio, trước và sau mọi lần chạy mutant: giống hệt).

Mốc thời gian: 2026-12-07, Node v24.15.0.

---

## 1. Đã thay đổi

Tạo (đều trong OWNED):
| File | Dòng |
|---|---|
| `src/renderer/features/audio/detach-audio-command.ts` | 62 |
| `src/renderer/features/audio/detach-audio-actions.ts` | 23 |
| `tests/unit/renderer/audio/detach-audio-command.test.ts` | 197 |
| `tests/unit/renderer/audio/detach-audio-effects.test.ts` | 64 |
| `tests/unit/renderer/audio/detach-audio-actions.test.ts` | 77 |
| `tests/integration/audio/detach-av-sync.test.ts` | 52 |
| `tests/e2e/audio/detach.spec.ts` | 67 |

Sửa (file của 11a, đúng danh sách):
- `src/renderer/features/audio/AudioInspector.tsx` (45 dòng): thêm nút `audio-detach`, hiện khi `canDetachAudio`.
- `src/renderer/features/audio/locales/vi.json`, `en.json`: thêm `audio.detach`, `audio.notice.locked`.

Không chạm: `features/timeline/**` (chỉ import `addTrackCommand`), `audio-actions.ts`, `audio-commands.ts`, `frame-plan.ts`, `timeline-index.ts`, `src/shared/**`, `src/main/**`, `docs/**`, file plan/phase, `package.json`. Không dependency mới, IPC giữ v4, `DEFAULT_MIN_SSIM` không đụng. Không `rm`, không git, không đụng pid bị cấm.

Hành vi:
- `detachAudioCommand(id)`: một `EditCommand`. Tạo clip audio cùng `assetId`, `timelineStartUs`, `sourceInUs/OutUs`; chép `gainDb`, `fadeInUs`, `fadeOutUs`; `detachedFromClipId = id`; `audioEnabled: true`; `effects: []`. Clip video đặt `audioEnabled = false`. Track đích: audio đầu tiên theo `order`, không khoá, không có clip chồng [start, end) (chạm mép không tính là chồng). Không có ⇒ `addTrackCommand('audio').run(d)` trong cùng `run` (một bước undo).
- Từ chối bằng ném lỗi (store giữ nguyên project, cùng tham chiếu): không tìm thấy clip, không ở track video, track video bị khoá (D1), `audioEnabled = false`, asset `hasAudio = false`.
- `canDetachAudio(p, id)`: clip trên track video không khoá, `audioEnabled`, `hasAudio`.
- `detachSelectedClipAudio()`: track khoá ⇒ notice `audio.notice.locked`, không chạy lệnh. Còn lại đi qua `applyAudioEdit` của 11a (notice `audio.notice.rejected` khi lỗi, xoá notice audio cũ khi xong). Thành công ⇒ chọn clip audio mới.

Contract: chữ ký đúng như phase (`canDetachAudio`, `detachAudioCommand`, `detachSelectedClipAudio`). Không thêm export ngoài phase.

## 2. Đã kiểm chứng

### Cổng (chạy sau sửa cuối cùng, cây có code dở của 12b)
| Lệnh | rc | Kết quả |
|---|---|---|
| `npm run typecheck` | 0 | |
| `npm run lint` | 0 | |
| `npm run test:unit` | **1** | 203 file pass, 1 file fail; 1701 passed, 1 failed. Test đỏ là của 12b, xem "Chưa kiểm chứng" |
| `npm run test:unit -- tests/unit/renderer/audio` (chạy riêng thư mục audio) | 0 | 6 file, 43 passed (có 19 test mới của 11b: 12 + 3 + 4) |
| `npm run test:integration -- tests/integration/audio` | 0 | 4 file, 12 passed (1 test mới: AC-024) |
| `npm run e2e:locked -- tests/e2e/audio tests/e2e/text/toolbar-layout.spec.ts` | 0 | 7 passed (2 test mới) |
| quét type-safety 8 file đổi/mới | 0 | 0 phát hiện |
| `npm run gate:release` (chạy cuối cùng) | 0 | `no test hooks in .../out` |

Ghi chú: lần chạy `typecheck` đầu tiên (22:07) rc 2 với 9 lỗi, toàn bộ ở `tests/unit/shared/export-compiler/transition-stage.test.ts` (12b đang sửa). Không có lỗi ở file audio. Chạy lại sau khi 12b ổn: rc 0. Cùng lúc, 2 test compile trong `detach-audio-effects.test.ts` đỏ tạm (`atClipStart` undefined trong `transition-stage.ts`), cũng hết sau đó.

### RED → GREEN
| Bước | Test | RED | GREEN |
|---|---|---|---|
| 1 lệnh | `detach-audio-command.test.ts` | rc 1: `Cannot find module .../detach-audio-command`, "no tests" | rc 0, 13 passed (sau đó gộp còn 12) |
| 2 không phát đôi | `detach-audio-effects.test.ts` | xanh ngay (luật có sẵn, đúng như phase). Kiểm âm tính: mutant M16 | rc 0, 3 passed |
| 3 AC-024 | `detach-av-sync.test.ts` | xanh ngay. Kiểm âm tính: M17, M18 | rc 0, 1 passed (9,9 s) |
| 4 action | `detach-audio-actions.test.ts` | rc 1: `Cannot find module .../detach-audio-actions` | rc 0, 4 passed |
| 5 nút + e2e | `detach.spec.ts` | xanh ngay (tôi viết nút trước spec). Kiểm âm tính: M19, M20 | 2 passed |

Trung thực: bước 2, 3, 5 không có RED thật trước code (code đã có từ bước trước, đúng thiết kế phase). RED của chúng là mutant bên dưới. Bước 1 và 4 đỏ thật trước code.

### Bảng mutant
Cách làm: `rsync` repo sang `.../scratchpad/11b/mut/repo` (symlink `node_modules`, `vendor`), mỗi mutant sửa 1 file bằng `perl` trên bản sao, chạy, khôi phục từ cây thật. Script: `.../scratchpad/11b/run-mutant.sh`, `run-mutant-e2e.sh`; đầu ra từng lần: `.../scratchpad/11b/mut/out-<nhãn>.txt`. Chứng minh cây thật không đổi: `shasum -a 256` của 21 file (src audio, locales, test unit/integration/e2e audio) trước và sau tất cả mutant: `diff` rỗng, "21 OK". Baseline bản sao xanh trước mỗi nhóm.

| # | Mutant (trên bản sao) | Kết quả | Test đỏ |
|---|---|---|---|
| M1 (D1) | command: bỏ kiểm `source.locked` | đỏ 1/16 | `test_detachAudio_locked_video_track_rejected_project_unchanged` |
| M2 (D1) | command: track audio khoá được làm đích (bỏ `!t.locked`) | đỏ 2/16 | `..._locked_audio_track_never_receives_the_clip_and_stays_as_it_was`, `..._picks_first_free_unlocked_audio_track_by_order` |
| M3 (D1) | action: bỏ kiểm khoá + notice | đỏ 1/16 | `test_detachSelectedClipAudio_locked_video_track_sets_notice_project_unchanged` |
| M13 (D1) | `canDetachAudio` bỏ `!track.locked` | đỏ 1/16 | `test_canDetachAudio_false_for_audio_track_clip_and_locked_video_track` |
| M20 (D1, e2e) | như M13, chạy e2e | đỏ 1/2 | `test_inspector_detach_audio_locked_video_track_offers_no_button_project_unchanged` |
| M5 | chạm mép tính là chồng (`>` → `>=`) | đỏ 1/16 | `..._adjacent_clip_on_audio_track_is_not_an_overlap` |
| M6 | bỏ kiểm `hasAudio` | đỏ 2/16 | command + action ca "asset without audio" |
| M7 | bỏ kiểm đã tách | đỏ 1/16 | `..._already_detached_rejected_project_unchanged` |
| M8 | không chép `gainDb` | đỏ 1/16 | `..._copies_gain_and_fades_...` |
| M9 | không chép `fadeOutUs` | đỏ 1/16 | như M8 |
| M10 | bỏ sắp theo `order` | đỏ 1/16 | `..._picks_first_free_unlocked_audio_track_by_order` |
| M11 | bỏ kiểm "chỉ track video" | đỏ 1/16 | `..._clip_on_audio_track_or_unknown_clip_rejected_...` |
| M12 | không tạo track mới | đỏ 2/16 | `..._no_free_audio_track_creates_one_in_same_undo_step`, ca track khoá |
| M14 | action không chọn clip mới | đỏ 1/16 | `..._selects_new_audio_clip` |
| M15 | bỏ `clip.audioEnabled = false` | đỏ 3/16 | tạo clip, đã tách, chọn clip mới |
| M16 | như M15, test effects | đỏ 2/3 | `wantedClips_after_detach_...`, `compileExport_after_detach_audio_pass_has_one_input...` (ca đối chứng "before detach" vẫn xanh) |
| M17 | như M15, integration | đỏ 1/1 | `expected 6 to be less than or equal to 0.5` (phát đôi = +6 dB) |
| M18 | clip audio bắt đầu trễ 100 ms | đỏ 1/1 | `expected 3 to be less than or equal to 1` (3 khung) |
| M19 | bỏ nút khỏi inspector | đỏ 1/2 | `test_inspector_detach_audio_creates_linked_audio_clip_and_undo_restores` (30,5 s chờ nút) |

Không có mutant sống.

Số đo AC-024 (export thật, `beepflash-1080p30-30s.mp4`): xuất thành công, `nb_frames = 900`, có stream audio, `events = 3`, `maxAbsOffsetFrames ≤ 1`, `|mean_detached − mean_attached| ≤ 0,5 dB`. Test không in giá trị chính xác của hai số cuối, chỉ assert ngưỡng.

## 3. Chưa kiểm chứng
- **`npm run test:unit` rc 1 vì file của 12b.** Test: `tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts > test_delete_clip_referenced_by_transition_rejected_VALIDATION_ERROR`. Nguyên nhân: `timeline-commands.ts:119` (sửa lúc 22:10 bởi 12b) nay tự xoá transition khi xoá clip, nên xoá thành công thay vì bị từ chối. Chính comment trong test ghi "P12 adds the transition clean-up on delete". 11b không sửa file nào liên quan. Cần 12b cập nhật test đó. Tôi không sửa (ngoài OWNED). Chạy lại 2 lần cách nhau vài phút: vẫn đỏ, 1 test.
- Không nghe thử preview thật: chỉ chứng minh bằng `wantedClips` (clip video `audible: false`, clip audio `audible: true`, đúng 1 clip audible). Không đo âm thanh phát ra.
- Pool preview tạo thêm 1 `<video>` cho cùng proxy sau khi tách (phase đã chấp nhận): không đo perf (AC-015 ở P14).
- Timeline vẽ clip asset video trên track audio: có thể là thumbnail thay vì waveform. Không mở xem bằng mắt (e2e chỉ đọc state).
- Nút "Tách audio" cho track khoá bị ẩn (xem Ruling R2), nên đường notice `audio.notice.locked` chỉ được test ở mức action (unit), không bấm được qua UI.
- Test 60 phút `BETO_LONG` của av-sync: vẫn skip như mọi lần.
- Không chạy golden/perf.
- Ngoài phạm vi: `test:integration` toàn bộ (chỉ chạy `tests/integration/audio` như phase yêu cầu).

## 4. Còn lại
- 12b sửa `timeline-commands-delete-tracks.test.ts` (test đỏ nêu trên) trước khi PM chạy cổng chung `test:unit`.
- PM: nâng 11b lên done sau khi cổng chung xanh; ghi giới hạn UI (thumbnail trên track audio) vào P14 nếu UX cần.
- Không có việc nào khác của 11b còn dở.

## Rulings
- R1: Track audio khoá **không bị từ chối mà bị bỏ qua khi chọn đích** (đi sang track tiếp theo, hoặc tạo track mới) · vì phase ghi sẵn "track audio đầu tiên theo `order`, không `locked`", nên đích không thể là track khoá; cách này cũng không chạm track khoá (ý định D1), có test + mutant M2 · hệ quả nếu sai: nếu owner muốn "từ chối khi track audio đầu tiên bị khoá", phải đổi 1 điều kiện trong `freeAudioTrack` + 1 test (xem Q1).
- R2: `canDetachAudio` trả false cho track video khoá (đúng chú thích phase) nên **nút ẩn** thay vì hiện rồi báo notice · vì phase nói "nút hiện khi `canDetachAudio`" · hệ quả nếu sai: người dùng không thấy lý do vì sao không có nút; đổi sang hiện nút + notice là sửa 1 dòng ở `AudioInspector.tsx`.
- R3: `detachSelectedClipAudio` dùng lại `applyAudioEdit` của 11a (notice `audio.notice.rejected`, xoá notice audio cũ) thay vì viết lại · vì DRY, không sửa `audio-actions.ts` (không nằm trong danh sách) · hệ quả nếu sai: không có.
- R4: Chọn clip mới bằng `clips.filter(detachedFromClipId === id).at(-1)` thay vì bắt id từ lệnh · vì lệnh tạo id trong `run` (như `addTrackCommand`), không có id biết trước · hệ quả nếu sai: nếu sau này có cách bật lại tiếng clip video rồi tách lần hai, vẫn chọn clip mới nhất; không rủi ro.
- R5: Track audio đích đang `muted` vẫn được chọn (phase không nói) · vì phase chỉ loại track khoá · hệ quả nếu sai: tách vào track mute thì im lặng; xem Q2.
- R6: Không tạo file test thứ 4: nén `detach-audio-command.test.ts` xuống 197 dòng (<200) bằng cách gộp ca `canDetachAudio true` vào ca tạo clip · vì file ngoài danh sách phase không được tạo · hệ quả nếu sai: không có.
- R7: e2e có thêm ca thứ 2 (track khoá không có nút, project không đổi) ngoài ca phase yêu cầu · vì D1 do owner thêm cần phủ cả ở UI · hệ quả nếu sai: không có.

## Needs outside OWNED
none. Còn một việc cho 12b (không phải của 11b): cập nhật test `timeline-commands-delete-tracks.test.ts` như mục "Chưa kiểm chứng".

## Unblocks
Cổng chung P11 (AC-022..AC-025 đủ), P14 (đo perf/UX nếu cần).

## Câu hỏi treo

1. Khi track audio đầu tiên (theo `order`) bị khoá, "Tách audio" nên bỏ qua nó (hiện tại, ruling R1) hay từ chối hẳn?
   Khuyến nghị: giữ bỏ qua. Track khoá không bị chạm, người dùng vẫn tách được, và khớp câu "không `locked`" của phase.
   Hệ quả nếu chọn sai: nếu owner muốn từ chối hẳn, người dùng sẽ thấy clip audio xuất hiện ở track mới thay vì bị chặn; sửa mất khoảng 0,5 giờ (đổi điều kiện + 2 test + mutant).
   Độ tin cậy: trung bình (lời owner "từ chối khi track đích bị khoá" có thể hiểu theo cả hai cách).

2. Track audio đích đang tắt tiếng (`muted`) có nên bị bỏ qua khi chọn đích không?
   Khuyến nghị: bỏ qua track mute, giống track khoá (để tiếng vừa tách không im lặng khó hiểu). Chưa làm vì phase im lặng; cần owner duyệt.
   Hệ quả nếu chọn sai: nếu không làm mà người dùng có track A1 mute, sau "Tách audio" sẽ không nghe thấy gì và không biết lý do; nếu làm mà không cần, sinh thêm track audio không cần thiết. Chi phí sửa thấp.
   Độ tin cậy: trung bình.

3. Nút "Tách audio" nên ẩn (hiện tại) hay hiện kèm notice khi track video bị khoá?
   Khuyến nghị: giữ ẩn cho MVP (đúng phase); nếu phản hồi người dùng cho thấy bối rối, đổi sang hiện nút + notice `audio.notice.locked` (action đã có sẵn).
   Hệ quả nếu chọn sai: người dùng khó hiểu vì sao không có nút; không mất dữ liệu.
   Độ tin cậy: trung bình.

4. Sau khi tách, dời hoặc cắt clip video không kéo clip audio theo (D6, đã duyệt Q3). Có cần ghi cảnh báo trong UI?
   Khuyến nghị: không, giữ MVP như D6.
   Hệ quả nếu chọn sai: tiếng lệch hình sau khi người dùng dời clip video; không mất dữ liệu, người dùng dời lại được.
   Độ tin cậy: cao.

---

## Fix round 1 (2026-12-07)

Phạm vi: Q2 đổi (track audio mute bị bỏ qua), M1 (AV-sync clip trim + lệch vị trí). Q1, Q3, Q4 giữ nguyên, L5 để T-064 (không đụng). Chỉ file 11b trong OWNED. Không git, không dependency mới, IPC v4 không đổi.
Scratchpad: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/11b-fix1/`.

### 1. Đã thay đổi
| File | Thay đổi | Dòng |
|---|---|---|
| `src/renderer/features/audio/detach-audio-command.ts` | `freeAudioTrack` thêm `&& !t.muted`; sửa 2 comment (đầu file + doc hàm) ghi "locked hoặc muted", dẫn quyết định Q2 | 62 |
| `tests/unit/renderer/audio/detach-audio-target-track.test.ts` (mới) | 3 ca: muted bị bỏ qua sang track kế; track mute duy nhất ⇒ tạo track mới + một bước undo; locked + muted + busy đều bị bỏ, track đủ điều kiện đầu tiên theo `order` thắng | 78 |
| `tests/integration/audio/detach-av-sync.test.ts` | `beepflashProject(place?)` nhận khoảng nguồn + vị trí (khung); thêm helper `signedOffsetsFrames`; thêm ca `test_export_detached_audio_trimmed_clip_at_nonzero_start_av_offset_le_1_frame` | 90 |

Hành vi mới: track audio đích phải không khoá, không mute, và không có clip chồng [start, end). Không có ⇒ tạo track mới trong cùng bước undo. Track bị bỏ qua không bị chạm.
Ca AV-sync mới: nguồn khung 150..650 (5..21,67 s, chứa beep + flash ở 10 s và 20 s), đặt ở khung 217 (7,2333 s) trên V1. Xuất cả bản chưa tách (tham chiếu) lẫn bản đã tách. Assert: export xong, có audio, `events = 2`, `maxAbsOffsetFrames <= 1`, và từng sự kiện lệch so với bản chưa tách <= 0,35 khung (có dấu).
Vì sao thêm so sánh có dấu: chỉ assert `<= 1` không bắt được mutant dời +1 khung (xem bảng MI1/MI3 ở lần chạy đầu: 0,7 và 0,6 vẫn xanh vì sai số nền ~0,4 khung). Đối chiếu với bản chưa tách cho chênh lệch nền đúng 0 (đo: `before == after`, `[-0.4, -0.1]`), dời 1 khung đo được 0,6 đến 0,9, một cửa sổ beep 10 ms = 0,3 khung.

Không đổi: `AudioInspector.tsx`, `detach-audio-actions.ts`, locale, e2e spec, `detach-audio-command.test.ts` (vẫn 197 dòng), mọi file ngoài OWNED.

### 2. Đã kiểm chứng
| Lệnh | rc | Kết quả |
|---|---|---|
| `npm run typecheck` | 0 | |
| `npm run lint` | 0 | không output |
| `npm run test:unit -- tests/unit/renderer/audio` | 0 | 7 file, 46 passed (43 cũ + 3 mới) |
| `npm run test:integration -- tests/integration/audio` | 0 | 4 file, 13 passed (12 cũ + 1 mới) |
| `npm run e2e:locked -- tests/e2e/audio` | 0 | 4 passed |
| quét type-safety 3 file đổi/mới | 0 | 0 phát hiện |
Không chạy `gate:release`, không chạy full suite (theo brief; tester chạy sau hai vòng sửa). Log: `g-unit.txt`, `g-integ.txt`, `g-e2e.txt`, `typecheck.txt`, `lint.txt`.

RED -> GREEN:
- Q2: `detach-audio-target-track.test.ts` trước khi sửa lệnh: rc 1, `Tests 3 failed (3)` (`expected '...0001' to be '...0002'`: clip lên track mute; `expected {...} to match object { kind: 'audio', name: 'A2' ...}`). Sau `&& !t.muted`: rc 0, 3 passed. RED thật.
- M1: ca mới xanh ngay (hành vi tách đã đúng, đúng như bước 3 của phase). RED của nó = bảng mutant dưới. Không có RED thật trước code, ghi trung thực.

Bảng mutant (bản sao `.../11b-fix1/mut/repo`, mỗi mutant sửa 1 file bằng `perl`, khôi phục từ cây thật; script `run-mutant.sh`, log `mut/out-<nhãn>.txt`; baseline bản sao xanh trước mỗi nhóm):
| # | Mutant | Kết quả | Chi tiết |
|---|---|---|---|
| MU1 (Q2) | bỏ `&& !t.muted` | đỏ 3/15 | cả 3 ca mới của `detach-audio-target-track.test.ts`; 12 ca cũ của `detach-audio-command.test.ts` vẫn xanh |
| MI1 (M1) | clip audio mới `timelineStartUs + 33_334` (+1 khung) | đỏ 1/2 | `expected 0.8999999999999808 to be less than or equal to 0.35` |
| MI2 (M1) | `timelineStartUs - 33_334` | đỏ 2/2 | ca mới: `1.29... <= 1`; ca 30 s cũ cũng đỏ (export bị từ chối) |
| MI3 (M1) | `sourceInUs + 33_334` | đỏ 1/2 | `expected 0.6000000000000405 to be less than or equal to 0.35` |
| MI4 (M1) | `sourceInUs - 33_334` | đỏ 2/2 | ca mới: `215.2 <= 1`; ca cũ đỏ (export bị từ chối) |
| MI5 (M1) | `sourceInUs: 0` (bỏ trim) | đỏ 1/2 | `expected 150.7 to be less than or equal to 1` |
Không có mutant sống ở bộ cuối. Lần chạy đầu (trước khi thêm so sánh có dấu): MI1 và MI3 sống (xanh 2/2). Đó là lý do thêm so sánh có dấu.
Chứng minh cây thật không bị mutant đụng: mutant chỉ chạy trên bản sao. `shasum -a 256 -c` 22 file audio (mốc `sha-start.txt`, chụp trước khi sửa lệnh) chỉ lệch đúng 2 file tôi cố ý sửa: `detach-audio-command.ts`, `detach-av-sync.test.ts`; 20 file còn lại OK, và file mới `detach-audio-target-track.test.ts` chưa có trong mốc.

### 3. Chưa kiểm chứng
- Không chạy `gate:release`, full `test:unit`/`test:integration`/e2e ngoài thư mục audio (theo brief).
- Không nghe thử preview thật khi tách vào track mới do mute.
- Nút "Tách audio" và e2e không có ca track mute (e2e vẫn xanh 4/4; ca mute chỉ ở unit). Không có UI nào hiện lý do track mute bị bỏ qua.
- Ca AV-sync mới chỉ có 2 sự kiện trong một cấu hình trim. Xem phát hiện dưới: cấu hình khác lệch hàng trăm khung nhưng không phải lỗi của lệnh tách.

### 4. Còn lại
- **Phát hiện ngoài OWNED, lỗi export có từ trước (không phải do lệnh tách).** Khi clip có `sourceIn > 0` và `timelineStart > 0`, audio xuất ra có thể mất đoạn trễ đầu: stream audio ngắn hơn video, tiếng đứng sớm hơn hình. Tái hiện bằng đường CHƯA tách (không dùng lệnh tách): `beepflash-1080p30-30s.mp4`, nguồn khung 255..675 (8,5..22,5 s), đặt ở khung 217: video 21,233 s/637 khung, audio 14,0217 s/658 packet, `maxAbsOffsetFrames = 216,4`. Cùng nguồn đặt ở khung 30: 29,4; khung 900: 899,4. Cả đường đã tách cho đúng số đó (216,4).
  Bảng đo (probe trong scratch, đường chưa tách; offset khung): nguồn 0..420 @217: 0,7 (ổn) · 255..675 @0: 0,3 (ổn) · 255..675 @30: 29,4 (hỏng) · 255..675 @217: 216,4 (hỏng) · 260..680 @217: 216,2 (hỏng) · 150..450 @217: 0,4 (ổn) · 300..600 @217: 0,1 (ổn) · 150..650 @217: 0,4 (ổn) · 240..660 @217: 0,7 (ổn) · 270..630 @217: 0,2 (ổn) · 150..450 @210: 0,3 (ổn).
  Cô lập bằng ffmpeg vendored 9.0.2 trên đúng đồ thị `audio-chain.ts` (`/private/tmp/.../scratchpad/11b-fix1/t-*.m4a`): `asetpts,aresample,aformat,adelay=delays=7233:all=1` rồi `apad,atrim=end=21.233333` (không `amix`) cho 21,233 s đúng; thêm `amix=inputs=1:normalize=0:duration=longest` ở giữa với nguồn `-ss 8.5 -t 14` cho 14,02 s (mất 7,2 s trễ). Cùng đồ thị nhưng nguồn `-t 14` từ 0: 21,233 s đúng. Chưa tìm được nguyên nhân gốc (phụ thuộc vào nội dung/khoảng cắt, không chỉ `-ss`). Chưa thử cách sửa. File liên quan: `src/shared/export-compiler/audio-chain.ts:25-28`, ngoài OWNED của 11b, không sửa.
  Hệ quả: ca M1 của tôi dùng cấu hình 150..650 @217 (xanh, có trim thật và vị trí lệch). Cấu hình hỏng (255..675 @217) KHÔNG đưa vào suite vì sẽ đỏ do lỗi export, không phải do 11b.
- L5 (`audio.notice.locked` không bấm tới được từ UI): giữ nguyên cho T-064.
- Sau khi 12b/tester chạy cổng chung: PM nâng 11b lên done.
- Sót thủ tục: một lệnh `rm -f` trên file scratch chưa tồn tại (`probe-out.txt`) trong lúc dò; không xoá gì, ghi lại vì brief cấm `rm`. Các file `probe-*.txt`, `t-*.m4a`, `base-diff.txt` còn trong scratchpad (không dọn).

### Rulings (vòng 1)
- R8: Track mute bị bỏ qua giống track khoá, đi sang track kế hoặc tạo mới · vì owner đổi Q2 ngày 2026-12-07 · hệ quả nếu sai: người có A1 mute sẽ thấy track A2 mới mỗi lần tách; đổi lại là xoá 1 điều kiện + 3 test.
- R9: Ca M1 so với bản chưa tách bằng chênh lệch có dấu ≤ 0,35 khung (ngoài `<= 1` của NFR) · vì `<= 1` để sống mutant dời +1 khung (MI1, MI3), chênh nền đo được = 0 · hệ quả nếu sai: nếu pipeline đổi làm chênh nền > 0,35 thì test đỏ giả; sửa ngưỡng, nhưng đó là tín hiệu thật về lệch.
- R10: Không đưa cấu hình đang hỏng (255..675 @217) vào suite · vì lỗi nằm ở export compiler ngoài OWNED, thêm vào sẽ làm đỏ gate của mọi phase · hệ quả nếu sai: lỗi export chưa có test chặn cho tới khi có người sửa `audio-chain.ts`.

### Câu hỏi treo (vòng 1)
1. Lỗi export "mất trễ đầu audio khi trim + lệch vị trí" (`audio-chain.ts`, nằm ngoài 11b): ai sửa, và có cần chặn tiếp tục phase 11b/12b không?
   Khuyến nghị: không chặn 11b (lỗi có từ trước, cùng xảy ra với clip chưa tách); mở ticket riêng cho phase sở hữu export compiler, kèm bảng đo và lệnh ffmpeg ở trên; sau khi sửa thì thêm cấu hình 255..675 @217 làm test hồi quy (nên đỏ trước khi sửa).
   Hệ quả nếu chọn sai: nếu coi là không sao, người dùng xuất project có clip trim ở giữa timeline và nghe tiếng sớm hàng giây so với hình, không có cảnh báo; nếu chặn phase này thì trễ 11b mà không có gì để sửa trong phạm vi.
   Độ tin cậy: trung bình-cao về hiện tượng (tái hiện 3 lần, cả với ffmpeg trần); thấp về nguyên nhân gốc (chưa điều tra, phụ thuộc nội dung).
2. Có muốn đưa ca hỏng vào suite dưới dạng `it.fails` để lỗi có dấu vết và tự đỏ khi được sửa?
   Khuyến nghị: không, đợi ticket sửa lỗi rồi thêm test thường cùng lúc.
   Hệ quả nếu chọn sai: nếu thêm `it.fails` mà ai đó sửa export thì suite đỏ cần gỡ cờ; nếu không thêm thì không có gì ghi nhớ ngoài báo cáo này.
   Độ tin cậy: trung bình.
