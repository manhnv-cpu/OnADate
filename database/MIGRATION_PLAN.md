# Migration Plan

> Owner: `database-architect` · Status: DRAFT v0.1 — 2026-11-11

Không có migration SQL. "Migration" = nâng cấp **file project JSON** (và `settings.json`, `recent-projects.json`) theo trường `schemaVersion` (ADR-003).

## Chiến lược
- `schemaVersion` là số nguyên, tăng 1 mỗi khi định dạng đổi không tương thích. Thêm trường tuỳ chọn có giá trị mặc định cũng tăng version để dữ liệu sau khi mở luôn đầy đủ.
- Mỗi bước là hàm thuần `migrate_vN_to_vN1(doc) → doc` trong `src/shared/project-migrations/`. Mở file: chạy chuỗi từ version của file tới `CURRENT_SCHEMA_VERSION`, rồi validate bằng JSON Schema của version hiện tại.
- Migrate chỉ diễn ra trong bộ nhớ. File gốc chỉ bị ghi khi người dùng lưu; ngay trước lần ghi đầu tiên, app sao lưu bản gốc thành `<tên>.v<N>.bak.json` cạnh file.
- File có `schemaVersion` > `CURRENT_SCHEMA_VERSION` → `PROJECT_SCHEMA_UNSUPPORTED`, không mở, không ghi (AC-003). Không hỗ trợ mở "chỉ đọc" trong MVP.
- Migrate lỗi → `PROJECT_MIGRATION_FAILED`, file gốc không đổi.
- Autosave và recovery dùng cùng chuỗi migrate. `settings.json`/`recent-projects.json` có `schemaVersion` riêng; lỗi thì reset về mặc định và log.
- **Test bắt buộc mỗi bước:** fixture file vN thật (commit trong `tests/fixtures/projects/`) → migrate → validate → so snapshot; thêm test chuỗi v1 → hiện tại. Không xoá fixture cũ.

## Migrations

| # | Change | Forward | Rollback | Destructive? | Downtime/Risk |
|---|---|---|---|---|---|
| 1 | v1: định dạng đầu tiên (Project, MediaAsset, Track, Clip, Effect, Transition, TextOverlay, SubtitleCue; µs nguyên) | Tạo mới; không có dữ liệu cũ | N/A | Không | Không |
| v1 → v2 (đã cài, T-110) | Thêm tỉ lệ project `4:3`, `1:1`, `4:5` vào `settings.aspect` (cặp `width`×`height` ghim theo `PROJECT_ASPECTS`) và 4 id preset export `1080p-4x3`, `720p-4x3`, `1080p-1x1`, `1080p-4x5` vào `lastExport.presetId`. Không trường mới | Identity: `MIGRATIONS[1] = (doc) => doc` (`src/shared/project-migrations/index.ts`); runner đặt `schemaVersion` = 2. Mọi file v1 đã là file v2 hợp lệ | Mở bằng app cũ (BETO 0.1.1) bị từ chối `PROJECT_SCHEMA_UNSUPPORTED`; dùng `.v1.bak.json` | Không | Thấp |
| v2 → v3 (đã cài, T-111) | `MediaAsset.kind` thêm `'image'`; `MediaProbe.mirrored?: boolean` (tuỳ chọn, chỉ ảnh); giới hạn ảnh nhập 50 MP / 64 MiB (kiểm lúc nhập, không nằm trong schema) | Identity: `MIGRATIONS[2] = (doc) => doc`; không file v2 nào có asset `image` hay `mirrored`, nên không cần điền giá trị. Chuỗi v1 → v3 chạy hai bước identity | Mở bằng app trước T-111 bị từ chối `PROJECT_SCHEMA_UNSUPPORTED`; dùng `.v2.bak.json` | Không | Thấp |
| (dự kiến, chưa cài) Track phụ đề mềm `mov_text`: thêm `Track.subtitleMode: 'burnIn' \| 'soft'`, `language` | Đặt `subtitleMode='burnIn'`, `language=null` cho track subtitle cũ | Mở bằng app cũ bị từ chối; dùng file `.v1.bak.json` | Không | Thấp |
| (dự kiến, chưa cài) "Collect files": thêm `MediaAsset.collectedPath` | Đặt `null` | Như trên | Không | Thấp |
| (nếu lên App Store) | Security-scoped bookmark: thêm `MediaAsset.bookmark` (base64) | Đặt `null`; app yêu cầu cấp lại quyền từng file khi mở lần đầu trong sandbox | Như trên | Không | Trung bình: người dùng phải chọn lại file |
| (nếu thêm speed) | Thêm `Clip.speed` (mặc định 1); độ dài clip = (out − in)/speed | Đặt `speed=1` | Như trên | Không | Trung bình: mọi phép tính thời gian đổi |

Hai hàng đầu (v1 → v2, v2 → v3) đã cài. Các hàng "dự kiến" còn lại là ví dụ định hướng, không phải phạm vi MVP; số version thật do lúc làm quyết định (v2 và v3 đã được T-110 và T-111 dùng, nên các thay đổi đó sẽ là v4 trở lên).

## Rollback
- Không có hạ cấp tự động (downgrade migration). Người dùng quay về app cũ thì mở file `.v<N>.bak.json`.
- Bản app phát hành phải đọc được mọi version cũ hơn đã từng phát hành.
