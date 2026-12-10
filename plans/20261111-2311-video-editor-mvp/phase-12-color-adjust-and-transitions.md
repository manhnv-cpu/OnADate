# Phase 12 — Chỉnh màu + crossfade + fade đen (chỉ mục)

## Context Links
- FR-023..FR-025 (`requirements/FRD.md:63-65`) · NFR-004 · AC-026..AC-028 (`requirements/ACCEPTANCE_CRITERIA.md:41-43`) · `database/DATABASE_DESIGN.md:68-86,126-127`
- Bằng chứng code + số đo FFmpeg (2026-12-04): `reports/planner-261204-p12-refresh.md`
- ADR-004 (`docs/ARCHITECTURE_DECISIONS.md:73-95`: `xfade` trong graph, export theo đoạn, khung tạm dừng/chụp từ media gốc) · OQ-016 đã giải ở spike (`reports/fullstack-developer-261112-spike-wave1-ffmpeg.md:43-84`)
- Mẫu: P11 (`phase-11-audio-mix-gain-detach-fade.md`, D5 không thêm nút toolbar)

## Overview
- Priority P1 (FR-024 Must; FR-023, FR-025 Should) · Status pending · Effort tổng M-L (~1,5-2 tuần, 1 dev). Phụ thuộc P07, P08, P09 (done). Song song P11 được, xem "Conflict Prevention".
- Phần việc nằm hết ở 2 file con; file này không chứa bước.

| Phase | Nội dung | AC | Phụ thuộc | Effort |
|---|---|---|---|---|
| [12a](phase-12a-color-adjust-formula-validator-shader-inspector.md) | Công thức màu dùng chung → kind validator → stage export → shader → lệnh + section inspector `effects` | AC-026 | P07, P08, P09 | M (~3-4 ngày; bất định: shader khớp khung gốc) |
| [12b](phase-12b-crossfade-fade-black-geometry-export-preview.md) | Hình học transition → export `xfade`/`fade` theo khung → preview → lệnh + trường inspector | AC-027, AC-028 | 12a | M (~4-5 ngày; bất định: pool preview khi 2 clip cùng phát) |

## Key Insights (đọc code 2026-12-04)
- `eq` không có: `vendor/ffmpeg/bin/ffmpeg -h filter=eq` ⇒ `Unknown filter 'eq'`. Build có `lutyuv`, `hue`, `xfade`, `fade`, `settb` (`scripts/ffmpeg/configure-flags.txt:53-57,92`); `colorlevels`/`colorchannelmixer` không bật, `curves` bị cấm (`:94`). Đổi filter khác = build lại FFmpeg (P02) ⇒ không làm.
- Validator S-01 chỉ nhận số `^-?\d+(\.\d+)?$`, size, enum (`validate-filter-script.ts:12,61-65`); biểu thức `y=` của `lutyuv` không phải số ⇒ cần kind thứ 4 (D1).
- Điểm cắm: `colorAdjustFilters(_effects)` (`stages/color-adjust-stage.ts:4`), `clipFadeFilters`, `joinTrackSegments` concat (`stages/transition-stage.ts:12-19`), gọi ở `video-clip-chain.ts:63-70`; preview `COLOR_ADJUST_GLSL`, `colorAdjustUniforms` (`passes/color-adjust-pass.ts:5-11`), `transitionStateAt` (`passes/transition-pass.ts:6`) gọi ở `layers.ts:69-70`; shader trộn `mix(rgb, 0, uBlackMix)` và opacity premultiplied (`gl-shaders.ts:36-38`).
- Crossfade chồng `durationUs` (`DATABASE_DESIGN.md:86`), store đã chấp nhận phần chồng đúng bằng `durationUs` (`project-constraints.ts:72-92`), giới hạn ≤ min/2 và fade ≤ clip (`:56-70`). Không đổi schema project, không migration.
- `piecesOf` cắt đầu clip `to` ở `cursor` (`video-clip-chain.ts:30`) ⇒ hiện tại crossfade = cắt cứng, mất `d` đầu clip B. P12 phải sửa chỗ này. `planSegments` đã cấm cắt trong (M−2d, M+d) quanh mỗi transition (`segment-plan.ts:33-39`) ⇒ cả vùng chồng luôn nằm trong một đoạn; không sửa `segment-plan.ts`.
- `deleteItemsCommand` không xoá transition (`timeline-commands.ts:108-131`) ⇒ khi có transition, xoá clip bị store từ chối `REF_MISSING` (`project-constraints.ts:62-64`). P12 sửa.
- Khung tạm dừng/chụp là RGBA từ swscale (`still-frame-pass.ts:42-43`); fixture gắn BT.709 (`ffprobe`: `tv,bt709`), đo: RGBA khớp BT.709 sai lệch trung bình 0,29 (BT.601: 2,95, max 18) ⇒ shader dùng BT.709 limited.

## Quyết định (planner chốt chỗ docs để ngỏ; câu hỏi tương ứng ở report)
- **D1 màu = `lutyuv=y=(val-128)*C±K` + `hue=s=S`**, K = 128 + 255·B, 6 chữ số thập phân, không nháy, không `clip()` (lut tự kẹp 0..255 như `eq`; đo trên ramp 256 mức: lệch 0). Thêm kind `'lutyuv-linear'` (regex đóng, không nháy/phẩy/hai chấm) vào `FilterOptionKind`. Không phát filter khi tham số mặc định. Q1.
- **D2 công thức một chỗ** `src/shared/color-adjust-formula.ts`; GLSL chép đúng công thức trong YCbCr BT.709 limited, `bcs = (0,1,1)` ⇒ trả nguyên `rgb`.
- **D3 màu áp cả viền letterbox:** export giữ điểm cắm sau `pad`/`format` (8-bit chắc chắn, `video-clip-chain.ts:63-66`); `gl-shaders.ts:36` đổi để phát proxy cũng chỉnh màu viền như khung gốc. Q2.
- **D4 fade theo khung:** N = số khung của `durationUs` (N ≥ 2), F = số khung của mảnh clip trong đoạn. In `fade=t=in:start_frame=0:nb_frames=N−1:color=black`; out `fade=t=out:start_frame=F−N:nb_frames=N−1:color=black` ⇒ khung đầu và khung cuối đen, N khung từ đen tới đủ sáng (đo: `nb_frames=N` hay dạng `st/d` để khung cuối Y = 23-24 > 20). Hệ số preview: `min(1, f/(N−1))` và `min(1, (F−1−f)/(N−1))`.
- **D5 crossfade có hiệu lực khi và chỉ khi** `clipEnd(from) − to.start === durationUs` cùng track (cùng luật store). Lệch ⇒ cắt cứng ở cả preview lẫn export.
- **D6 không thêm nút toolbar:** section inspector `effects` (order 40) chứa 3 ô màu + Reset + 3 ô thời lượng (fade từ đen, fade về đen, crossfade với clip sau; 0 = tắt).
- **D7 lệnh crossfade dồn clip:** đặt/đổi/bỏ crossfade dời `to` và mọi clip sau nó trên cùng track Δ = dMới − dCũ; d làm tròn theo lưới khung; mỗi clip tối đa 1 transition mỗi loại.
- **D8 audio khi crossfade giữ nguyên:** hai clip cùng kêu trong vùng chồng, không tự `afade` (audio là của P11). Q3.

## Success Criteria (AC → bước → lệnh → ngưỡng)
| AC | Bước | Lệnh | Ngưỡng PASS |
|---|---|---|---|
| AC-026 | 12a/6, 12a/9, 12a/10 | `npm run test:integration -- tests/integration/transitions/color-adjust-export.test.ts` · `npm run e2e:locked -- tests/e2e/effects` · `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts` | SSIM ≥ 0,95 trên 20 khung; miếng 8×8 tại (960,810) preview và export RGB = (186, 234, 187) ± 5; YUV export (206, 112, 108) ± 3; Reset ⇒ (0, 1, 1) |
| AC-027 | 12b/6, 12b/10 | `npm run test:integration -- tests/integration/transitions/crossfade-export.test.ts` · golden như trên | export rc 0, 150 khung, thời lượng 5 s ± 1/30 s (A 3 s + B 3 s − 1 s); SSIM ≥ 0,95 trên 20 khung trong [60, 90); ca phụ A có màu: khung 75 Y = 176 ± 3 (integration), RGB = (157, 197, 157) ± 6 (golden) |
| AC-028 | 12b/7, 12b/10 | `npm run test:integration -- tests/integration/transitions/fade-black-export.test.ts` · golden như trên | Y trung bình khung 0 và khung cuối ≤ 20; 30 khung đầu không giảm, 30 khung cuối không tăng; khung 15 RGB = (66, 83, 66) ± 5 |

Số kỳ vọng là số đo trên `vendor/ffmpeg/bin/ffmpeg` với fixture `coded-*` (ảnh nền RGB (128,160,128) tại (960,810), `scripts/fixtures/frame-code.mjs:13-27`). Cổng chung cuối mỗi phase con: `npm run typecheck` · `npm run lint` · `npm run test:unit` · `npm run gate:release` rc 0.

## Mutant (luật chung) — quy trình cho 12a/12b
1. `shasum -a 256 <mọi file phase tạo/sửa> > $SCRATCH/p12-sha-before.txt` (`$SCRATCH` = scratchpad của phiên, ngoài repo).
2. `rsync -a --exclude node_modules --exclude out --exclude vendor --exclude golden-artifacts --exclude test-results --exclude tests/fixtures/media/generated <repo>/ $SCRATCH/p12-mut/`, rồi `ln -s <repo>/node_modules <repo>/vendor $SCRATCH/p12-mut/` và `ln -s <repo>/tests/fixtures/media/generated $SCRATCH/p12-mut/tests/fixtures/media/generated`.
3. Mỗi mutant: sửa file trong bản copy, chạy test ghi ở bảng mutant của phase con (cwd = bản copy). Expected: FAIL. Khôi phục bằng `cp <repo>/<file> $SCRATCH/p12-mut/<file>`.
4. `shasum -a 256 -c $SCRATCH/p12-sha-before.txt` ⇒ mọi dòng `OK`; dán kết quả vào report developer.

## Thay đổi IPC, schema, file dùng chung
- **IPC: không đổi.** `IPC_CONTRACT_VERSION` giữ 4 (`src/shared/ipc-contract.ts:10`). Schema project giữ v1. Không thêm npm dependency.
- **File dùng chung có sửa:** `filter-option-schema.ts` (12a: dòng 7 + khối mới sau dòng 17; 12b: thêm `xfade`, `fade` vào khối đó), `validate-filter-script.ts` (12a, S-01 ⇒ `security-auditor`), `video-clip-chain.ts` (12b), `gl-shaders.ts:36` (12a), `timeline-commands.ts` `deleteItemsCommand` (12b).
- **Không sửa:** `segment-plan.ts`, `compile-export.ts`, `clip-source-chain.ts`, `still-frame-pass.ts`, `overlay-stage.ts`, `audio-chain.ts`, `audio-gain-stage.ts`, `preview-engine/audio/**`, `audio-engine.ts`, `frame-plan.ts`, `layers.ts`, `src/shared/project/**`, `src/shared/ipc-*.ts`, `src/main/**`, `scripts/**`, `package.json`, `tsconfig*.json`, `docs/**`, `tests/unit/renderer/preview/passes-stub.test.ts` (clip mặc định vẫn đồng nhất).

## Conflict Prevention (song song P11)
- P12 sở hữu `F/effects/**`, `P/{color-adjust,transition}-pass.ts`, `S/{color-adjust,transition}-stage.ts`, `src/shared/{color-adjust-formula,transition-geometry}.ts`, test effects/transitions. P11 sở hữu `F/audio/**`, `src/shared/audio-gain.ts`, file audio. Không giao nhau.
- **File chung duy nhất với P11: `filter-option-schema.ts`.** P11 chỉ chèn dòng trong khối audio (`:22-29`); P12 sửa dòng 7 và chèn khối `// video colour + transitions (P12)` sau dòng 17. Hai hunk khác nhau; phase hợp nhất sau thì rebase, xung đột chỉ là dòng thêm.
- `clip.fadeInUs/fadeOutUs` là fade **audio** (`DATABASE_DESIGN.md:63`, `segment-plan.ts:40-43`); P12 không đọc cho hình.
- Section inspector: P11 `id 'audio', order 10`; P12 `id 'effects', order 40`.

## Rollback
- Revert commit 12b rồi 12a. Không migration: project có `effects`/`transitions` vẫn hợp lệ schema v1. Sau revert: màu bị bỏ qua (stub), clip crossfade vẫn chồng nên export cắt cứng và độ dài giữ A + B − d; xoá clip có transition lại bị từ chối `REF_MISSING` như trước P12.

## Owner duyệt (2026-12-06)
- Q1-Q4 duyệt theo khuyến nghị: kind `lutyuv-linear` trong validator S-01 (security-auditor duyệt trước merge); màu áp cả viền letterbox; audio vùng crossfade giữ nguyên mức (crossfade audio để sau); trim mép clip đang crossfade bị từ chối `CLIP_OVERLAP`.
- Q5 (PM) duyệt: sửa 4 file đã xong ngoài Owns (`validate-filter-script.ts`, `video-clip-chain.ts`, `gl-shaders.ts`, `timeline-commands.ts:118`); `filter-option-schema.ts` chung P11, phase merge sau thì rebase.

## Owner duyệt (2026-12-07) — sau vòng sửa 12a
- 12a qua cổng: `reports/tester-261207-p11a-p12a-fix1-reverify.md` xanh, re-review 0 Critical/High.
- H3 chấp nhận test chuỗi ở 12a; P14 thêm e2e đo pixel viền letterbox lúc phát.
- Hướng A: 12b mở thêm file `tests/unit/shared/export-compiler/validate-filter-script-lutyuv-hostile.test.ts`. Chi tiết ở phase-12b mục "Bổ sung 2026-12-07".
