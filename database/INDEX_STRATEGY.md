# Index Strategy

> Owner: `database-architect` · Status: DRAFT v0.1 — 2026-11-11

**Index SQL: N/A** — app không có database (ADR-003). Tài liệu này mô tả **cấu trúc tra cứu trong bộ nhớ** (dựng khi mở project, cập nhật theo mỗi command) và **khoá cache trên đĩa**.

## Query → index map

| Query / access path | Table | Index | Rationale |
|---|---|---|---|
| Lấy entity theo ID (asset, track, clip, transition, text, cue) | mọi entity | `Map<id, Entity>` | O(1); tham chiếu chéo bằng ID |
| Clip của một track, theo thời gian | Clip | `Map<trackId, Clip[]>` sắp theo `timelineStartUs` | Vẽ timeline, kiểm chồng clip, ripple |
| Clip đang phát tại thời điểm `t` (mỗi khung preview) | Clip, TextOverlay | Mảng đã sắp + tìm nhị phân `upperBound(start ≤ t)` rồi kiểm `t < end` | O(log n) mỗi track mỗi khung; giữ preview ≥ 30 fps (NFR-001) |
| Cue phụ đề tại `t` | SubtitleCue | Mảng sắp theo `startUs` + tìm nhị phân; cache chỉ số cue cuối khi phát tuần tự | Phát liên tục gần O(1) |
| Transition gắn với clip | Transition | `Map<clipId, Transition[]>` (theo `fromClipId` và `toClipId`) | Khi trim/xoá clip phải sửa/xoá transition |
| Clip dùng một asset | Clip | `Map<assetId, clipId[]>` | Relink, cảnh báo xoá asset đang dùng |
| Điểm snap gần nhất | Clip, playhead | Mảng sắp các mép clip trong viewport + tìm nhị phân | Snap ≤ 8 px (AC-011) |
| Proxy của một asset | Cache đĩa | Khoá `fingerprintKey = hex(sha256(UTF-8 "<sizeBytes>:<headTailSha256>"))` (định nghĩa duy nhất ở `src/shared/project/fingerprint-key.ts`; P04 import, không viết lại) + `profile` (`720p-cfr<fps>-v1`) | Cùng file ở nhiều project dùng chung proxy; đổi file → khoá đổi |
| Thumbnail / waveform | Cache đĩa | Cùng `fingerprintKey` | Như trên |
| Tìm file khi relink | Hệ thống file | Quét thư mục, lọc theo `sizeBytes` trước, sau đó mới hash head/tail | Tránh hash mọi file lớn |
| Dọn cache | Cache đĩa | Index `cache-index.json`: `{ key, bytes, lastUsedAt }` sắp theo `lastUsedAt` | LRU theo dung lượng (OQ-017) |

## Trade-offs
- Index trong bộ nhớ là dữ liệu dẫn xuất: không lưu vào file project, dựng lại khi mở (mục tiêu ≤ 3 s cho 200 clip, AC-040). Store chỉ cập nhật phần bị ảnh hưởng sau mỗi command, không dựng lại toàn bộ.
- Mảng sắp + tìm nhị phân đơn giản hơn interval tree; đủ cho ≤ vài trăm clip mỗi track (KISS). Nếu benchmark AC-040 không đạt mới xét interval tree.
- `profile` nằm trong khoá cache nên đổi tham số proxy (OQ-006) chỉ làm proxy cũ thành rác để LRU dọn, không cần migrate.
- Fingerprint head/tail + size có thể trùng với file khác nhau chỉ ở phần giữa (hiếm); chấp nhận và thêm `durationUs` khi so khớp relink.
