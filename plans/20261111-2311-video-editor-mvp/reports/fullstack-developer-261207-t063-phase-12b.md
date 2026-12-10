# fullstack-developer · T-063 · phase 12b (crossfade + fade đen, AC-027, AC-028) · 2026-12-07

Thư mục thô (gọi tắt `$SC`): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/12b/`

## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/fullstack-developer-261207-t063-phase-12b.md
- Phase: phase-12b-crossfade-fade-black-geometry-export-preview · Plan: plans/20261111-2311-video-editor-mvp · Status: **partial** (một việc chờ owner: 1 test cũ ngoài OWNED, xem Q1; mọi thứ khác xong)
- Tasks: 1 hình học: done · 2 stage: done · 3 mảnh export: done · 4 preview: done · 5 lệnh + xoá: done (1 test cũ đỏ do hành vi đổi theo phase, chờ owner) · 6 AC-027: done · 7 AC-028: done · 8 inspector + e2e: done · 9 e2e preview: done · 10 golden: done · 11 mutant: done (M4-M10 + 8 mutant bổ sung, đều đỏ) · 12 cổng: typecheck/lint/integration/e2e/golden/gate:release rc 0; `test:unit` rc 1 vì đúng 1 test cũ (xem Q1)
- Files changed: 22 file (11 tạo mới + 11 sửa), tất cả trong OWNED: yes (so sánh sha256 toàn cây với mốc đầu phiên; 8 file khác đổi là của dev 11b audio)
- Typecheck: `npm run typecheck` rc 0 · Lint: `npm run lint` rc 0 · Tests: unit rc 1 (205 file, **1725 pass / 1 fail**, 1 fail = test cũ ngoài OWNED) · integration rc 0 · e2e rc 0 · golden rc 0 · `npm run gate:release` rc 0
- RED evidence: mỗi test unit đỏ trước code (bảng §Đã kiểm chứng); test integration/golden/hostile chứng minh đỏ bằng mutant trên bản copy
- Contract: `src/shared/transition-geometry.ts` (ActiveCrossfade, activeCrossfadesByTo, crossfadeInForce, fadeDurationUs, fadeFrames, blackFactorAtFrame, crossfadeWeightAt); `TrackSegment.crossfadeInUs`, `PieceSpan`, `clipFadeFilters(clip, transitions, fps, span)`; `setClipTransitionCommand`, `nextAdjacentClip`. IPC v4, `DEFAULT_MIN_SSIM = 0.95`, schema project: không đổi.
- **Kind mới trong schema S-01: KHÔNG.** `xfade`/`fade` chỉ dùng kind sẵn có (enum + `'number'`). Không cần security-auditor duyệt thêm vì lý do này.
- Rulings: 10 điều, §Rulings
- Needs outside OWNED: 1 test cũ (diff đề xuất ở §Còn lại, file `$SC/proposed-delete-test.diff`)
- Unblocks: P14 (e2e đo AC-015 có crossfade, e2e pixel viền letterbox lúc phát)
- Deferred / known gaps: §Chưa kiểm chứng

---

## 1. Đã thay đổi

### File tạo (11)
- `src/shared/transition-geometry.ts` (57)
- `src/renderer/features/effects/transition-commands.ts` (76)
- `tests/unit/shared/transition-geometry.test.ts` (137, 14 test)
- `tests/unit/shared/export-compiler/transition-stage.test.ts` (129, 13 test)
- `tests/unit/shared/export-compiler/compile-export-transitions.test.ts` (141, 7 test)
- `tests/unit/shared/export-compiler/validate-filter-script-lutyuv-hostile.test.ts` (71, 24 test; file mới đã duyệt, KHÔNG đụng `validate-filter-script.test.ts`)
- `tests/unit/renderer/effects/transition-pass.test.ts` (117, 9 test)
- `tests/unit/renderer/effects/transition-commands.test.ts` (199, 16 test)
- `tests/unit/renderer/timeline/delete-clip-drops-transitions.test.ts` (42, 2 test)
- `tests/integration/transitions/crossfade-export.test.ts` (71, 3 test), `fade-black-export.test.ts` (74, 4 test)

### File sửa (11)
- `src/shared/export-compiler/stages/transition-stage.ts` (49): viết lại cả file. `clipFadeFilters` phát `fade=t=in|out:start_frame=…:nb_frames=N−1:color=black`; `joinTrackSegments` gộp cặp có `crossfadeInUs` bằng `xfade=transition=fade:duration=d:offset=độ dài khối−d`, rồi một `concat` cho các khối.
- `src/shared/export-compiler/video-clip-chain.ts` (100): `Piece` thêm `atStart/atEnd/crossfadeInUs`; `piecesOf` nhận `Map` crossfade, clip `to` của crossfade hiệu lực bắt đầu ở khung đầu của nó và chồng lên mảnh trước, không chèn gap; truyền `PieceSpan` và `crossfadeInUs`. Thứ tự trong chuỗi clip giữ nguyên: màu rồi fade.
- `src/shared/export-compiler/filter-option-schema.ts` (42): thêm `xfade: { transition: ['fade'], duration: 'number', offset: 'number' }`, `fade: { t: ['in','out'], start_frame: 'number', nb_frames: 'number', color: ['black'] }`. Sửa comment `:4-6` (extra item): đúng 4 loại kind (number, size, enum, regex đóng), điều kiện D2 cho kind regex mới (neo `^$`, không cờ `m`, không dấu tách/khoảng trắng, chỉ ASCII, chặn độ dài, test hostile, security-auditor duyệt).
- `src/renderer/preview-engine/passes/transition-pass.ts` (27): thân mới, `opacity = crossfadeWeightAt` cho `to` của crossfade hiệu lực, `blackMix = 1 − blackFactorAtFrame`.
- `src/renderer/features/timeline/commands/timeline-commands.ts:119` (+1 dòng trong `deleteItemsCommand`): lọc `d.transitions` bỏ transition có `fromClipId`/`toClipId` thuộc `gone` (dùng `refKey`).
- `src/renderer/features/effects/EffectsInspector.tsx` (66), `locales/{vi,en}.json` (13): 3 `NumberField` `effects-fade-in`, `effects-fade-out`, `effects-crossfade` (giây, bước 0,1, 0 = tắt); ô crossfade nằm trong `<fieldset disabled>` khi không có clip kề sau và chưa có crossfade; 4 khoá locale mới `effects.transition.*`.
- `tests/e2e/effects/effects-inspector.spec.ts` (98): +2 test.
- `tests/golden/effects-pixels.ts` (92), `tests/golden/effects-transitions.spec.ts` (157): xem Ruling 8; N1, N3, H1b2, 3 ca mới.

### Extra items (owner duyệt)
- N1: `checkPatches` (trước là `checkCase`) assert số khung đo > 0 và `result.ssims.map(tUs)` đúng bằng `sampleTimesUs`, dùng cho cả 6 ca.
- H1b2: thêm patch **đỏ tươi** (255,0,0) tại (150,200) vào ca màu 2 (thanh màu testsrc2). Fixture mã hoá đỏ thành YUV (62,102,239) (đọc bằng ffmpeg vendored). Kỳ vọng `expectedRgb([62,102,239], p)` = (213,1; 10,6; 9,2); đo preview (213/10/11), export (213/10/9).
- N3: đo hai lần chạy `effects-transitions.spec.ts`, ca 3 lệch tối đa **3,7** so với 47,7 cả hai lần (≥ 3,5) ⇒ **nới ca 3 lên ±6** (trước ±5). Ghi trong comment của ca.
- X1b: test thứ tự "màu trước fade" ở `compile-export-transitions.test.ts` (chuỗi `setsar…,lutyuv…,hue…,fade=t=in…`) và thêm ca integration `test_export_fade_with_brightened_colour_first_and_last_frame_still_black` (brightness +0,25 + fade: khung đầu/cuối Y ≤ 20).
- Hostile `lutyuv` (24 test): V3f, V6d, VU2, VDOT, VDOT2 (nhiều hàng mỗi loại) + test đuôi `valueAllowed` ép kind chuỗi lạ bằng `vi.doMock` schema (`'future-kind'`), nạp lại module, khẳng định `''`, `'future-kind'`, `'1'`, hằng đúng dạng, `'val'` đều bị từ chối và `hue=s=1.5` vẫn được nhận (chứng minh mock sống).

## 2. Đã kiểm chứng (lệnh, rc, số)

### RED → GREEN (unit)
| Bước | Lệnh | RED (trước code) | GREEN |
|---|---|---|---|
| 1 hình học | `npm run test:unit -- tests/unit/shared/transition-geometry.test.ts` | rc 1: `Cannot find package '@shared/transition-geometry'` | rc 0, 14 pass |
| 2 stage | `… export-compiler/transition-stage.test.ts` | rc 1: 8 fail / 13 (`expected [] to equal [...]`, schema chưa có `fade`) | rc 0, 13 pass |
| 3 mảnh export | `npm run test:unit -- tests/unit/shared/export-compiler` | rc 1: 4 fail (lệch `-ss` 1.983334 vs 0.983334, `-t 2.000000` vs `3.000000`, v.v.) | rc 0, 17 file / 211 pass |
| 4 preview | `… tests/unit/renderer/effects/transition-pass.test.ts tests/unit/renderer/preview` | rc 1: 5 fail / 167 | rc 0 (cùng `…/effects` + `…/preview` + geometry: 29 file, 194 pass) |
| 5 lệnh + xoá | `… tests/unit/renderer/effects/transition-commands.test.ts …/timeline/delete-clip-drops-transitions.test.ts` | rc 1: `Cannot find module …transition-commands`, 2 test xoá fail (store từ chối REF_MISSING) | rc 0 cho `effects`; `timeline` còn 1 test cũ đỏ (Q1) |
- Bước 3: lúc đổi chữ ký `clipFadeFilters` 55 test cũ đỏ vì lời gọi cũ thiếu `span`; sau khi truyền `PieceSpan` (chưa có nhánh chồng) còn đúng 4 test crossfade đỏ, là RED thật.
- Bước 6, 7 (integration), bước 10 (golden), hostile: code viết trước test theo thứ tự phase; RED chứng minh bằng mutant (bảng dưới).

### Cổng cuối (chạy sau lần sửa cuối, đọc cả output)
| Lệnh | rc | Số liệu |
|---|---|---|
| `npm run typecheck` | 0 | tsc node + web sạch |
| `npm run lint` | 0 | không cảnh báo |
| `npm run test:unit` | **1** | 205 file (204 pass, 1 fail); 1726 test (1725 pass, 1 fail). Test đỏ: `tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts > test_delete_clip_referenced_by_transition_rejected_VALIDATION_ERROR` (Q1). Log `$SC/f-unit.txt` |
| `npm run test:integration -- tests/integration/transitions tests/integration/export` | 0 | 16 file, 85 pass, 1 skipped (`av-sync` 60 phút, cần `BETO_LONG=1`, có từ trước) |
| `npm run e2e:locked -- tests/e2e/effects tests/e2e/text/toolbar-layout.spec.ts` | 0 | 6 pass (3 effects + 3 toolbar) |
| `npm run e2e:locked -- tests/e2e/preview` | 0 | 16 pass |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts tests/golden/baseline-cuts.spec.ts` | 0 | 8 pass |
| `npm run gate:release` (chạy cuối cùng) | 0 | build main/preload/renderer ok; `no test hooks in …/out` |
- **Bằng chứng test duy nhất đỏ chỉ do 1 test cũ:** trên bản copy ở scratchpad, thay test đó bằng diff đề xuất rồi chạy `npx vitest run --project unit` ⇒ rc 0, 205 file / 1726 pass (`$SC/proof-unit-with-proposed-diff.txt`). Cây thật không bị sửa.
- Type-safety scan 20 file .ts/.tsx: 4 HIGH, đều báo nhầm (`apad: {}` có từ trước, `{}` literal trong spread, `Object.fromEntries`); không có `any`, `as`, `@ts-ignore`, `!` mới.
- Mọi file < 200 dòng (lớn nhất: `transition-commands.test.ts` 199, `timeline-commands.ts` 166 gồm cả phần cũ).
- Secret: không đọc `.env*`; `~/BETO-media/real-clips` không đọc; không git; không `rm`; 7 pid cấm còn sống (`ps` thấy 7/7), không gửi tín hiệu.

### Số đo pixel và SSIM (golden, 2 lần chạy cho 6 ca, số y hệt)
| Ca | min SSIM | Pixel |
|---|---|---|
| effects-colour-1080p (ca 1) | 0,985281 | không đổi so với 12a |
| effects-colour-bars-1080p (ca 2, nay có đỏ) | 0,986603 | đỏ preview (213/10/11), export (213/10/9), kỳ vọng (213,1; 10,6; 9,2) ± 4; xanh dương, vàng như 12a |
| effects-colour-letterbox-vertical (ca 3) | 0,994274 | lệch tối đa 3,7 (hai lần chạy), cửa sổ nay ±6 |
| crossfade-4k-1080p60 (AC-027, 20 khung 61..88) | **0,990327** | `|exportDurationUs − 5 s| ≤ 1/30 s` đạt |
| crossfade-colour-a (khung 60/75/89/90) | **0,98454** | khung 60 preview (187/234,4/186,6) export (186,2/233,9/188,2); 75 (157/196,8/156,4)·(156,7/197,1/158,2); 89 (130/162/128,9)·(128,9/161,1/128,4); 90 (127,3/159,3/127,3)·(127,5/159/128,9). Kỳ vọng (186,234,187) (157,197,157) (130,162,130) (128,160,128) ± 6 |
| fade-black (khung 1,15,28,61,75,88) | **0,965785** (khung 1: 0,9660; 88: 0,9658) | khung 15 preview (66/82,8/66,8) export (65/83/67), kỳ vọng (66,83,66) ± 5; khung 75 preview (61,5/77/62) export (61,3/76,3/64,3), kỳ vọng (62,77,62) ± 5 |
| baseline-cuts-1080p / boundaries | 0,991551 / 0,991731 | không lùi |
- Integration AC-027: 150 khung, thời lượng trong 1/30 s của 5 s (rc 0); Y tại (960,810): khung 60/75/90 = 205,69 / 175,91 / 145,25 (kỳ vọng 206/176/146 ± 3). Đường dốc Y qua khung 56..94 thấp hơn đường lý tưởng 0..1,1 (làm tròn 8 bit + encoder), nên test dùng đường − 0,5 ± 1.
- Integration AC-028: 90 khung, khung đầu 16,0 và khung cuối 16,0 (≤ 20), luma tăng đều 0..29 (+3,7/khung), giảm đều 60..89, khung 29 − khung 0 = 103,5 (≥ 80). Khung giữa dao động 121,9..126,0.

### Mutant (bản copy `$SC/p12b-mut`, rsync theo quy trình; copy chưa đột biến chạy 39 file / 440 test pass; mỗi mutant sửa 1 chỗ, rồi chép lại từ cây thật)
| # | Sửa trong copy | Lệnh | Kết quả |
|---|---|---|---|
| M4 | fade-out `start_frame = F−N` → `F−N+1` | stage unit · integration fade-black | **đỏ** 3/13 · 1/4 (`…non_decreasing…non_increasing`) |
| M5 | `offset` + 1 khung | stage unit · integration crossfade | **đỏ** 3/13 · 1/3 (`…ramp_y_is_linear…`) |
| M6 | `piecesOf` bỏ nhánh chồng | compile-export-transitions | **đỏ** 3/7 |
| M7 | `opacity = 1 − weight` | transition-pass | **đỏ** 1/9 |
| M8 | lệnh crossfade không dồn clip (`delta = 0`) | transition-commands | **đỏ** 4/16 |
| M9 | bỏ dòng lọc transition ở `deleteItemsCommand` | delete-clip-drops-transitions | **đỏ** 2/2 |
| M10 | `crossfadeInForce` (dùng bởi `activeCrossfadesByTo`) bỏ kiểm chồng `=== durationUs` | transition-geometry | **đỏ** 2/14 |
| V3f | phần nguyên C `\d{1,3}` → `\d{0,3}` | hostile | **đỏ** 1/24 (`C_without_integer_part_V3f`) |
| V6d | dấu K `[+-]` → `[+.-]` | hostile | **đỏ** 1/24 |
| VU2 | chữ số `١` phía K | hostile | **đỏ** 1/24 |
| VDOT | `\.` phía C → `.` | hostile | **đỏ** 4/24 |
| VDOT2 | `\.` phía K → `.` | hostile | **đỏ** 3/24 |
| TAIL-true | đuôi `valueAllowed` `return false` → `return true`, **đứng một mình** | hostile | **đỏ** 1/24 (`valueAllowed tail …`) |
| TAIL-kind | đuôi → trả tên kind (truthy), đứng một mình | hostile | **đỏ** 1/24 |
| H1b2 | shader `/ 1.5748` → `/ 1.402` (V thuận) | unit color-adjust-pass · golden | unit **sống** (đúng như 12a, test chuỗi) · golden **đỏ** 1/6 (ca 2: đỏ preview 231/5/11 so với kỳ vọng 213,1) |
| X1b | màu áp **sau** `clipFadeFilters` | compile-export-transitions · integration fade-black | **đỏ** 1/7 · 1/4 (`…brightened_colour_first_and_last_frame_still_black`) |
- Chứng minh cây thật không bị chạm: `cmp` 22 file của phase giữa cây thật và copy sau khi chạy hết mutant: 22/22 giống nhau. `shasum -a 256 -c p12b-sha-before.txt`: 21 `OK`, 1 `FAILED` là `fade-black-export.test.ts`, file **chính tôi** sửa thêm sau khi chụp mốc (ca X1b integration), không do mutant. So sánh sha256 toàn cây (`src tests scripts docs`, 694 file) với mốc đầu phiên: 22 file của tôi đổi/tạo, 8 file khác đổi thuộc dev 11b (`AudioInspector.tsx`, `detach-audio-actions.ts`, locale audio, `detach.spec.ts`, `detach-av-sync.test.ts`, `detach-audio-actions.test.ts`, `detach-audio-command.test.ts`). Không file nào ngoài OWNED là của tôi.

## 3. Chưa kiểm chứng
- Preview thật lúc **phát** có crossfade: pool 2 `<video>`/track khi d < 1 s + preroll clip sau có thể cần 3 (rủi ro nêu trong phase, ngoài AC; P14 đo AC-015). Chỉ kiểm bằng unit (`transitionStateAt`), golden (khung chụp tĩnh) và e2e preview hồi quy 16/16 (không có crossfade).
- Golden chụp preview bằng khung tĩnh nên nhánh `inside` của shader và đường phát (H3/H3c của 12a) vẫn chỉ có test chuỗi; không đổi so với 12a.
- Mỗi lệnh golden chỉ chạy 2 lần, mỗi lệnh e2e/integration 1 lần: chưa đo flaky sâu hơn. Biên khung gần đen: SSIM khung 1 và 88 của ca fade là 0,966 (biên 0,016 so với ngưỡng 0,95).
- Không chạy: `npm run test:integration` toàn bộ (chỉ `transitions` + `export` như bước 12), `npm run e2e` toàn bộ, golden toàn bộ (`text-subtitles`, `harness-self-check` không chạy lại), `test:perf`, `test:scripts`, `BETO_LONG=1`. Lập luận: 12b không đổi clip không có transition (`transitionStateAt` trả `{1,0}` khi clip không có transition; chuỗi export y hệt khi không có fade/crossfade), nhưng chưa có lần chạy chứng minh ngoài `baseline-cuts` (8/8 xanh) và `tests/integration/export`.
- e2e inspector chỉ chạy locale vi; khoá `en` chỉ được `i18n` parity kiểm (unit xanh).
- Âm thanh vùng chồng crossfade giữ nguyên (D8), không đo.
- Crossfade + fade trên cùng ranh giới: áp dụng cả hai trước khi trộn (A tối dần rồi bị chồng, B sáng dần rồi chồng). Có unit kiểm chuỗi, chưa có golden pixel.
- Không dùng `docs-seeker` (không có thư viện ngoài mới); hành vi `xfade`/`fade` đo trên FFmpeg 9.0.2 vendored bằng integration.
- Bản copy mutant `$SC/p12b-mut` và log còn nguyên (cấm `rm`).

## 4. Còn lại

### Cần owner (ngoài OWNED)
- **1 test cũ đỏ do hành vi phase yêu cầu**: `tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts:57-62`, `test_delete_clip_referenced_by_transition_rejected_VALIDATION_ERROR`. Chính comment của nó ghi "P12 adds the transition clean-up on delete". Đã chạy `rg VALIDATION_ERROR tests/unit/renderer/timeline`: các test `VALIDATION_ERROR` khác (`timeline-commands-place-move.test.ts:36,51,97`, `timeline-commands-trim-split.test.ts:52,96,100`) là luật khác (chồng clip, trim, cắt ngoài clip), không liên quan; `…trim-split.test.ts:106` (split chuyển transition) vẫn xanh. Tìm thêm `transition` trong `tests/unit/renderer/{timeline,state}` và `tests/e2e/timeline`: không còn test nào mã hoá luật cũ. Diff đề xuất (file 95 → 97 dòng), đã chạy xanh trên bản copy:
```
-  it('test_delete_clip_referenced_by_transition_rejected_VALIDATION_ERROR', () => {
-    // The store's REF_MISSING rule decides; P12 adds the transition clean-up on delete.
+  it('test_delete_clip_referenced_by_transition_accepted_and_transition_removed', () => {
+    // P12b: deleting a clip removes the transitions that name it, so the store has nothing dangling to refuse (REF_MISSING).
     const { store, clipB, v1 } = loadedStore();
     store.apply({ label: 'prep', run: (d) => void d.transitions.push({ id: '00000000-0000-4000-8000-0000000000f2', trackId: v1.id, kind: 'fadeToBlack', fromClipId: clipB.id, toClipId: null, durationUs: 500_000 }) });
-    expect(code(store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true)))).toBe('VALIDATION_ERROR');
+    const result = store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true));
+    expect(result.ok).toBe(true);
+    expect(store.getState().project?.transitions).toEqual([]);
   });
```
  Diff đầy đủ: `$SC/proposed-delete-test.diff`. Khi owner đồng ý và sửa, chạy lại `npm run test:unit` (kỳ vọng 205 file / 1726 pass).
- Theo coordinator: chưa sửa file đó; chờ owner.

### Rulings
- Ruling 1: `crossfadeInUs` = `frameToUs(usToFrame(d))` (số khung chồng), không dùng thẳng `d` · because xfade phủ đúng số khung hai mảnh chung; trên lưới khung hai số bằng nhau (d = 1 s ⇒ 1,000000) · cost if wrong: d lệch lưới (file sửa tay) chênh tối đa vài µs.
- Ruling 2: tách `crossfadeInForce(t, from, to)` trong `transition-geometry.ts`, `activeCrossfadesByTo` và preview cùng gọi · because preview gọi mỗi khung, không nên dựng `Map` cả dự án mỗi lần; một luật D5 duy nhất · cost if wrong: M10 áp vào `crossfadeInForce` chứ không đúng chữ `activeCrossfadesByTo` (hành vi tương đương, vẫn đỏ).
- Ruling 3: `nextAdjacentClip` chấp nhận lệch ≤ 1 µs, lệnh đặt `to.timelineStartUs = clipEnd(from) − d` chính xác · because `frameToUs(1)+frameToUs(1) ≠ frameToUs(2)` nên clip trên lưới thường cách nhau 1 µs; dùng `===` thì ô crossfade tắt oan · cost if wrong: coi 1 µs là kề (vô hại; store vẫn kiểm chồng đúng d).
- Ruling 4: lệnh crossfade nhận `to` từ crossfade hiệu lực nếu có, ngược lại `nextAdjacentClip`; mọi bản ghi crossfade cũ (stale) của clip bị thay · because tránh hai bản ghi và đảm bảo Δ = dMới − dCũ tính đúng · cost if wrong: không có.
- Ruling 5: preview tính khung bằng `usToFrame` trực tiếp (không qua `clipOnFrameGrid`) và làm tròn thời điểm về khung trước khi tính trọng số crossfade · because cùng công thức hai dòng, không cần `Result`; export làm việc theo khung nguyên · cost if wrong: không có.
- Ruling 6: ô crossfade vô hiệu bằng `<fieldset disabled>` bọc ngoài `NumberField` · because `NumberField` (`features/text/fields.tsx`) ngoài OWNED và không có prop `disabled` · cost if wrong: kiểu hiển thị fieldset mặc định (đã xoá viền/padding bằng style inline).
- Ruling 7: integration crossfade dùng đường dốc Y 56..94 với đường − 0,5, cửa sổ ± 1, ngoài hai ca theo phase · because dung sai ± 3 của phase không thấy mutant M5 (lệch 1 khung = 2 mức Y); đo thật cho thấy Y thấp hơn đường lý tưởng 0..1,1 · cost if wrong: nếu encoder đổi, cửa sổ ± 1 có thể đỏ oan, log chỉ ra khung nào.
- Ruling 8: chuyển `checkCase` thành `checkPatches` sang `tests/golden/effects-pixels.ts` (OWNED), `want` có thể là hàm theo khung · because `effects-transitions.spec.ts` có thêm 3 ca sẽ vượt 200 dòng; 157 dòng sau khi chuyển · cost if wrong: không có.
- Ruling 9: thêm ca integration fade + màu (X1b) và 1 test e2e fade ngoài danh sách phase · because tester (Q4) khuyến nghị làm điều kiện nghiệm thu; chạy thêm vài giây · cost if wrong: thêm ~2 s và ~10 dòng.
- Ruling 10: fixture `coded-2160p30-hevc-vfr-60s.mp4` và `coded-1080p60-h264-10s.mp4` không có luồng âm thanh ⇒ test integration đặt `hasAudio: false` cho cả hai · because mặc định `makeAsset` là có âm thanh làm bước audio fail (`FFMPEG_EXIT_NONZERO`, `filter-graph-error`) · cost if wrong: không có.

### Câu hỏi treo (cho owner/PM)
- **Q1. Sửa test cũ ngoài OWNED (xem §Cần owner).** Có đồng ý sửa `timeline-commands-delete-tracks.test.ts:57-62` theo diff đề xuất không?
  Khuyến nghị: đồng ý; chính test nói P12 sẽ đổi hành vi này, test mới của 12b (`delete-clip-drops-transitions.test.ts`) đã phủ hai chiều (clip là `to`/`from`).
  Hệ quả nếu chọn sai: nếu không sửa, `npm run test:unit` (cổng chung của 12b và của mọi phase sau) luôn đỏ 1 test; nếu sửa mà muốn giữ hành vi cũ thì phải bỏ dòng lọc ở `timeline-commands.ts:119`, và xoá clip có transition lại bị từ chối như trước P12.
  Độ tin cậy: cao (đã chạy bản copy 205/205 xanh).
- **Q2. Ca fade golden có SSIM thấp nhất 0,9658 ở khung 1 và 88 (gần đen).** Giữ ngưỡng 0,95 như AC?
  Khuyến nghị: giữ; biên 0,016, hai lần chạy cho số y hệt, ngưỡng là của AC.
  Hệ quả nếu chọn sai: nếu hạ ngưỡng thì mất cảnh báo hồi quy; nếu để và sau này flaky thì cần đổi khung mẫu (ví dụ 3 và 86) thay vì hạ ngưỡng.
  Độ tin cậy: trung bình (chỉ 2 lần chạy).
- **Q3. Fade và crossfade chồng trên cùng ranh giới** (A fade-to-black + crossfade A→B + B fade-from-black): hiện áp từng fade lên clip của nó rồi trộn. Đây là hành vi mong muốn của FR-025?
  Khuyến nghị: giữ như hiện tại (preview và export cùng cách, đã có unit), và cho P14 thêm golden pixel nếu product quan tâm.
  Hệ quả nếu chọn sai: nếu product muốn fade chỉ ở rìa ngoài của cặp thì phải đổi `clipFadeFilters` (bỏ fade ở mảnh có `crossfadeInUs`/ở mảnh bị chồng) và test.
  Độ tin cậy: trung bình.
- **Q4. e2e đo pixel viền letterbox lúc phát (H3/H3c) và pool preview khi crossfade** vẫn chưa có. Gắn vào task P14 có AC rõ?
  Khuyến nghị: có (đúng quyết định owner 2026-12-07), kèm đo AC-015 có crossfade.
  Hệ quả nếu chọn sai: hồi quy viền khi phát hoặc giật ở cú cắt sau crossfade ngắn không test nào bắt được.
  Độ tin cậy: cao.

---

## Fix round 1 (2026-12-07)

Thư mục thô (gọi tắt `$F1`): `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/12b-fix1/`
Trạng thái vòng này: **partial**. C1/H1 xong. M2: tìm ra nguyên nhân gốc, test đỏ viết xong và chứng minh bản sửa trên bản copy; **chưa sửa cây thật** vì chỗ sửa nằm ở `src/shared/export-compiler/segment-plan.ts`, ngoài OWNED (phase 12 chỉ mục, dòng "Không sửa"). Q5 giữ nguyên, không đổi.

### 1. Đã thay đổi
- `tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts` (95 → 97 dòng, trong OWNED theo duyệt vòng sửa 1):
  - Thay `test_delete_clip_referenced_by_transition_rejected_VALIDATION_ERROR` bằng `test_delete_clip_referenced_by_transition_with_ripple_accepted_and_transition_removed` (AAA: dựng `fadeToBlack` trên B, xoá B với `ripple: true`, assert `result.ok === true` và `transitions` rỗng).
  - Xoá `const code = ...` (dòng 10) vì không còn chỗ dùng (`rg -n "\bcode\b"` trên file: 0 dòng). Sửa trực tiếp, không dùng diff cũ.
- M2: **không có file nào của cây thật bị đổi.** Test M2 đã viết xong nhưng để ngoài cây (xem Còn lại) để `test:unit` không đỏ. File: `$F1/export-fade-segment-cuts.test.ts.pending` (79 dòng, eslint qua `--stdin-filename` đúng đường dẫn đích: rc 0). Bản sửa đề xuất: `$F1/proposed-segment-plan.diff`.

### Nguyên nhân gốc M2 (có bằng chứng, không phải suy đoán)
- `planSegments` có thể cắt **trong** vùng fade. Điều kiện: `d` của fade là nửa khung (30 fps: 0,15 s = 4,5 khung; 0,25 s = 7,5 khung; 60 fps: 0,025 s ...). Với `d` tròn khung thì **không** lỗi (quét: `wholeFrameBad = 0`).
- Cơ chế: `segment-plan.ts:38` cấm cắt trong `(f(m−d), f(m+d))`, mỗi đầu làm tròn riêng. Fade lại dài `N = usToFrame(d)` khung làm tròn riêng (`transition-geometry.ts` `fadeFrames`). Khi `d·fps/1e6` có phần lẻ ≥ 0,5, vùng cấm ngắn hơn fade đúng 1 khung ở phía fade-out (`f(m−d) = E−N+1`) và phía fade-in (`f(m+d) = S+N−1`). Điểm cắt nằm đúng mép vùng cấm vẫn hợp lệ nên rơi vào bên trong fade.
- Hậu quả đã tái hiện: export không vẽ fade (mảnh bị cắt có `< N` khung ⇒ `clipFadeFilters` trả `[]`, không log), preview vẫn vẽ. Ví dụ: A kết thúc ở khung 750 (25 s), fade-out 0,15 s (N = 5): cắt ở 746, `fade=t=out` xuất hiện 0 lần trong mọi đoạn. Fade-in 0,25 s (N = 8) trên clip B bắt đầu ở khung 745: cắt ở 752, `fade=t=in` 0 lần.
- Quét 2 fps × 47 vị trí kết thúc A × 77 độ dài (2..40 khung, bước nửa khung): **282 ca lỗi ở 30 fps, 295 ca ở 60 fps**, toàn bộ là `d` nửa khung.

## 2. Đã kiểm chứng

| Kiểm | Lệnh | rc | Kết quả |
|---|---|---|---|
| C1 RED (test cũ) | `npm run test:unit -- tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts` trước khi sửa | 1 | 1 fail / 10 (`expected undefined to be 'VALIDATION_ERROR'`), log `$F1/c1-before.txt` |
| C1 GREEN | cùng lệnh sau khi sửa | 0 | 10 pass / 10, log `$F1/c1-after.txt` |
| C1 eslint | `npx eslint tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts` | 0 | sạch |
| M2 RED (cây thật) | `npm run test:unit -- tests/unit/shared/export-compiler/export-fade-segment-cuts.test.ts` | 1 | 4 fail / 4: 2 test compile (`expected [] to have a length of 1 but got +0`) + 2 quét (count 282 và 295), log `$F1/m2-red3.txt` |
| M2 RED (copy, chưa sửa) | `npx vitest run --project unit <test>` trong `$F1/copy` | 1 | 4 fail / 4 (`$F1/cp-red.txt`) |
| M2 GREEN (copy, có bản sửa 2 dòng) | cùng lệnh | 0 | 4 pass / 4 (`$F1/cp-green.txt`) |
| Copy có bản sửa, toàn `tests/unit/shared` | `npx vitest run --project unit tests/unit/shared` | 0 | 34 file, 404 pass |
| Typecheck (cây thật) | `npm run typecheck` | 0 | tsc node + web sạch |
| Lint | `npm run lint` | 0 | sạch |
| Unit đầy đủ | `npm run test:unit` | **0** | 206 file pass, 1729 test pass, 0 fail (`$F1/g-unit.txt`) |
| Integration | `npm run test:integration -- tests/integration/transitions tests/integration/export` | 0 | 16 file, 85 pass, 1 skip (cũ: `av-sync` cần `BETO_LONG=1`) |

Không chạy e2e/golden/gate:release: bản vòng này không đổi code preview hay code nguồn nào (chỉ 1 file test).

### Bảng mutant (chỉ trên bản copy `$F1/copy`; mỗi mutant 1 chỗ, khôi phục bằng `cp` từ `segment-plan.fixed.ts` / `tl.orig.ts`)
| # | Sửa trong copy | Test chạy | Kết quả |
|---|---|---|---|
| P0 | bản sửa đề xuất, không mutant | 4 test M2 | xanh 4/4 |
| P1 | cận dưới vùng cấm về công thức cũ `f(m − d)` | 4 test M2 | **đỏ** 3/4 (compile fade-out + 2 quét; fade-in compile vẫn xanh vì cận trên còn đúng) |
| P2 | cận trên về công thức cũ `f(m + d)` | 4 test M2 | **đỏ** 3/4 (compile fade-in + 2 quét) |
| P3 | `reach = f(d) − 1` (vùng cấm hẹp 1 khung) | 4 test M2 | **đỏ** 4/4 |
| P4 | bỏ hẳn vùng cấm của transition | 4 test M2 | **đỏ** 3/4 (fade-out compile vẫn xanh: cắt đúng mép 750 vốn hợp lệ) |
| C1 | xoá dòng lọc transition ở `deleteItemsCommand` (`timeline-commands.ts`) | `timeline-commands-delete-tracks.test.ts` | **đỏ** 1/10 (test mới `..._accepted_and_transition_removed`) |
| ALT | phương án khác trong OWNED: `fadeFrames` dùng `floor` thay `usToFrame` | 4 test M2 + toàn `tests/unit` | bản đó làm hai test quét xanh nhưng **2 test compile đỏ** (N đổi: `nb_frames` 3/6 thay vì 4/7) và đổi hợp đồng `N = usToFrame(d)` đã chốt ở phase. **Không chọn.** |
- Chứng minh cây thật không bị chạm bởi mutant: `cmp` `segment-plan.ts` của cây thật với bản gốc `$F1/segment-plan.orig.ts` ⇒ giống nhau; `cmp` `timeline-commands.ts` copy (đã khôi phục) với cây thật ⇒ giống nhau. `shasum -a 256 -c $F1/real-sha-before.txt` (723 file `src tests scripts docs`, chụp sau khi sửa C1): 721 `OK`; 2 dòng lệch giải thích được: `export-fade-segment-cuts.test.ts` (tôi chủ động chuyển ra ngoài cây) và `tests/integration/audio/detach-av-sync.test.ts` (**dev 11b đang sửa song song, không phải của tôi**).
- 7 pid cấm (90723 90737 90738 90739 90741 90745 90746): còn sống 7/7 theo `ps`, không gửi tín hiệu. Không git, không `rm` (chỉ `mv` file test ra scratchpad), không đụng `.claude/pack/`, `.env`, `~/BETO-media`.

## 3. Chưa kiểm chứng
- Bản sửa M2 chạy **trên bản copy**, chưa áp lên cây thật (chờ owner duyệt file ngoài OWNED). Chưa chạy `npm run test:integration` / golden với bản sửa (chỉ unit `tests/unit/shared` 404 pass và 4 test M2 trên copy). Lập luận: bản sửa chỉ làm vùng cấm cắt rộng hơn tối đa 1 khung quanh seam của transition; cổng integration `transitions` + `export` hiện xanh không cần nó.
- Chưa chạy toàn `tests/unit` trên copy **có** bản sửa (chỉ `tests/unit/shared`). Bản floor thì đã chạy toàn bộ (1731 pass / 2 fail như bảng ALT). Sau khi áp bản sửa lên cây thật phải chạy lại `npm run test:unit` (kỳ vọng 207 file / 1733 test).
- Ranh giới crossfade với `d` nửa khung: `video-clip-chain.ts` điều kiện `cursor - startF === xfFrames` có thể thành `false` (khi `usToFrame(end) − usToFrame(end − d) ≠ usToFrame(d)`), lúc đó export cắt cứng còn preview vẫn chéo. **Chưa đo, ngoài phạm vi M2**, xem Q-B.
- Chưa đo trên preview/e2e (không đổi code preview).

## 4. Còn lại
### Cần owner (file ngoài OWNED)
- **File**: `src/shared/export-compiler/segment-plan.ts`, hàm `forbiddenZones`, **dòng 34-39** (vòng `for (const t of p.transitions)`; dòng thay là `:38`). Phase 12 chỉ mục `:55` liệt kê file này ở "Không sửa".
- **Vì sao**: đây là chỗ gốc. Hàm tự nói "A cut never falls strictly inside ... a clip fade" (đầu file) nhưng vùng cấm làm tròn 2 đầu độc lập, lệch `N` khung của fade.
- **Bản sửa (2 dòng + 2 dòng chú thích)**, diff đầy đủ `$F1/proposed-segment-plan.diff` (`diff -u`, áp được bằng `patch -p1`):
```
-    for (const m of marks) if (m !== null) zones.push([f(m - t.durationUs), f(m + t.durationUs)]);
+    const reach = f(t.durationUs);
+    for (const m of marks) if (m !== null) zones.push([f(m) - reach, f(m) + reach]);
```
- **Sau khi owner duyệt**: (1) áp diff; (2) chép `$F1/export-fade-segment-cuts.test.ts.pending` về `tests/unit/shared/export-compiler/export-fade-segment-cuts.test.ts` (4 test, đã chạy xanh trên copy); (3) chạy `npm run test:unit` (kỳ vọng 207 file / 1733 test), `npm run typecheck`, `npm run lint`, `npm run test:integration -- tests/integration/transitions tests/integration/export`. File test này là file mới, tên `tests/unit/shared/export-compiler/` nằm trong nhóm test 12b; nếu owner muốn, thêm nó vào OWNED cùng lúc.
- Test M2 (4 test): `test_compileExport_fade_out_of_half_frame_duration_across_the_natural_cut_is_drawn_once_in_full`, `test_compileExport_fade_in_of_half_frame_duration_across_the_natural_cut_is_drawn_once_in_full`, `test_planSegments_cut_never_falls_inside_fade_frames_fps_30`, `..._fps_60` (quét cả `d` tròn khung: `wholeFrameBad` phải là 0).

### Rulings
- Ruling 11: chuyển file test M2 ra scratchpad thay vì để đỏ trong cây · because brief yêu cầu `test:unit` rc 0 ngay và việc sửa cần chờ owner · cost if wrong: test M2 chưa có trong cây cho tới khi owner duyệt; có thể chép lại bằng 1 lệnh `cp`.
- Ruling 12: không chọn phương án `floor` trong OWNED · because nó làm đổi `N` (hợp đồng phase `N = usToFrame(d)`, `nb_frames = N−1`), và phụ thuộc làm tròn của planner thay vì sửa chỗ lệch · cost if wrong: nếu owner không muốn đụng `segment-plan.ts` thì phương án thay thế duy nhất ngoài chia fade qua nhiều mảnh (phức tạp hơn nhiều: ffmpeg `fade` không có tham số lệch pha).
- Ruling 13: test C1 giữ `ripple: true` và fixture `fadeToBlack` y như test cũ · because nhánh `ripple: true` của dòng 119 chỉ được test này phủ (review 12b) · cost if wrong: không có.

### Câu hỏi treo
- **Q-A. Cho phép sửa `src/shared/export-compiler/segment-plan.ts:34-39` theo diff đề xuất (và thêm file test M2 vào OWNED của 12b)?**
  Khuyến nghị: đồng ý; 2 dòng, đã có 4 test đỏ→xanh và 4 mutant đỏ, `tests/unit/shared` xanh trên bản copy.
  Hệ quả nếu chọn sai: nếu không sửa, fade có `d` nửa khung (gõ 0,15 s / 0,25 s ở 30 fps) bị export bỏ im lặng khi mốc cắt 25 s rơi gần seam, preview vẫn vẽ ⇒ lệch preview/export không có tín hiệu; nếu sửa mà vùng cấm rộng thêm 1 khung thì điểm cắt có thể dời tối đa 1 khung (vô hại, đoạn vẫn trong [20, 30] s).
  Độ tin cậy: cao (cơ chế tái hiện được, 4/4 đỏ rồi xanh, mutant P1-P4 đều bắt được).
- **Q-B. Crossfade có `d` nửa khung: điều kiện `cursor - startF === xfFrames` ở `video-clip-chain.ts` (trong OWNED) có thể khiến export cắt cứng trong khi preview vẫn chéo. Có muốn đo và vá trong vòng này?**
  Khuyến nghị: đo trước bằng 1 test quét giống M2 (rẻ, chạy `compileExport` với `d` nửa khung), vá chỉ khi đỏ; ngoài M2 nên chưa làm.
  Hệ quả nếu chọn sai: nếu bỏ qua mà lỗi có thật thì crossfade nửa khung hiện là cắt cứng ở export; nếu vá khi chưa đo thì có thể đổi hình học đã xanh golden AC-027.
  Độ tin cậy: thấp-trung bình (chỉ lập luận từ mã, chưa chạy).
- **Q-C. Có cần chặn ở UI/store để `d` luôn tròn khung (làm tròn lưới khung như Requirements phase ghi "làm tròn lưới khung")?** Nếu store/inspector đã làm tròn thì M2 chỉ còn xuất hiện với file sửa tay; tôi chưa kiểm `setClipTransitionCommand` có làm tròn `d` về khung không (tests `transition-commands.test.ts` chưa khẳng định).
  Khuyến nghị: kiểm nhanh `setClipTransitionCommand`; nếu chưa tròn khung thì M2 là lỗi thật với người dùng gõ 0,25 s, càng nên sửa planner (Q-A) và có thể thêm làm tròn lưới ở lệnh sau.
  Hệ quả nếu chọn sai: nếu lệnh đã làm tròn thì sửa planner vẫn vô hại (phòng thủ chiều sâu); nếu chưa và không sửa thì lỗi chỉ lộ khi cắt gần seam.
  Độ tin cậy: trung bình.

### Cập nhật Q-C (đã kiểm sau khi viết ở trên)
- `src/renderer/features/effects/transition-commands.ts:24-26` `snapDurationUs` làm tròn `d` về số khung nguyên (`frameToUs(max(2, usToFrame(d)))`, 0 = tắt). Vậy qua inspector/lệnh, `d` luôn tròn khung và **M2 không xảy ra**; gõ 0,25 s thành 8 khung (266 667 µs), không còn nửa khung.
- M2 chỉ xảy ra với `durationUs` không tròn khung trong file project (sửa tay, tạo bởi công cụ khác, hoặc bản cũ). `project-constraints.ts:66-69` chỉ kiểm `> 0` và `TRANSITION_TOO_LONG`, không kiểm tròn khung. Vì vậy mức độ thực tế của M2 là **Thấp-Trung bình** (phòng thủ chiều sâu), không phải lỗi người dùng gặp hằng ngày. Ví dụ "gõ 0,25 s" ở phần nguyên nhân gốc chỉ minh hoạ độ dài; thay bằng "file có `durationUs: 250000`".
- Khuyến nghị Q-A giữ nguyên (vẫn nên sửa vì 2 dòng, an toàn), nhưng owner có thể hạ độ ưu tiên; phương án rẻ nhất khác là để `validateProject` từ chối/làm tròn `durationUs` không tròn khung (ngoài OWNED, ngoài phạm vi vòng này).

### M2 applied (owner chọn phương án A, 2026-12-07)
Status của vòng sửa 1 sau khối này: **completed** (Q-B chuyển sang T-064, không làm). OWNED thêm: `segment-plan.ts` (chỉ `forbiddenZones`, dòng 34-39) + file test mới.
- Chép `$F1/export-fade-segment-cuts.test.ts.pending` → `tests/unit/shared/export-compiler/export-fade-segment-cuts.test.ts`. **RED trên cây thật trước khi sửa**: `npm run test:unit -- tests/unit/shared/export-compiler/export-fade-segment-cuts.test.ts` rc 1, 4 fail / 4 (`$F1/m2a-red.txt`).
- Sửa `src/shared/export-compiler/segment-plan.ts:34-42` (file 110 dòng): `const reach = f(t.durationUs);` và `zones.push([f(m) - reach, f(m) + reach])`; viết lại chú thích cũ "+-d is deliberately wide until P12 fixes the geometry" thành lời giải thích N = f(d) khung quanh khung seam, cùng N với `fadeFrames`/`xfade`.
- GREEN: cùng lệnh rc 0, 4 pass / 4 (`$F1/m2a-green.txt`).
- Lần đầu `npm run typecheck` rc 2 do chính file test: `filterGraph` kiểu `string | null` (`export-compiler-types.ts:38`) ⇒ sửa `s.filterGraph ?? ''` (test vẫn 79 dòng).
- Cổng chạy sau lần sửa cuối:

| Lệnh | rc | Số liệu |
|---|---|---|
| `npm run typecheck` | 0 | sạch |
| `npm run lint` | 0 | sạch |
| `npm run test:unit` | 0 | 207 file, 1733 test pass, 0 fail (đúng kỳ vọng) |
| `npm run test:integration -- tests/integration/transitions tests/integration/export` | 0 | 16 file, 85 pass, 1 skip (`av-sync` cần `BETO_LONG=1`, có từ trước) |
| `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden` (golden đầy đủ) | 0 | 18 pass, 2,8 phút (`$F1/h-golden.txt`) |
- Không chạy `gate:release`, e2e (không đổi code preview). Mutant P1-P4 của bảng trên đã chạy trên bản copy với đúng diff này (đỏ 3/4, 3/4, 4/4, 3/4).
- 7 pid cấm còn sống 7/7. Không git, không `rm`.
- Không còn câu hỏi treo mới. Q-B → T-064.
