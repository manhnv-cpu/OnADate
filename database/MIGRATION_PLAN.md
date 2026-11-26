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
| 2 (dự kiến v2) | Track phụ đề mềm `mov_text`: thêm `Track.subtitleMode: 'burnIn' \| 'soft'`, `language` | Đặt `subtitleMode='burnIn'`, `language=null` cho track subtitle cũ | Mở bằng app cũ bị từ chối; dùng file `.v1.bak.json` | Không | Thấp |
| 3 (dự kiến v2) | "Collect files": thêm `MediaAsset.collectedPath` | Đặt `null` | Như trên | Không | Thấp |
| 4 (nếu lên App Store) | Security-scoped bookmark: thêm `MediaAsset.bookmark` (base64) | Đặt `null`; app yêu cầu cấp lại quyền từng file khi mở lần đầu trong sandbox | Như trên | Không | Trung bình: người dùng phải chọn lại file |
| 5 (nếu thêm speed, v2) | Thêm `Clip.speed` (mặc định 1); độ dài clip = (out − in)/speed | Đặt `speed=1` | Như trên | Không | Trung bình: mọi phép tính thời gian đổi |

Hàng 2-5 là ví dụ định hướng, không phải phạm vi MVP; số version thật do lúc làm quyết định.

## Rollback
- Không có hạ cấp tự động (downgrade migration). Người dùng quay về app cũ thì mở file `.v<N>.bak.json`.
- Bản app phát hành phải đọc được mọi version cũ hơn đã từng phát hành.
