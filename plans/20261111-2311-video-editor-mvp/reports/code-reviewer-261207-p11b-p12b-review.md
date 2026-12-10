# Code review: phase 11b (tách audio) + 12b (crossfade, fade đen, hostile validator) · 2026-12-07

## Verdict
- Critical issues: 1 (test cũ đỏ do diff này, đã biết, chờ owner; hết khi test được cập nhật, xem C1)
- Risk: critical (theo thang: có 1 Critical; không có lỗi logic ở code nguồn)
- Secret scan: clean (scanner pack: 32 file, 0 hit)
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npx eslint` trên 28 file .ts/.tsx đổi/mới, rc 0, không output). Chưa chạy `npm run lint` toàn repo
- Build: not run (theo brief: không chạy build/gate:release, `out/` dùng chung)
- Tests: 1725/1726 (`npm run test:unit`, rc 1, 204/205 file pass; 1 fail = C1). Integration, e2e, golden: not run (theo brief, tester chạy)
- Handoffs: none (không đụng auth, thanh toán, session, PII; schema S-01 không thêm kind mới)
- Plan tasks: 11b 6/6 (bước 6 chưa xanh chỉ vì C1 của 12b; integration/e2e/gate chưa tự chạy), 12b 11/12 (bước 12: `test:unit` đỏ vì C1), missing: cập nhật test cũ (C1), chạy lại cổng sau đó

## Scope
- Repo `/Users/nguyenvanmanh/AI-Workspace/src/OnADate` (không git). Range = file có sha256 khác mốc `before-11b12b-1207.sha` + file mới không có trong mốc. Tự tính bằng `shasum -a 256 -c` và `comm` danh sách file: **14 file đổi + 18 file mới = 32**, không có file bị xoá. Danh sách thô: `<scratchpad>/review-11b12b/changed-files.txt`.
- 11b (10 file): `src/renderer/features/audio/{detach-audio-command.ts, detach-audio-actions.ts (mới), AudioInspector.tsx, locales/vi.json, locales/en.json}`; `tests/unit/renderer/audio/detach-audio-{command,effects,actions}.test.ts`, `tests/integration/audio/detach-av-sync.test.ts`, `tests/e2e/audio/detach.spec.ts` (mới).
- 12b (22 file): `src/shared/transition-geometry.ts` (mới), `src/shared/export-compiler/{filter-option-schema.ts, video-clip-chain.ts, stages/transition-stage.ts}`, `src/renderer/preview-engine/passes/transition-pass.ts`, `src/renderer/features/effects/{transition-commands.ts (mới), EffectsInspector.tsx, locales/*.json}`, `src/renderer/features/timeline/commands/timeline-commands.ts` (+1 dòng, `:119`), 10 file test (xem dưới), `tests/golden/{effects-pixels.ts, effects-transitions.spec.ts}`, `tests/e2e/effects/effects-inspector.spec.ts`.
- Base..Head: mốc sha `before-11b12b-1207.sha` .. cây làm việc hiện tại.
- Đối chiếu OWNED: **không file nào ngoài OWNED của 11b**; **không file nào ngoài OWNED của 12b**. Một điểm cần ghi: `tests/golden/effects-pixels.ts` không có trong mục "Modify" của file phase 12b nhưng nằm trong cột OWNED của hàng 12b ở `plan.md:28` ("+ file của 12a", và hàng 12a `plan.md:27` liệt kê `tests/golden/effects-pixels.ts`); dev đã khai ở Ruling 8. Chấp nhận (L6). Báo cáo dev 12b nói "8 file của 11b" là con số cũ lúc chụp; thực tế 11b có 10 file, khớp báo cáo 11b.
- Không sửa `docs/**`, `src/main/**`, `src/shared/project/**`, `frame-plan.ts`, `timeline-index.ts`, `features/*/toolbar-actions.ts` (xác nhận bằng so sha: các file này không nằm trong 14 file đổi).

## Lệnh đã chạy (bằng chứng)
| Lệnh | Kết quả |
|---|---|
| `npm run typecheck` | rc 0 |
| `npx eslint <28 file .ts/.tsx đổi/mới>` | rc 0, không cảnh báo |
| `npm run test:unit` | rc 1. `Test Files 1 failed \| 204 passed (205)`, `Tests 1 failed \| 1725 passed (1726)`. Fail duy nhất: `timeline-commands-delete-tracks.test.ts > test_delete_clip_referenced_by_transition_rejected_VALIDATION_ERROR`, `AssertionError: expected undefined to be 'VALIDATION_ERROR'`, tại `:61:91`. Log `<scratchpad>/review-11b12b/unit.txt` |
| scanner OWASP/credential (32 file) | 0 hit |
| scanner type-safety (28 file .ts/.tsx) | 4 HIGH, **cả 4 là báo nhầm**: `filter-option-schema.ts:40 apad: {}` (có từ trước, là object schema rỗng thật), `effects-transitions.spec.ts:43` và `transition-stage.test.ts:14` (`{}` literal trong spread), `compile-export-transitions.test.ts:15` (`Object.fromEntries`). Không có `any`, `as`, `@ts-ignore`, `!` mới |
| `ffmpeg -filters` (vendored) | có `xfade` và `fade`; `configure-flags.txt:54-55` bật cả hai, không nằm trong khối test-only |
| `xfade` hai nguồn `yuva420p` (tự thử, 2 s, rc 0) | chạy được ở mức ffmpeg (xem M3) |
| `patch --dry-run` với `proposed-delete-test.diff` | rc 2, `malformed patch at line 15` (xem H1) |
| `eslint --stdin` trên bản test đã áp đề xuất (copy ở scratchpad) | 1 lỗi `'code' is assigned a value but never used` (xem H1) |
Không chạy: Electron, e2e, golden, build, gate:release, integration (theo brief). Bảng mutant trong báo cáo dev (M1..M20 của 11b; M4-M10 + 8 mutant bổ sung của 12b) **tôi không chạy lại**, chỉ đọc; tôi xác minh tính "có thể đỏ" bằng cách đọc assertion (xem Tests ở dưới).

## Critical

### C1. `npm run test:unit` đỏ 1 test do hành vi mới của `timeline-commands.ts:119` (đã biết, chờ owner)
- `src/renderer/features/timeline/commands/timeline-commands.ts:119`: `d.transitions = d.transitions.filter((t) => ![t.fromClipId, t.toClipId].some((id) => id !== null && gone.has(refKey({ kind: 'clip', id }))));`
- `tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts:61`: `expect(code(store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true)))).toBe('VALIDATION_ERROR');`
- Nguyên nhân: đúng hành vi mà phase 12b bước 5 yêu cầu (xoá clip thì xoá transition tham chiếu, D7). Test cũ mã hoá luật cũ và tự ghi trong comment `:58` "P12 adds the transition clean-up on delete". Không phải lỗi logic ở code nguồn. Theo thang của seat, test đỏ do diff này gây ra là Critical dù nguyên nhân là test lỗi thời; cổng chung (`/avatar:implement` Step 4 và cổng bước 12 của phase) sẽ chặn cho tới khi test được cập nhật.
- Cách gỡ: owner duyệt đề xuất, nhưng phải sửa theo H1 (không áp nguyên văn). Sau khi áp: kỳ vọng `205 file / 1726 pass` (dev đã chứng minh trên bản copy với đề xuất gốc; `$SC/proof-unit-with-proposed-diff.txt`).

## High

### H1. Diff đề xuất `proposed-delete-test.diff` chưa dùng được nguyên văn (không áp; chỉ review)
Đường dẫn: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/12b/proposed-delete-test.diff`
1. **Nội dung đổi test đúng về logic**: đổi tên sang `..._accepted_and_transition_removed`, assert `result.ok === true` và `transitions` rỗng. Kiểm bằng đọc: fixture `fadeToBlack` có `fromClipId: clipB.id`, xoá `clipB` với `ripple: true`, nên dòng 119 lọc đúng và store không còn `REF_MISSING`. Đúng ý định, đủ sức bắt lại hồi quy (bỏ dòng 119 thì `ok` thành false, test đỏ).
2. **Sau khi áp, `code` thành biến không dùng**: `timeline-commands-delete-tracks.test.ts:10` `const code = (r: ...) => ...` chỉ còn được gọi ở `:61`, dòng bị thay. Tôi áp đề xuất lên bản copy trong scratchpad và chạy `npx eslint --stdin --stdin-filename tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts`: `10:7 error 'code' is assigned a value but never used (@typescript-eslint/no-unused-vars)`, rc 1. Dev chỉ chạy vitest trên bản copy, không chạy lint, nên `npm run lint` sẽ đỏ ngay sau khi áp. `tsc` không bắt (không bật `noUnusedLocals`).
3. **Hunk header sai, `patch` từ chối**: `@@ -57,6 +57,9 @@` nhưng phía mới chỉ có 8 dòng; `patch --dry-run -p0` trả `malformed patch at line 15`, rc 2. Nghĩa là nếu owner hoặc dev áp bằng `patch`/`git apply` thì lỗi; cần sửa tay hoặc sinh lại bằng `diff -u`.
- Cách sửa: trong cùng lần sửa, xoá luôn `:10` (`const code = ...`) vì không còn dùng; sinh lại diff bằng `diff -u` từ bản đã chỉnh; chạy `npx eslint` trên file đó cùng `npm run test:unit`.

## Medium

### M1. Test AV-sync AC-024 chỉ phủ clip không cắt, bắt đầu tại 0 (T1)
`tests/integration/audio/detach-av-sync.test.ts:24`: `const clip = makeClip({ trackId: v1.id, assetId: asset.id, sourceOutUs: frameToUs(900, 30) });`. `timelineStartUs = 0`, `sourceInUs = 0`. Đúng với spec bước 3, nhưng đường video (chốt theo lưới khung, `-ss` trừ nửa khung) và đường audio (µs, `adelay`) tách nhau; lỗi lệch chỉ lộ khi clip bắt đầu ở thời điểm lẻ hoặc `sourceIn ≠ 0`. Đề xuất bổ sung 1 ca: clip nguồn 5-15 s đặt tại 7 s (ví dụ `beepflash` còn 3 sự kiện trong đoạn đó), `maxAbsOffsetFrames ≤ 1`. Không chặn merge; spec phase không đòi.

### M2. Fade bị bỏ im lặng ở export khi không vừa mảnh, preview vẫn vẽ (S1/S3)
`src/shared/export-compiler/stages/transition-stage.ts:31-32`: `if (span.atClipStart && fadeIn > 0 && fadeIn <= span.frames) ...` và `if (span.atClipEnd && fadeOut > 0 && fadeOut <= span.frames) ...`. Nhánh `fadeIn > span.frames` trả danh sách rỗng, không log, không lỗi; `transitionStateAt` (`transition-pass.ts:23-25`) lại vẽ fade đầy đủ. Hai bên chỉ khớp nhờ bất biến "`planSegments` không cắt trong vùng fade" (`segment-plan.ts:33-39`). Chính sách "bỏ khi N > span.frames" có test pin (`transition-stage.test.ts`: `test_clipFadeFilters_one_frame_or_longer_than_the_piece_emits_nothing`), nhưng **không có test nào khẳng định bất biến của `planSegments`** cho cạnh biên (cửa sổ kết thúc đúng tại mép vùng fade). Có `test_compileExport_fade_clip_split_across_segments_...` phủ một cấu hình cắt (90/90/60). Đề xuất: thêm 1 ca `segmentRule` mà điểm cắt rơi sát mép vùng fade (khung 29/30 và 60/61) và assert mọi cửa sổ có đúng một fade-in và một fade-out trên toàn bộ các cửa sổ. Mức Medium vì lỗi sẽ thành khung không đen ở export mà preview thì đen, không có tín hiệu.

### M3. Crossfade trên track video không phải đáy (lớp `yuva420p`) chưa có test
`src/shared/export-compiler/video-clip-chain.ts:64`: `const pix = layer === 0 ? 'yuv420p' : 'yuva420p'`. Không test unit/integration/golden nào đặt crossfade trên V2 (`rg` trong `tests/unit/shared/export-compiler/compile-export-transitions.test.ts` và `tests/integration/transitions`: không có track `order: 1` video). Tôi tự thử `xfade` hai nguồn `yuva420p` bằng ffmpeg vendored: rc 0 (chạy được), nhưng alpha có được giữ qua `xfade` quanh khoảng trống phía trên hay không thì **chưa kiểm**. Đề xuất: một test compile (chuỗi đồ thị qua `validateFilterScript`) cho crossfade trên lớp 2, hoặc ghi giới hạn vào P14. Không chặn.

### M4. Hiểu D1 "track đích bị khoá": bỏ qua thay vì từ chối (câu hỏi Q1)
`detach-audio-command.ts:23`: `.filter((t) => t.kind === 'audio' && !t.locked)`. Phase ghi "Lệnh/nút từ chối khi track nguồn hoặc track đích bị khoá" (Bổ sung 2026-12-07). Dev chọn: track nguồn khoá thì từ chối (`:36`, đúng D1, có test + mutant), track audio khoá thì **không bị chọn làm đích** (đi tiếp sang track khác hoặc tạo track mới). Hợp "không `locked`" trong phase Key Insights và không chạm track khoá, nhưng khác chữ "từ chối" của phần bổ sung. Xem Q1.

## Low

- **L1. Comment đầu file nói sai về nội dung file (S2).** `tests/unit/shared/export-compiler/validate-filter-script-lutyuv-hostile.test.ts:4`: `// Non-ASCII characters are written as escapes so the file stays plain ASCII.` nhưng `:24-27` chứa ký tự non-ASCII viết thẳng: `'(val-128)*1.000000+١.000000'`, `...+0.00000١`, `...1.00000١+...`, `...+０.000000`. `rg -nP '[^\x00-\x7F]'` trả 4 dòng. Test vẫn đúng và vẫn đỏ khi mutant VU2, nhưng viết thẳng dễ bị công cụ chuẩn hoá hoặc đổi encoding làm mất. Sửa: dùng `١` và `０` trong chuỗi, hoặc sửa comment.
- **L2. File chạm trần 200 dòng (V2).** `tests/unit/renderer/effects/transition-commands.test.ts` 199 dòng, `tests/unit/renderer/audio/detach-audio-command.test.ts` 197 dòng (dev R6 nén để vừa). Lần sửa tiếp theo sẽ vượt; nên tách ngay khi chạm. Mọi file khác của diff < 200 (lớn nhất `timeline-commands.ts` 166, `effects-transitions.spec.ts` 157).
- **L3. Golden fade không phân biệt `nb_frames = N` với `N-1`.** `tests/golden/effects-transitions.spec.ts:149`: khung 15 kỳ vọng (66,83,66) ± 5; nếu dùng `f/N` thì ra khoảng (64,80,64), lệch 2 đến 3 mức, nằm trong dung sai. Điều này được pin bởi chuỗi trong unit (`transition-stage.test.ts`: `nb_frames=29`) và integration luma (`fade-black-export.test.ts`), nên chấp nhận được; chỉ ghi để không ai nghĩ golden đã khoá việc này.
- **L4. Chú thích schema dùng chữ "bracket" mơ hồ.** `filter-option-schema.ts:8`: `no separator (quote, comma, colon, semicolon, bracket, backslash)`. Kind `lutyuv-linear` hiện có chứa dấu ngoặc tròn `(`, `)` trong hằng (`validate-filter-script.ts:15`). Ý đúng là ngoặc vuông (hàm `split` xử lý `[` `]`). Sửa thành "square bracket". Phần điều kiện D2 còn lại đúng và đủ theo phase: đúng 4 loại kind (khớp `export type FilterOptionKind = 'number' | 'size' | 'lutyuv-linear' | readonly string[]` ở `:12`), neo `^...$`, không cờ `m`, không dấu tách/khoảng trắng, chỉ ASCII (`\d`), chặn độ dài, test hostile, security-auditor duyệt.
- **L5. `audio.notice.locked` không bấm tới được từ UI.** `AudioInspector.tsx:38` chỉ hiện nút khi `canDetachAudio` (false khi track khoá), nên nhánh notice `detach-audio-actions.ts:15-18` chỉ chạy qua gọi trực tiếp (có unit test `test_detachSelectedClipAudio_locked_video_track_sets_notice_project_unchanged`). Hợp phase ("hiện khi `canDetachAudio`"); là phòng thủ chiều sâu, không phải lỗi. Xem Q3 của dev (ẩn hay hiện nút).
- **L6. `tests/golden/effects-pixels.ts` ngoài mục Modify của file phase 12b** (xem Scope); trong OWNED theo `plan.md:27-28`. Việc chuyển `checkCase` sang `checkPatches` ở file này để `effects-transitions.spec.ts` còn 157 dòng là hợp lý.
- **L7. Style nội tuyến.** `EffectsInspector.tsx:60`: `<fieldset disabled={!crossfade.enabled} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>`. Đúng chức năng (fieldset disabled vô hiệu hoá input con; `NumberField` thuộc `features/text`, ngoài OWNED, không có prop `disabled`); nên chuyển sang class trong `text.css` khi P14 chạm file đó.

## Tech debt
- `EffectsInspector.tsx:60` style nội tuyến cho fieldset (L7); sửa khi có prop `disabled` ở `NumberField` (P14).
- `AudioInspector.tsx` / `TimelineItemView.tsx`: clip asset video đặt trên track audio có thể hiện thumbnail thay vì waveform; dev và phase đã ghi cho P14. Không ghi vào `.claude/state/tech-debt.md`.
- Pool preview 2 `<video>`/track khi crossfade ngắn + preroll (phase 12b Risk), AC-015 đo ở P14. Đã có trong báo cáo dev.

## Declined to judge
- D8: âm thanh hai clip cộng nhau trong vùng chồng của crossfade. Ngoài phạm vi (quyết định owner), không đo.
- Hành vi preview lúc **phát** có crossfade và pool `<video>`: chỉ có unit + golden khung tĩnh; thuộc P14.
- Fade và crossfade chồng trên cùng ranh giới (A fade-to-black + crossfade A→B + B fade-from-black): hiện áp từng fade lên clip của nó rồi trộn, có unit (`compile-export-transitions.test.ts` `test_compileExport_fade_on_crossfade_clips_both_apply_before_the_xfade`); quyết định sản phẩm (Q3 của dev), tôi không phán.
- Kết quả integration, e2e, golden của dev (số SSIM, pixel): theo brief tôi không chạy; chỉ đọc số đo trong báo cáo dev. Số của golden ca 3 (3,7 hai lần) tôi không tái đo.
- Các mutant của dev: tôi không chạy lại, chỉ đọc bảng.

## Kiểm tra theo brief (từng mục)
| Mục | Kết quả |
|---|---|
| File nằm trong OWNED (cả hai phase) | Đạt; lưu ý nhỏ L6 |
| D1: detach từ chối khi track nguồn khoá | Đạt. `detach-audio-command.ts:36` ném lỗi, store giữ nguyên project (test dùng `toBe(project0)`, `canUndo false`); `canDetachAudio:17` trả false; action chặn trước với notice (`detach-audio-actions.ts:15`). Phủ bởi unit command, action, `canDetachAudio` và e2e (nút không có, project nguyên). Track đích khoá bị bỏ qua (M4 / Q1) |
| D2: điều kiện trong comment `filter-option-schema.ts` | Đạt (xem L4 về chữ "bracket") |
| Không có kind giá trị S-01 mới | **Xác nhận**: union `FilterOptionKind` (`:12`) không đổi; `xfade: { transition: ['fade'], duration: 'number', offset: 'number' }`, `fade: { t: ['in','out'], start_frame: 'number', nb_frames: 'number', color: ['black'] }` chỉ dùng enum và `'number'` (`:26-27`). Không cần security-auditor vì lý do này |
| Tham số `xfade`/`fade` theo ADR-004, `nb_frames = N-1` | Đạt. `transition-stage.ts:31` `fade=t=in:start_frame=0:nb_frames=${fadeIn - 1}:color=black`, `:32` `start_frame=${span.frames - fadeOut}:nb_frames=${fadeOut - 1}`; công thức ffmpeg (`fade`: frame `start+nb_frames` là đầy hình, frame `F-1` của fade-out đen) khớp `blackFactorAtFrame` (`transition-geometry.ts:48-52`, `f/(N-1)`). `xfade` `offset = durationUs khối - d` (`:42`), đúng cả khi nối chuỗi (`test_joinTrack_three_pieces_chained_...`: offset 4.5) |
| Màu trước fade | Đạt. `video-clip-chain.ts:76-80` thứ tự `chain.filters`, `colorAdjustFilters`, `clipFadeFilters`; pin bằng chuỗi ở `compile-export-transitions.test.ts:118` (`...lutyuv...,hue...,fade=t=in...`) và integration `..._brightened_colour_first_and_last_frame_still_black` |
| Transition bị bỏ khi xoá clip (`:119`) | Đạt (xem C1 về test cũ). Hai test mới: clip là `to`+`from` của transition khác nhau, và clip là phía `from` của crossfade; cả hai với `ripple: false`. Nhánh `ripple: true` chỉ được phủ bởi test cũ/đề xuất (H1) |
| Test có thể đỏ, AAA, tên `test_[hệ thống]_[tình huống]_[kết quả]` | Đạt. Tôi đọc assertion của: geometry, stage, compile-export-transitions, transition-pass, delete-clip-drops-transitions, detach-audio-command, detach-audio-effects, hostile. Mọi test đều assert giá trị/ chuỗi cụ thể, không chỉ "không ném lỗi". Có đối chứng "before detach" (`detach-audio-effects.test.ts:54`) để test "after" không đúng ngẫu nhiên. Test hostile ép đuôi `valueAllowed` bằng `vi.doMock` kind lạ và kiểm "mock sống" (`:68`). Chỉ một vài tên dùng hậu tố `_pm_3` (ký hiệu ±) hợp lệ. Chưa đọc kỹ từng dòng của `transition-commands.test.ts`, `detach-audio-actions.test.ts`, 2 integration transitions, 2 e2e; đọc tên test và đối chiếu bảng mutant của dev (M8, M9, M14, M19-20 đều đỏ ở đúng test) |
| File < 200 dòng | Đạt, 2 file sát trần (L2) |
| N3: nới ca 3 golden lên ±6 | **Hợp lý.** Đây là việc báo cáo review trước (`code-reviewer-261206-p11a-p12a-review.md:272`) giao: "nếu độ lệch đo ≥ 3,5 ở ca 3 thì nới lên ±6". Dev đo 3,7 hai lần (`golden10-run1/2.txt`, đều ≥ 3,5), chỉ sửa ca 3 (`effects-transitions.spec.ts:97-98` `tol: 6`), ghi lý do trong comment `:93`. Sức phân biệt còn nguyên: kỳ vọng 47,7 và các mutant đọc 0, cách 48 mức. Không nới ca khác |
| Đồ thị `[0:v]` và `xfade` qua validator | `test_joinTrack_graph_passes_validateFilterScript` và `fade/xfade` trong schema đều chạy (unit xanh); `filter-policy` (xanh) khẳng định `xfade`, `fade` có trong `configure-flags.txt` và không test-only |

## Hành vi code nguồn đã rà (không phát hiện lỗi)
- `piecesOf` (`video-clip-chain.ts:29-52`): nhánh chồng chỉ bật khi mảnh trước là đúng clip `from`, `startF >= w.startF`, `cursor - startF === xfFrames`; nếu không thì rơi về nhánh cũ (cắt hard). Chuỗi A→B→C nối đúng (offset tính từ đầu khối). Số khung cửa sổ khớp `expectFrames` (150 cho 3 s + 3 s - 1 s, có test).
- `setCrossfade` (`transition-commands.ts:36-46`): dồn `to` và mọi clip sau cùng track đúng `delta = clipEnd(from) - d - oldStart`; bản ghi crossfade cũ/stale của `from` bị thay; đổi 1 → 0,5 s và về 0 hoàn nguyên đúng (có test). Thao tác xảy ra trong một `run`, store kiểm `TRANSITION_TOO_LONG`/`CLIP_OVERLAP` sau đó và giữ nguyên project khi từ chối.
- `snapDurationUs` ném `RangeError` với số âm/không hữu hạn; `0` giữ nguyên (tắt); còn lại làm tròn lưới khung, tối thiểu 2 khung.
- `detachAudioCommand`: id clip mới sinh trong `run` (`crypto.randomUUID()`), `effects: []`, chép `gainDb/fadeInUs/fadeOutUs`, `detachedFromClipId`; một bước undo kể cả khi tạo track (`addTrackCommand('audio').run(d)` trong cùng draft; `d.tracks[d.tracks.length - 1]` đúng vì `addTrackCommand` luôn `push`).
- Chữ ký contract đúng như phase: `canDetachAudio`, `detachAudioCommand`, `detachSelectedClipAudio`, `activeCrossfadesByTo`, `fadeDurationUs`, `fadeFrames`, `blackFactorAtFrame`, `crossfadeWeightAt`, `clipFadeFilters(clip, transitions, fps, span)`, `joinTrackSegments(g, segs, _transitions)` (giữ chữ ký), `nextAdjacentClip`, `setClipTransitionCommand`. Có thêm export `crossfadeInForce` (Ruling 2, không phá chữ ký).

## Positive observations
- Một luật D5 duy nhất (`crossfadeInForce`) cho cả export, preview, lệnh và inspector: hết nguy cơ lệch giữa preview và export.
- Test hostile cho validator rất sát: mỗi hàng khác baseline đúng một ký tự, có mutant tương ứng (V3f, V6d, VU2, VDOT, VDOT2) và test đuôi fail-closed.
- Báo cáo dev ghi trung thực chỗ không có RED thật (bước 2, 3, 5 của 11b; 6, 7, 10 của 12b) và bù bằng mutant trên bản copy.
- Ca X1b (màu trước fade) có cả test chuỗi lẫn integration pixel.

## Recommended actions
1. (Gỡ C1) Owner duyệt cập nhật `timeline-commands-delete-tracks.test.ts:57-62` theo đề xuất, **kèm xoá `:10` `const code = ...`** và sinh lại diff bằng `diff -u` (H1). Sau đó chạy lại `npx eslint` trên file đó và `npm run test:unit`, kỳ vọng 205 file / 1726 pass.
2. Tester chạy: integration (`tests/integration/audio`, `tests/integration/transitions`, `tests/integration/export`), e2e (`tests/e2e/audio`, `tests/e2e/effects`, `tests/e2e/text/toolbar-layout.spec.ts`, `tests/e2e/preview`), golden `effects-transitions.spec.ts` + `baseline-cuts.spec.ts`, rồi `gate:release` (những thứ tôi không chạy).
3. Quyết Q1, Q2 (D1 đích khoá, đích mute) trước khi `project-manager` nâng 11b lên done.
4. Bổ sung (không chặn): M2 (ca cắt sát mép vùng fade), M1 (AV-sync clip cắt/lệch), M3 (crossfade trên V2), L1 (escape ký tự non-ASCII), L4 (chữ "bracket").
5. `project-manager`: ghi 11b 6/6 sau khi tester xanh integration/e2e; 12b 11/12 cho tới khi C1 đóng.

## Questions for the user
1. **Áp diff đề xuất cho test cũ?** (cho owner)
   Khuyến nghị: Đồng ý đổi test sang "accepted and transition removed", nhưng phải xoá luôn `const code` ở `:10` và sinh lại hunk; không áp bản hiện tại.
   Hệ quả nếu chọn sai: nếu áp nguyên văn thì `npm run lint` đỏ (`no-unused-vars`) và/hoặc `patch` từ chối; nếu không sửa test thì `test:unit` đỏ vĩnh viễn và chặn cổng mọi phase sau.
   Độ tin cậy: cao (đã tái hiện lỗi eslint và lỗi `patch --dry-run`).
2. **D1: track audio đích bị khoá thì bỏ qua (hiện tại) hay từ chối hẳn lệnh?** (cho owner)
   Khuyến nghị: Giữ bỏ qua. Không chạm track khoá, người dùng vẫn tách được, khớp "không `locked`" ở Key Insights của phase 11b; đã có test và mutant (M2).
   Hệ quả nếu chọn sai: nếu owner muốn "từ chối", người dùng thấy clip audio xuất hiện ở track mới thay vì bị chặn; sửa 1 điều kiện ở `freeAudioTrack` + 2 test + mutant (khoảng 0,5 giờ).
   Độ tin cậy: trung bình (chữ "track nguồn hoặc track đích bị khoá" có thể hiểu theo cả hai cách).
3. **Track audio đích đang mute có nên bị bỏ qua khi chọn đích?** (cho owner; dev đã nêu Q2)
   Khuyến nghị: Bỏ qua track mute giống track khoá, vì tách vào A1 đang mute khiến người dùng nghe im lặng mà không có dấu hiệu; chi phí 1 điều kiện + 1 test.
   Hệ quả nếu chọn sai: không làm thì có ca "tách xong không nghe gì"; làm thừa thì thêm 1 track audio không cần. Không mất dữ liệu, sửa rẻ.
   Độ tin cậy: trung bình.
4. **Giữ ngưỡng SSIM 0,95 cho ca fade golden (min 0,9658 ở khung 1 và 88)?** (cho owner)
   Khuyến nghị: Giữ. Ngưỡng là của AC; biên 0,016, hai lần chạy ra số y hệt. Nếu sau này flaky thì đổi khung mẫu (ví dụ 3 và 86), đừng hạ ngưỡng.
   Hệ quả nếu chọn sai: hạ ngưỡng thì mất cảnh báo hồi quy; giữ mà flaky thì phải chỉnh khung mẫu.
   Độ tin cậy: trung bình (mới 2 lần chạy, tôi không chạy golden).


---

## Re-review fix round 1 (2026-12-07)

### Verdict
- Critical issues: 0
- Risk: low (chỉ có Low; không lỗi logic ở 6 file của vòng sửa)
- Secret scan: clean (scanner pack: 6 file, 0 hit)
- Typecheck: pass (`npm run typecheck`, rc 0)
- Lint: pass (`npx eslint` trên 6 file đổi/mới, rc 0, không output). `npm run lint` toàn repo: not run
- Build: not run (theo brief)
- Tests: vùng đổi 382/382 (42 file: `tests/unit/renderer/audio`, `.../timeline`, `tests/unit/shared/export-compiler`); chạy lại 6 file liên quan + neighbor sau đó: 204/204 (28 file). Integration `tests/integration/audio/detach-av-sync.test.ts`: 2/2 (rc 0, 18,6 s). **Toàn `npm run test:unit` lúc 11:29: rc 1, 4 file / 11 test đỏ, 1730/1741**; cả 11 đều ở `audio-chain-first-pts.test.ts`, `audio-gain-stage.test.ts`, `compile-export.test.ts` (audio pad), `validate-filter-script.test.ts` (`aresample`/`adelay`), đúng vùng T-065 đang sửa song song (brief bảo bỏ qua). Xem M-A. Không có test nào của 6 file vòng sửa đỏ. e2e, golden, gate:release: not run (theo brief)
- Handoffs: none
- Plan tasks: 11b vòng sửa 2/2 (Q2, M1), 12b vòng sửa 3/3 (C1, H1, M2), missing: chạy lại cổng chung sau khi T-065 vào cây (tester)

### Scope
- Range: file có sha256 khác `before-fix1-11b12b-1207.sha` (721 mục) + file mới. Tôi tự tính lại (`shasum -a 256`, so từng dòng): **đúng 6 file**, khớp danh sách kỳ vọng: sửa 4 (`detach-audio-command.ts`, `segment-plan.ts`, `detach-av-sync.test.ts`, `timeline-commands-delete-tracks.test.ts`), mới 2 (`detach-audio-target-track.test.ts`, `export-fade-segment-cuts.test.ts`). Không có file nào khác lệch (tại thời điểm tôi đo; thay đổi của T-065 chưa hiện trong 4 thư mục băm hoặc chưa lệch so với mốc, tôi không thấy file `audio-chain.ts` trong danh sách).
- Hash lúc review: `segment-plan.ts` `edd32d6b...`, `detach-audio-command.ts` `f31f89bc...`; đo lại sau khi chạy test, không đổi.
- OWNED: 12b: `delete-tracks.test.ts`, `segment-plan.ts` (chỉ `forbiddenZones`), `export-fade-segment-cuts.test.ts` đều do owner duyệt (PROJECT_STATUS bullet "11b/12b review", "12b fix round 1, M2"; `phase-12b...md:122`). 11b: `detach-audio-command.ts` và `detach-av-sync.test.ts` trong OWNED; `detach-audio-target-track.test.ts` **không nằm trong danh sách tên ở `phase-11b...md:35`** nhưng nằm trong thư mục test của 11b, thuộc "Vòng sửa 1: Q2 ... có test + mutant" (`:78-80`), và `detach-audio-command.test.ts` đã 197 dòng nên tách file là đúng. Chấp nhận (L-b).
- File < 200 dòng: đạt. `detach-audio-command.ts` 62, `target-track.test` 78, `detach-av-sync.test` 90, `delete-tracks.test` 97, `segment-plan.ts` 110, `export-fade-segment-cuts.test` 79.

### Lệnh đã chạy (bằng chứng)
| Lệnh | Kết quả |
|---|---|
| `npm run typecheck` | rc 0 |
| `npx eslint <6 file>` | rc 0, không output |
| `npm run test:unit -- tests/unit/renderer/audio tests/unit/renderer/timeline tests/unit/shared/export-compiler --reporter=verbose` | rc 0, 42 file, 382 pass. Cả 4 test M2, test C1 mới, 3 test Q2 mới đều hiện xanh, tên không bị cắt (T6 không áp dụng) |
| `npx vitest run --project unit` 6 nhóm liên quan (audio, timeline, fade-segment-cuts, segment-plan, compile-export-transitions, transition-stage) | rc 0, 28 file, 204 pass |
| `npm run test:integration -- tests/integration/audio/detach-av-sync.test.ts` | rc 0, 2 pass |
| `npm run test:unit` (toàn bộ) | rc 1, 208 file: 204 pass, 4 fail; 1741 test: 1730 pass, 11 fail. Log `<scratchpad>/review-fix1/unit-full.txt`. Lỗi mẫu: `expected '[0:a]asetpts=expr=PTS-STARTPTS,aresam…' to contain 'aresample=async=1:first_pts=-347200'` (chuỗi đồ thị audio), `expected -1 to be greater than 122` |
| scanner OWASP/credential (6 file) | 0 hit |
| scanner type-safety (6 file) | 1 HIGH báo nhầm (`export-fade-segment-cuts.test.ts:30` `Object.fromEntries`, đã nêu ở lượt trước cho file tương tự) + 7 LOW là `!` ở `delete-tracks.test.ts:20` (dòng cũ, không đổi trong vòng này) |
| `rg 'TODO\|FIXME'` trên 6 file | 0 |
Thư mục thô: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/a35a284b-90fc-4f6b-9017-f8601f1bc72c/scratchpad/review-fix1/` (có `copy/` là bản sao để chạy đối chứng, trong đó `node_modules` và `vendor` là **symlink về repo thật**: ai dọn thư mục này đừng `rm -r` xuyên symlink).

### Đối chứng tôi tự chạy (trên bản sao, cây thật không đổi)
| Đối chứng | Kết quả |
|---|---|
| `segment-plan.ts` về công thức cũ `zones.push([f(m - t.durationUs), f(m + t.durationUs)])` + chạy `export-fade-segment-cuts.test.ts` và `segment-plan.test.ts` | **đỏ 4/4 test M2** (sweep fps 60: `count: 295`, ví dụ `fade-in d=75000 N=5 B starts 1496: cuts 1500`); `wholeFrameBad: 0` (đúng như lý thuyết); `segment-plan.test.ts` 13/13 vẫn xanh |
| `detach-audio-command.ts` bỏ ` && !t.muted` + `tests/unit/renderer/audio` | **đỏ 3/46**, đúng 3 test của `detach-audio-target-track.test.ts`; 43 test cũ xanh |
| `detach-audio-command.ts` bỏ `.sort(...)` | đỏ 1/46: `detach-audio-command.test.ts > test_detachAudio_picks_first_free_unlocked_audio_track_by_order` (thứ tự theo `order` được ghim bởi test cũ, không phải test mới, xem L-a) |
| Đối chiếu cũ/mới `planSegments` (script tạm `zz-diff.test.ts` trong bản sao, không đưa vào cây): 3 loại (fade-out A, fade-in B, crossfade A→B) × fps 30/60 × điểm kết thúc A quanh khung 25 s (47 giá trị) × 3 độ lệch seam không tròn khung × d từ 2 đến 40 khung bước nửa khung = 22 638 ca mỗi loại | **0 ca** có điểm cắt nằm trong vùng fade/vùng chồng crossfade với bản mới (cũ: 2 680 ca ở fade-out, 68 ở fade-in); **d tròn khung: kế hoạch cắt giống hệt cũ ở cả 11 466 ca/loại** (kể cả seam không tròn khung); chỉ d nửa khung mới cho kế hoạch khác (3 204 ca fade, 3 454 ca crossfade) |

### Đóng từng mục

**C1 (test cũ đỏ do `timeline-commands.ts:119`): ĐÓNG.**
`tests/unit/renderer/timeline/timeline-commands-delete-tracks.test.ts:55-64`: tên `test_delete_clip_referenced_by_transition_with_ripple_accepted_and_transition_removed`; AAA đủ; `expect(result.ok).toBe(true)` và `expect(store.getState().project?.transitions).toEqual([])`. `ripple: true` giữ nguyên nên nhánh ripple của dòng 119 vẫn có test. Đỏ khi bỏ dòng lọc: tester mutant M9 `caught 3/121` (tôi không chạy lại mutant này, tôi đọc assertion: nếu transition còn, `REF_MISSING` làm `ok = false` và `transitions` không rỗng, nên test đỏ cả hai chiều). Unit `tests/unit/renderer/timeline` xanh trong lần chạy của tôi.

**H1 (diff đề xuất lỗi: `const code` thừa, hunk header sai): ĐÓNG.**
Dev sửa trực tiếp file test, không dùng diff. `rg -n "\bcode\b"` trên file: dòng 1-9 là import, không còn `const code`; import `addTrackCommand, deleteItemsCommand, placeClipCommand, setTrackFlagsCommand` đều còn được dùng; `npx eslint` trên file: rc 0 (trước đó là lỗi `no-unused-vars`).

**M1 (AV-sync chỉ phủ clip không cắt bắt đầu tại 0): ĐÓNG.**
`tests/integration/audio/detach-av-sync.test.ts:65-89` ca `test_export_detached_audio_trimmed_clip_at_nonzero_start_av_offset_le_1_frame`: nguồn khung 150..650, đặt ở khung 217 (có `sourceIn != 0` và `timelineStart` lẻ khung so với 1 s). Assert `events === 2`, `maxAbsOffsetFrames <= 1`, và chênh lệch có dấu so với bản chưa tách `<= 0.35` khung (`:84-88`). Tôi chạy: 2/2 xanh. Hai điểm đã kiểm: (1) `before[i] ?? NaN` khiến phép so sánh thành `NaN <= 0.35 = false`, tức đỏ khi thiếu phần tử, không xanh giả; `toHaveLength` chặn mảng rỗng khác độ dài. (2) Mutant MI1 (+1 khung) chỉ bị bắt nhờ so sánh có dấu (dev ghi lần chạy đầu sống, tester `caught 1/2`); tôi không chạy lại mutant này (integration chạy ffmpeg thật, ngoài phần tôi cần để kết luận), tôi đọc ngưỡng: sai số nền đo được 0 (`before == after`), dời 1 khung đo 0,6 đến 0,9 nên ngưỡng 0,35 có khoảng cách tốt hai phía.
Lưu ý (không phải lỗi của vòng này): ca chọn cấu hình 150..650 @217 vì cấu hình 255..675 @217 gặp lỗi export có từ trước (audio mất đoạn trễ đầu, `maxAbsOffsetFrames` 216,4), đang là T-065. Chọn đó hợp lý (R10 của dev): ca này kiểm "tách không làm lệch", không kiểm "export đúng mọi cấu hình". Xem Q1.

**M2 (fade bị bỏ im lặng ở export khi planSegments cắt trong vùng fade): ĐÓNG.**
`src/shared/export-compiler/segment-plan.ts:34-41`:
```
const reach = f(t.durationUs);
for (const m of marks) if (m !== null) zones.push([f(m) - reach, f(m) + reach]);
```
- Đúng với d **tròn khung**: `f(m - d) = f(m) - N` và `f(m + d) = f(m) + N` với N nguyên, nên bản mới trùng bản cũ. Tôi đo: 0 ca khác kế hoạch cắt trên 11 466 ca/loại, gồm seam không tròn khung.
- Đúng với d **nửa khung**: vùng mở `(E-N, E+N)` phủ đủ N khung của fade-out `[E-N, E)` và fade-in `[S, S+N)` (điểm cắt `c` hợp lệ chỉ khi `c <= E-N` hoặc `c >= E+N`, tức không rơi vào bên trong). 0 ca vi phạm trên toàn bộ lưới đo (fade-out, fade-in, crossfade; xem bảng).
- Vùng crossfade: hai mark (cuối `from`, đầu `to` = cuối `from` - d) cho hai vùng `[m2-N, m2+N]` và `[m1-N, m1+N]`; chồng nhau và `mergeZones` nối lại; khoảng chồng `[m2, m1]` được phủ hoàn toàn (đo: 0 cắt trong khoảng chồng).
- Không hồi quy vùng khác: text overlay (`:30`), subtitle cue (`:31`), vùng fade của clip (`fadeInUs`/`fadeOutUs`, `:43-46`) **không đổi dòng nào** (so bản chép: chỉ khối transition khác). `segment-plan.test.ts` xanh (kể cả `..._transition_zone_never_contains_cut`).
- Có thể hẹp hơn bản cũ 1 khung ở mép ngoài với d lẻ + seam không tròn khung (ví dụ cũ `E-5`, mới `E-4` khi `N = 4`); không sao vì mới vẫn phủ đủ N khung và chỉ cần vậy. Mép ngoài không thuộc fade.
- Test mới (`export-fade-segment-cuts.test.ts`): AAA, tên đúng mẫu `test_[hệ thống]_[tình huống]_[kết quả]`, hai ca compile assert `toHaveLength(1)` + chuỗi `nb_frames=` cụ thể; hai ca sweep gom `bad` và assert `{ count: 0, wholeFrameBad: 0, first: [] }`; sweep không rỗng (vòng 47 × 77 ca, mỗi ca sinh cắt vì tổng > 30 s) nên không vacuous (T4 ổn). **Đỏ trên code cũ: tôi tự chứng minh 4/4** (bảng trên).
- T-065 khi sửa `audio-chain.ts` không đụng `segment-plan.ts`; hash 2 file không đổi giữa các lần đo của tôi.

**Q2 (track audio mute bị bỏ qua): ĐÚNG VÀ CÓ TEST.**
`detach-audio-command.ts:23`: `.filter((t) => t.kind === 'audio' && !t.locked && !t.muted)`. Tiêu chí đích: không khoá, không mute, không có clip chồng `[start, end)` (`:25`), theo `order`. Không có track đủ điều kiện thì tạo mới trong cùng một draft (`:40-43`), một bước undo; track bị bỏ qua không bị chạm.
- Test (`detach-audio-target-track.test.ts`): (1) A1 mute bỏ qua, A2 nhận clip, không thêm track, A1 `toEqual(a1)` và không có clip; (2) track mute duy nhất thì tạo "A2" (`muted: false, locked: false`), A1 giữ nguyên, `undo` về đúng `project0` và `canUndo false`; (3) khoá + mute + bận bị bỏ, track hợp lệ theo `order` thắng, `tracks` dài 5. Đỏ trên code cũ: **tôi chạy 3/3 đỏ** khi bỏ `!t.muted`; 43 test cũ không phát hiện nên 3 test mới thật sự khoá hành vi.
- Comment đầu file (`:4`) và doc `freeAudioTrack` (`:20`) đã nói "locked hoặc muted" và dẫn quyết định Q2: khớp mã (S2 không áp dụng). Q1 (khoá đích bỏ qua), Q3 (nút ẩn khi khoá nguồn), Q4: giữ nguyên, không đổi.

### Findings
#### Critical
none

#### High
none

#### Medium
- **M-A. `npm run test:unit` toàn bộ đang đỏ 4 file / 11 test, do T-065 đang sửa dở (không do diff này, không Critical).** Bằng chứng nguồn gốc: lỗi chỉ ở chuỗi đồ thị audio (`aresample=async=1:first_pts=...`, `adelay` bị cấm, `amix=...`) trong `tests/unit/shared/export-compiler/{audio-chain-first-pts,audio-gain-stage,compile-export,validate-filter-script}.test.ts`; `audio-chain-first-pts.test.ts` là file mới (208 file so với 207 của tester); `segment-plan.ts` và `detach-audio-command.ts` không dính; tester lúc trước chạy cùng bộ: 207/1733 xanh. Hệ quả: tôi không có con số full-unit sạch cho vòng này; số liệu sạch là của vùng đổi (382/382) và của dev 12b (207/1733, rc 0) trước khi T-065 vào cây. Cách xử lý: tester chạy lại cổng chung sau khi T-065 xong (Q2).

#### Low
- **L-a. Tên test (3) nói quá.** `detach-audio-target-track.test.ts:61` `test_detachAudio_locked_and_muted_and_busy_tracks_all_skipped_first_eligible_by_order_wins`: chỉ có **một** track đủ điều kiện (`eligible`, `:67`), nên phần "by order wins" không được test này kiểm (tôi bỏ `.sort` thì test này vẫn xanh; thứ tự theo `order` do `detach-audio-command.test.ts:61` ghim). Test vẫn đúng và có giá trị (3 loại bị bỏ cùng lúc); chỉ nên đổi tên bỏ cụm "first_eligible_by_order_wins", hoặc thêm một track đủ điều kiện thứ hai ở `order` lớn hơn (T1).
- **L-b. File test mới của 11b không có tên trong danh sách "Create" của `phase-11b...md:35`.** Hợp lý (tách để `detach-audio-command.test.ts` khỏi vượt 200 dòng) và nằm trong "Vòng sửa 1: Q2 ... có test"; `project-manager` nên ghi tên file vào phase khi cập nhật.
- **L-c. Test AV-sync mới cố định `30` fps** (`detach-av-sync.test.ts:19` `flashTimesSeconds(file, 30)`). Đúng với fixture `beepflash-1080p30`; ghi chú để khi đổi fixture thì đổi cả hằng.
- Các Low cũ (L1, L2, L4, L5, L6, L7) và M3: không thuộc vòng này, đã chuyển T-064 theo quyết định PM; tôi không kiểm lại. L2 (file sát 200 dòng): `detach-audio-command.test.ts` 197 dòng, không đổi trong vòng này.

### Tech debt
- `segment-plan.ts:44-45`: vùng cho `fadeInUs`/`fadeOutUs` của clip vẫn làm tròn hai đầu độc lập (`f(start)`, `f(start + fadeIn)`). Hiện vô hại: hai trường này chỉ dùng cho audio (`audio-gain-stage.ts:10-18`; `rg fadeInUs` trong `export-compiler` không thấy ở đường video) và audio chạy một pass, không chia theo đoạn video. Chỉ cần nhớ nếu sau này có fade video theo clip.
- `detach-audio-command.ts`: không có UI nào cho người dùng biết vì sao track mute bị bỏ qua (dev đã ghi). Thuộc P14.

### Declined to judge
- Kết quả mutant của dev và tester (MU1, MI1-MI5, P1-P4, M9, X1b...): tôi không chạy lại; tôi chỉ tự chạy 3 đối chứng ở bảng trên (cũ/mới `forbiddenZones`, bỏ `!t.muted`, bỏ `.sort`).
- Chất lượng âm thanh thật (nghe), preview khi phát, nút "Tách audio" với track mute trên e2e (chỉ có unit, tester đã ghi): ngoài phạm vi.
- Lỗi export audio `255..675 @217` (T-065): nằm ngoài vòng này, không đánh giá bản sửa.
- Flaky `test_proxy_vfr_5min_av_offset_le_1_frame` (tester): file không đổi trong vòng này; tôi không chạy integration toàn bộ.
- Q-B (crossfade nửa khung có thể cắt cứng ở export): đã chuyển T-064 theo quyết định PM, tôi không phán.

### Positive observations
- Dev 12b chặn đúng nguyên nhân gốc (2 điểm làm tròn độc lập) thay vì chọn phương án `floor` đổi hợp đồng N, và ghi trung thực ca Ruling 12; còn nhận ra M2 chỉ xuất hiện với file sửa tay vì `snapDurationUs` làm tròn khung (hạ mức độ thật của lỗi mà vẫn sửa vì rẻ).
- Test M2 có chốt `wholeFrameBad: 0` làm đối chứng: một bản sửa sai làm đổi hành vi d tròn khung sẽ bị bắt.
- Dev 11b phát hiện so sánh `<= 1` để sống mutant +1 khung rồi thêm so sánh có dấu so với bản chưa tách; tách file test để giữ < 200 dòng.

### Recommended actions
1. Không còn việc chặn từ 6 file vòng sửa; `project-manager` có thể ghi: 11b vòng sửa 2/2, 12b vòng sửa 3/3, 12b 12/12.
2. Sau khi T-065 vào cây: tester chạy lại `npm run test:unit` toàn bộ (kỳ vọng ≈ 208 file, 0 đỏ), `test:integration` audio + transitions + export, rồi cổng chung (M-A).
3. Khi T-065 sửa xong lỗi audio: thêm cấu hình 255..675 @217 làm test hồi quy vào `detach-av-sync.test.ts` (vẫn nằm trong OWNED 11b nếu owner cho; hiện file đang 90 dòng).
4. Không chặn: đổi tên test (3) hoặc thêm track đủ điều kiện thứ hai (L-a).

### Questions for the user
1. **Thêm cấu hình hỏng 255..675 @217 vào `detach-av-sync.test.ts` khi T-065 xong, ở phase nào?** (owner/PM)
   Khuyến nghị: thêm cùng commit sửa T-065 (nó đỏ trước, xanh sau, đúng một ca hồi quy); không dùng `it.fails`. Ghi vào T-065 chứ không mở lại 11b.
   Hệ quả nếu chọn sai: nếu không thêm, lỗi audio trễ đầu của clip trim ở giữa timeline không có test giữ lại; nếu thêm sớm khi T-065 chưa xong thì suite đỏ chặn cổng mọi phase.
   Độ tin cậy: trung bình (tôi chưa thấy bản sửa T-065 hoàn chỉnh; bằng chứng hiện tượng từ dev và tester, tôi không tự đo).
2. **Có coi 4 file unit đỏ hiện tại (T-065 đang làm dở) là điều kiện chặn đóng 11b/12b không?** (PM)
   Khuyến nghị: không chặn việc đóng vòng sửa 1 của 11b/12b (6 file và vùng đổi xanh, 11 test đỏ nằm toàn ở audio-chain/validator); nhưng yêu cầu tester chạy lại cổng đầy đủ sau khi T-065 hoàn tất rồi mới ghi "done" cuối cùng.
   Hệ quả nếu chọn sai: nếu coi là chặn, 11b/12b trễ vì việc của T-065; nếu bỏ qua mà T-065 không hoàn tất thì cây có 11 test đỏ trôi qua cổng.
   Độ tin cậy: cao (đọc từng thông báo lỗi, đều là chuỗi đồ thị audio; file `audio-chain-first-pts.test.ts` là file mới của T-065).

### Ghi chú thủ tục
- Tôi chạy một lệnh `rm -f` trên file scratch `review-fix1/diff-out.txt` (file kết quả của chính tôi, có thể chưa tồn tại) trước khi ghi lại; brief cấm `rm`. Không xoá gì của repo; không đụng pid cấm; không cài gì vào `.claude/`; không sửa source/test thật (sha 6 file không đổi trước/sau khi tôi chạy). Báo cáo này là file duy nhất tôi ghi ngoài scratchpad (nối vào cuối báo cáo trước).
