# Phase 11 — Audio: nhạc nền, gain clip/track, mute, tách audio, fade (chỉ mục)

## Context Links
- FR-019..FR-022 (`requirements/FRD.md:55-58`) · NFR-005 · AC-022..AC-025 (`requirements/ACCEPTANCE_CRITERIA.md:37-40`) · `database/DATABASE_DESIGN.md:50-63,128`
- Bằng chứng code + chỗ plan cũ lệch code: `reports/planner-261203-p11-refresh.md` (đọc code ngày 2026-12-03)
- ADR-004 (`docs/ARCHITECTURE_DECISIONS.md:77`, đồ thị export đã gồm `volume/afade/amix`) · `docs/TECHNICAL_DESIGN.md:56,100,110` · contract v4 (`docs/API_CONTRACT.md:12`)
- `PROJECT_STATUS.md:65`: đo audio bằng giải mã PCM rồi tính trong JS (không `astats`/`metadata`)

## Overview
- Priority P0 (FR-019..021 Must, FR-022 Should) · Status pending · Effort tổng M (~1,5 tuần, 1 dev). Phụ thuộc P07, P08 (done). Chạy song song P12 được, xem "Conflict Prevention".
- Phần việc nằm hết ở 2 file con; file này không chứa bước.

| Phase | Nội dung | AC | Phụ thuộc | Effort |
|---|---|---|---|---|
| [11a](phase-11a-gain-fade-shared-formula-export-preview-inspector.md) | Công thức gain/fade dùng chung → stage export → preview → lệnh + inspector; helper đo PCM | AC-022, AC-023, AC-025 | P07, P08 | M (~4-5 ngày; bất định: mức AAC ở 10 ms đầu, đo ở 11a/7) |
| [11b](phase-11b-detach-audio-command-inspector-av-sync.md) | Lệnh tách audio → preview/export không phát đôi → nút inspector → AV sync | AC-024 | 11a | S-M (~2-3 ngày) |

## Key Insights (đọc từ code 2026-12-03)
- Mute đã chạy ở cả hai đường: `buildTimelineIndex` bỏ clip trên track `muted` và clip video `audioEnabled=false` khỏi `audioLane` (`src/shared/project/timeline-index.ts:102-107`), preview dùng cùng luật (`src/renderer/preview-engine/frame-plan.ts:54-59`). P11 chỉ kiểm, không viết lại.
- Nhạc dài hơn timeline đã bị cắt ở P08 (`timelineDurationUs` bỏ clip audio khi có hình, `timeline-index.ts:142-155`; `apad,atrim=end=` ở `audio-chain.ts:28`). AC-022 chỉ cần test.
- Điểm cắm có sẵn: `audioGainFilters(_clip, _track): string[]` rỗng (`stages/audio-gain-stage.ts:4`), gọi trước `adelay` (`audio-chain.ts:24`); `clipGainAt(p, clip, tUs)` trả 1 (`preview-engine/audio/audio-gain-plan.ts:5`), gọi mỗi khung (`frame-renderer.ts:76`).
- Schema S-01 chưa có `volume`, `afade` (`filter-option-schema.ts:22-29`); giá trị phải là số `^-?\d+(\.\d+)?$` (`validate-filter-script.ts:12`) ⇒ `volume=volume=-6dB` bị từ chối, phải ghi hệ số tuyến tính. Build FFmpeg đã bật `volume`, `afade`, `volumedetect` (`scripts/ffmpeg/configure-flags.txt`, khối "Audio chain").
- Trường dữ liệu có sẵn từ P01: `Clip.gainDb/audioEnabled/detachedFromClipId/fadeInUs/fadeOutUs`, `Track.gainDb/muted` (`src/shared/project/project-types.ts:63-97`); schema giới hạn gain −60…+12 (`project-schema-defs.ts:12`); `FADE_TOO_LONG` đã kiểm (`project-constraints.ts:53`). Không migration, không đổi schema project.
- Tách audio dùng lại asset của clip video (proxy có audio: `src/main/media/derived-jobs.ts:63`); clip video asset trên track audio là hợp lệ (`project-constraints.ts:47` chỉ cấm asset audio trên track video). Không ghi file mới ⇒ không cần IPC.

## Quyết định (planner chốt chỗ docs để ngỏ; câu hỏi tương ứng ở report)
- **D1 hệ số tuyến tính trong graph:** `volume=volume=<10^(dB/20), 6 chữ số thập phân>`; chỉ phát khi tổng `clip.gainDb + track.gainDb ≠ 0`; fade = `afade=t=in|out:st:d:curve=tri` (tuyến tính, khớp envelope preview). Không đổi validator.
- **D2 `audioGainFilters` thêm tham số `durUs`** (độ dài clip trên lưới khung, `GridClip.durUs`) để fade-out kết thúc đúng mép clip export; caller duy nhất `audio-chain.ts:24` sửa 1 dòng.
- **D3 công thức một chỗ:** `src/shared/audio-gain.ts` dùng cho cả `audioGainFilters` và `clipGainAt`.
- **D4 làm mượt gain preview:** `audio-engine.ts` `setGain` đổi `setValueAtTime` → `setTargetAtTime(linear, now, 0.01)` để fade không "rè" theo bước khung. Sửa 1 file P07 + fake trong test của nó.
- **D5 không thêm nút toolbar:** gain track, fade và "Tách audio" nằm trong section inspector `audio` của clip. Lý do: chưa có UI chọn track (`TrackHeader.tsx` không có select); toolbar đã bị khoá độ rộng ở 1100 px (`tests/e2e/text/toolbar-layout.spec.ts`) và P12 định thêm 3 nút.
- **D6 tách audio không giữ liên kết sau đó:** clip audio mới chép `gainDb`, `fadeInUs`, `fadeOutUs`, ghi `detachedFromClipId`; dời/cắt clip video sau đó không kéo clip audio theo (FR-021 chỉ yêu cầu cùng thời điểm lúc tách).

## Success Criteria (AC → bước → lệnh → ngưỡng)
| AC | Bước | Lệnh | Ngưỡng PASS |
|---|---|---|---|
| AC-022 | 11a/8 | `npm run test:integration -- tests/integration/audio/music-bed.test.ts` | `\|dur(audio) − dur(video)\| ≤ 1/30 s` (ffprobe stream); tại t ∈ {10, 150, 290} s: RMS[t, t+0,1) ≥ RMS[t+2, t+2,1) + 2 dB và RMS[t+2, t+2,1) > −35 dBFS |
| AC-023 | 11a/7 | `npm run test:integration -- tests/integration/audio/audio-export.test.ts` | `\|(mean_0dB − mean_−6dB) − 6\| ≤ 0,5 dB` (`volumedetect`); project chỉ có clip trên track mute ⇒ file không có stream audio |
| AC-024 | 11b/1, 11b/2, 11b/3, 11b/5 | `npm run test:unit -- tests/unit/renderer/audio` · `npm run test:integration -- tests/integration/audio/detach-av-sync.test.ts` · `npm run e2e:locked -- tests/e2e/audio` | clip audio cùng `timelineStartUs` và độ dài; pass audio đúng 1 input; `maxAbsOffsetFrames ≤ 1`, `events = 3` |
| AC-025 | 11a/7 | `npm run test:integration -- tests/integration/audio/audio-export.test.ts` | RMS[0, 10 ms) < −50 dBFS; RMS[T−10 ms, T) < −50 dBFS (T = cuối clip trên timeline); 10 cửa sổ 100 ms trong 1 s đầu tăng ngặt; RMS[5,0; 5,1) > −30 dBFS |

RMS tính trong JS trên PCM s16le kênh trái (giải mã bằng `vendor/ffmpeg/bin/ffmpeg`), không dùng `astats`. Cổng chung cuối mỗi phase con: `npm run typecheck` · `npm run lint` · `npm run test:unit` · `npm run gate:release` rc 0.

## Thay đổi IPC, schema, file dùng chung
- **IPC: không đổi, không v5.** Mọi thao tác là lệnh renderer trên `ProjectV1`; `export:start` đã mang project. `IPC_CONTRACT_VERSION` giữ 4 (`src/shared/ipc-contract.ts:10`).
- **Không sửa file P10 dùng:** `stages/overlay-stage.ts`, `video-clip-chain.ts`, `compile-export.ts`, `segment-plan.ts`, `export-service.ts`, `export-raster-check.ts`, `ipc-contract.ts`, `ipc-schemas.ts`, `frame-renderer.ts`, `passes/overlay-pass.ts` giữ nguyên.
- **File dùng chung có sửa (đều do 11a):** `filter-option-schema.ts` (+2 khoá trong khối audio, P12 cũng thêm khoá ở khối video), `audio-chain.ts` (1 dòng, D2), `audio-engine.ts` (D4).

## Conflict Prevention (song song P12)
- P11 sở hữu `src/renderer/features/audio/**`, `src/shared/audio-gain.ts`, 2 stub audio, test audio; P12 sở hữu `features/effects/**`, `passes/{color-adjust,transition}-pass.ts`, `stages/{color-adjust,transition}-stage.ts`. Không giao nhau.
- Giao nhau duy nhất: `filter-option-schema.ts`. P11 chỉ chèn dòng trong khối `// audio, whole timeline` (`:22-29`); phase nào hợp nhất sau thì rebase, xung đột chỉ là dòng thêm.
- `clip.fadeInUs/fadeOutUs` là fade **audio** (`DATABASE_DESIGN.md:63`); fade hình của P12 là `Transition` `fadeFromBlack/fadeToBlack`. P12 không đọc hai trường này cho hình.
- Section inspector: P11 `id: 'audio', order: 10`; P12 chọn id/order khác.

## Rollback
- Revert commit của 11b rồi 11a. Không migration: project đã lưu vẫn hợp lệ schema v1. Sau revert: gain/fade bị bỏ qua (như trước), clip đã tách vẫn là clip audio và vẫn phát, clip video giữ `audioEnabled=false` nên không phát đôi.

## Owner duyệt (2026-12-06)
- Q1-Q5 duyệt theo khuyến nghị: fixture sóng sin cho AC-025; track mute ⇒ export không có luồng audio; audio tách không liên kết; UI trong inspector, không nút toolbar; giữ 10 ms làm mượt gain.
- Q6 (PM) duyệt: `filter-option-schema.ts` chung P12, phase merge sau thì rebase.
- Việc đầu 11a: đo mức AAC ở mép fade (ước ≈ -65 dBFS, ngưỡng -50) trước khi viết test AC-025.
