# Entity Relationship Diagram

> Owner: `database-architect` · Status: DRAFT v0.1 — 2026-11-11

Sơ đồ entity của file project JSON và dữ liệu cục bộ. Không phải bảng SQL. Chi tiết trường: `database/DATABASE_DESIGN.md`.

## Diagram

```mermaid
erDiagram
  PROJECT ||--o{ MEDIA_ASSET : "assets"
  PROJECT ||--o{ TRACK : "tracks"
  PROJECT ||--o{ CLIP : "clips"
  PROJECT ||--o{ TEXT_OVERLAY : "textOverlays"
  PROJECT ||--o{ SUBTITLE_CUE : "subtitleCues"
  PROJECT ||--o{ TRANSITION : "transitions"
  PROJECT }o--o| EXPORT_PRESET : "lastExport.presetId"
  TRACK ||--o{ CLIP : "trackId (video/audio)"
  TRACK ||--o{ TEXT_OVERLAY : "trackId (text)"
  TRACK ||--o{ SUBTITLE_CUE : "trackId (subtitle)"
  TRACK ||--o{ TRANSITION : "trackId (video)"
  MEDIA_ASSET ||--o{ CLIP : "assetId"
  CLIP ||--o{ EFFECT : "effects (nested)"
  CLIP |o--o{ TRANSITION : "fromClipId"
  CLIP |o--o{ TRANSITION : "toClipId"
  CLIP |o--o| CLIP : "detachedFromClipId"
  MEDIA_ASSET ||--o| PROXY_CACHE_ENTRY : "fingerprintKey"
  PROJECT ||--o| AUTOSAVE : "id"
  RECENT_PROJECT }o--|| PROJECT : "path"

  PROJECT {
    int schemaVersion
    uuid id
    string name
    json settings
  }
  MEDIA_ASSET {
    uuid id
    string kind
    string originalPath
    string relativePath
    json fingerprint
    json probe
  }
  TRACK {
    uuid id
    string kind
    int order
    bool muted
    number gainDb
  }
  CLIP {
    uuid id
    uuid trackId
    uuid assetId
    int timelineStartUs
    int sourceInUs
    int sourceOutUs
    number gainDb
    bool audioEnabled
    int fadeInUs
    int fadeOutUs
  }
  EFFECT {
    uuid id
    string kind
    number brightness
    number contrast
    number saturation
  }
  TRANSITION {
    uuid id
    uuid trackId
    string kind
    uuid fromClipId
    uuid toClipId
    int durationUs
  }
  TEXT_OVERLAY {
    uuid id
    uuid trackId
    int timelineStartUs
    int durationUs
    string text
    json style
    json position
  }
  SUBTITLE_CUE {
    uuid id
    uuid trackId
    int startUs
    int endUs
    string text
  }
  EXPORT_PRESET {
    string id
    int width
    int height
    string videoCodec
    string audioCodec
  }
  PROXY_CACHE_ENTRY {
    string fingerprintKey
    string profile
    string proxyPath
    int sizeBytes
    string lastUsedAt
  }
  AUTOSAVE {
    uuid projectId
    string originalPath
    string savedAt
  }
  RECENT_PROJECT {
    string path
    string name
    string lastOpenedAt
  }
```

## Entity dictionary
| Entity | Nơi lưu | Mô tả |
|---|---|---|
| PROJECT | File project | Gốc; `settings` cố định aspect/fps; có `schemaVersion` |
| MEDIA_ASSET | File project | File media gốc được tham chiếu, kèm fingerprint để relink và kết quả `ffprobe` |
| TRACK | File project | Làn video/audio/text/subtitle; `order` quyết định lớp |
| CLIP | File project | Đoạn của 1 asset đặt trên 1 track; thời gian µs |
| EFFECT | Lồng trong CLIP | Chỉnh màu brightness/contrast/saturation |
| TRANSITION | File project | Crossfade giữa 2 clip, hoặc fade từ/về đen ở mép 1 clip |
| TEXT_OVERLAY | File project | Lớp chữ có style, vị trí chuẩn hoá, khoảng thời gian |
| SUBTITLE_CUE | File project | Một dòng phụ đề (nhập/xuất SRT); style lấy từ track |
| EXPORT_PRESET | Hằng số trong app | 1080p, 720p, vertical1080; không lưu trong project |
| PROXY_CACHE_ENTRY | `~/Library/Caches/<App>/` | Proxy/thumbnail/waveform theo fingerprint; dùng chung giữa các project |
| AUTOSAVE | `Application Support/<App>/autosave/` | Bản tự lưu để khôi phục sau crash |
| RECENT_PROJECT | `Application Support/<App>/recent-projects.json` | Danh sách project gần đây |
