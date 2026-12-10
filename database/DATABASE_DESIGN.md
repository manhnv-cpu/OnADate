# Database Design

> Owner: `database-architect` · Status: DRAFT v0.1 — 2026-11-11

**Không có database server.** "Database" của app desktop này = (1) định dạng file project JSON và (2) dữ liệu cục bộ của app (cache, recent, settings, autosave). Quyết định: ADR-003 (Proposed). Sơ đồ: `database/ERD.md`.

## Engine and conventions
- **Project file:** 1 file JSON UTF-8, đuôi `.beto.json` (chủ sản phẩm duyệt 2026-11-14; thay đề xuất `.vproj.json`). Hộp thoại macOS chỉ lọc được `json`, nên main ép đuôi `.beto.json` khi mở/lưu. Validate bằng JSON Schema (draft 2020-12) khi mở và trước khi lưu. Ghi atomic: file tạm → `fsync` → rename.
- **ID:** UUID v4 dạng chuỗi. Mọi tham chiếu chéo dùng ID, không dùng chỉ số mảng.
- **Thời gian:** số nguyên µs, hậu tố `Us` (BR-008). Toạ độ khung: chuẩn hoá `0..1` theo khung project. Âm lượng: dB (`gainDb`). Thời điểm ghi: ISO 8601 UTC.
- **Đặt tên:** camelCase cho trường; enum là chuỗi viết thường.
- **Phiên bản:** trường gốc `schemaVersion: 1` (integer). Chiến lược migrate ở `database/MIGRATION_PLAN.md`.
- **Dữ liệu cục bộ:** JSON trong `~/Library/Application Support/<App>/`, file cache trong `~/Library/Caches/<App>/`. Không SQLite trong MVP (YAGNI).

## Tables
Mỗi "bảng" là một entity trong JSON. Kiểu viết theo TypeScript.

### Project (gốc file)
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `schemaVersion` | `1` | Bắt buộc |
| `id` | uuid | Khoá autosave/recovery |
| `name`, `createdAt`, `updatedAt` | string | |
| `settings` | `{ aspect: '16:9' \| '9:16'; width: 1920 \| 1080; height: 1080 \| 1920; fps: 30 \| 60; sampleRate: 48000 }` | Cố định khi tạo (A-004) |
| `assets` | `MediaAsset[]` | |
| `tracks` | `Track[]` | Thứ tự mảng không quan trọng; dùng `order` |
| `clips` | `Clip[]` | Clip video/audio |
| `textOverlays` | `TextOverlay[]` | |
| `subtitleCues` | `SubtitleCue[]` | |
| `transitions` | `Transition[]` | |
| `lastExport` | `{ presetId: ExportPresetId; quality: 0\|1\|2; burnSubtitles: boolean } \| null` | Nhớ lựa chọn export |

### MediaAsset
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid | |
| `kind` | `'video' \| 'audio'` | Ảnh tĩnh ngoài MVP |
| `originalPath` | string | Tuyệt đối |
| `relativePath` | string \| null | So với thư mục file project; dùng khi cả thư mục bị chuyển |
| `fingerprint` | `{ sizeBytes: number; headTailSha256: string; durationUs: number }` | sha256 của 1 MiB đầu + 1 MiB cuối + size. Không dùng mtime (đổi khi copy) |
| `probe` | `{ durationUs; width?; height?; fpsNum?; fpsDen?; isVfr: boolean; rotation: 0\|90\|180\|270; videoCodec?; audioCodec?; hasAudio: boolean; sampleRate?; channels? }` | Từ `ffprobe` |

### Track
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid | |
| `kind` | `'video' \| 'audio' \| 'text' \| 'subtitle'` | MVP: ≤ 3 video, ≤ 4 audio, ≤ 2 text, 1 subtitle (mục tiêu, chốt sau spike) |
| `order` | integer | Video/text: lớn hơn vẽ trên |
| `name` | string | |
| `muted`, `locked`, `hidden` | boolean | |
| `gainDb` | number | Track audio, -60…+12 |
| `subtitleStyle` | `TextStyle \| null` | Chỉ track `subtitle` |

### Clip
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id`, `trackId`, `assetId` | uuid | `track.kind` ∈ {video, audio} |
| `timelineStartUs` | int ≥ 0 | |
| `sourceInUs`, `sourceOutUs` | int | `0 ≤ in < out ≤ asset.probe.durationUs` |
| `gainDb` | number | -60…+12 |
| `audioEnabled` | boolean | `false` sau khi detach (FR-021) |
| `detachedFromClipId` | uuid \| null | Clip audio tạo từ detach |
| `fadeInUs`, `fadeOutUs` | int ≥ 0 | Fade audio (FR-022) |
| `effects` | `Effect[]` | Chỉ clip video |

Thời lượng trên timeline = `sourceOutUs − sourceInUs` (không có speed, BR-010).

### Effect
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id` | uuid | |
| `kind` | `'colorAdjust'` | MVP chỉ một loại |
| `brightness` | number -1…1 (mặc định 0) | Ánh xạ filter: OQ-016 |
| `contrast` | number 0…2 (mặc định 1) | |
| `saturation` | number 0…3 (mặc định 1) | |

### Transition
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id`, `trackId` | uuid | Track video |
| `kind` | `'crossfade' \| 'fadeFromBlack' \| 'fadeToBlack'` | |
| `fromClipId` | uuid \| null | `crossfade`, `fadeToBlack` |
| `toClipId` | uuid \| null | `crossfade`, `fadeFromBlack` |
| `durationUs` | int > 0 | |

Crossfade chồng 2 clip `durationUs` (ngữ nghĩa `xfade`): `to.timelineStartUs = from end − durationUs`.

### TextOverlay
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id`, `trackId` | uuid | Track `text` |
| `timelineStartUs`, `durationUs` | int | |
| `text` | string | Unicode, nhiều dòng |
| `style` | `TextStyle` | |
| `position` | `{ x: number; y: number; anchor: 'center' \| 'topLeft' }` | 0..1 |

`TextStyle = { fontId: string; sizeRel: number /* theo chiều cao khung */; color: '#RRGGBBAA'; background: '#RRGGBBAA' \| null; align: 'left'\|'center'\|'right'; bold: boolean; outlinePx: number }`. `fontId` trỏ font đóng gói (OQ-007). `outlinePx` tính bằng pixel trên khung cao 1080; độ rộng viền thật = `outlinePx * frameHeight / 1080` (`src/renderer/text-rasterizer/text-layout.ts:48-54`).

### SubtitleCue
| Trường | Kiểu | Ghi chú |
|---|---|---|
| `id`, `trackId` | uuid | Track `subtitle` |
| `startUs`, `endUs` | int | `start < end` |
| `text` | string | Tối đa 3 dòng hiển thị |

### ExportPreset (hằng số app, không lưu trong project)
| `id` | Kích thước | Áp dụng | Video | Audio |
|---|---|---|---|---|
| `1080p` | 1920×1080 | 16:9 | `h264_videotoolbox`, `yuv420p`, CFR = fps project | AAC 48 kHz stereo |
| `720p` | 1280×720 | 16:9 | như trên | như trên |
| `vertical1080` | 1080×1920 | 9:16 | như trên | như trên |
Bitrate theo `quality`: OQ-013.

### Dữ liệu cục bộ
| File | Nội dung |
|---|---|
| `Application Support/<App>/settings.json` | `AppSettings { schemaVersion, locale: 'vi'\|'en', cacheLimitBytes, autosaveIntervalSec ≤ 30, defaultQuality }` |
| `Application Support/<App>/recent-projects.json` | `{ schemaVersion, items: { path, name, lastOpenedAt }[] }` (≤ 20 mục) |
| `Application Support/<App>/autosave/<projectId>.json` | `{ originalPath, savedAt, project: ProjectV1 }` |
| `Caches/<App>/proxies/<fingerprintKey>/proxy-<profile>.mp4` | Proxy CFR (xem `database/INDEX_STRATEGY.md`) |
| `Caches/<App>/thumbs/<fingerprintKey>/sprite.jpg`, `waveforms/<fingerprintKey>.peaks` | Thumbnail sprite, peak audio |
| `Caches/<App>/export-tmp/<jobId>/` | Graph, PNG chữ; xoá sau job |

## Constraints
- Mọi `trackId`/`assetId`/`fromClipId`/`toClipId` phải trỏ tới entity tồn tại, đúng loại track.
- Clip trên cùng track không chồng nhau, trừ phần chồng đúng bằng `durationUs` của crossfade giữa chúng.
- `Transition.durationUs ≤ min(độ dài 2 clip)/2`; fade đen ≤ độ dài clip.
- `fadeInUs + fadeOutUs ≤` độ dài clip.
- Tổng thời lượng timeline ≤ 60 phút (BR-005).
- `settings.aspect` khớp `width/height`; preset export khớp aspect.
- Vi phạm khi mở → `PROJECT_SCHEMA_INVALID`; khi sửa → thao tác bị từ chối ở store.

## Normalization rationale
- Mảng phẳng theo entity + tham chiếu ID (thay vì lồng clip trong track) để diff/undo bằng patch đơn giản và tìm theo ID O(1) sau khi dựng Map.
- `Effect` lồng trong `Clip` vì không dùng chung giữa clip.
- `ExportPreset` không lưu trong project: đổi tham số encoder không cần migrate file.
- `probe` lưu kèm asset (dữ liệu dẫn xuất) để mở project không phải chạy `ffprobe` lại; làm mới khi relink.

## Security and integrity (PII, roles, encryption, retention)
- PII: đường dẫn file có thể chứa tên người dùng; chữ/phụ đề là nội dung riêng tư. Dữ liệu chỉ ở máy người dùng, không gửi đi. Log không ghi nội dung chữ.
- Không có role, không mã hoá file project (giống các editor khác); quyền file theo user macOS.
- Toàn vẹn: validate schema khi mở; ghi atomic; backup trước khi migrate.
- Lưu giữ: autosave xoá khi lưu thành công hoặc bị bỏ; cache theo LRU (OQ-017); `export-tmp` xoá sau mỗi job và khi khởi động.
