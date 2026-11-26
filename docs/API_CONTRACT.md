# API Contract

> Owner: `solution-architect` · Status: DRAFT v0.1 — 2026-11-11

App desktop, không có HTTP API. "API" ở đây là **IPC có kiểu** giữa renderer (không tin) và main process (tin), cộng job runner FFmpeg.
**Đây là interface dùng chung phải đóng băng (freeze) trước khi code song song** (CLAUDE.md §2 bước 4). Đổi sau khi freeze phải tăng `IPC_CONTRACT_VERSION` và ghi Changelog.
Kiểu dữ liệu project (`ProjectV1`, `MediaAsset`, `SubtitleCue`, ...) định nghĩa ở `database/DATABASE_DESIGN.md`; code đặt ở `src/shared/ipc-contract.ts`.

## Conventions (base URL, versioning, auth, error model)
- **Transport:** request/response = `ipcRenderer.invoke` ↔ `ipcMain.handle`; event main → renderer = `webContents.send`. Renderer chỉ thấy `window.api` do preload expose qua `contextBridge`; không expose `ipcRenderer` thô.
- **Tên channel:** `<domain>:<action>` (kebab/camel thấp), ví dụ `project:open`. Event: `<domain>:<event>`.
- **Versioning:** `IPC_CONTRACT_VERSION = 2`. Preload và main build cùng nhau nên không cần thương lượng phiên bản; hằng số dùng cho test và log.
- **Auth:** không có. Kiểm soát = whitelist channel + validate payload bằng schema ở main + kiểm path (path phải từ hộp thoại hệ thống, project đang mở, hoặc thư mục app data/cache).
- **Thời gian:** số nguyên µs (`*Us`). **Tỉ lệ:** `0..1`. **Path:** tuyệt đối, POSIX.
- **Kết quả:** mọi `invoke` trả `Result<T>`; không throw qua IPC.

```ts
type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };
interface AppError { code: ErrorCode; message: string; details?: Record<string, unknown>; retryable: boolean }
type JobId = string;           // uuid
type JobKind = 'probe' | 'proxy' | 'thumbnails' | 'waveform' | 'export';
```

## Endpoints

<!-- Per endpoint: METHOD /path · auth · request schema · response schema · error codes · example -->

### App, dialog, settings
| Channel | Request | Response `data` | Lỗi |
|---|---|---|---|
| `app:getInfo` | — | `{ appVersion, ipcContractVersion, ffmpegVersion, ffmpegBuildconf: string, licensesDir }` | `FFMPEG_NOT_FOUND` |
| `dialog:openMedia` | `{ multi: true }` | `{ paths: string[]; skipped: string[] }` (cả hai rỗng nếu huỷ) | — |
| `dialog:openProject` | — | `{ path: string \| null }` (chỉ file `.beto.json`; file khác ⇒ `null`) | — |
| `dialog:saveProject` | `{ suggestedName }` (main ép đuôi `.beto.json`) | `{ path: string \| null }` (luôn kết thúc `.beto.json`) | `EXPORT_OUTPUT_EXISTS`, `IO_PERMISSION_DENIED` |
| `dialog:saveExport` | `{ suggestedName, ext: 'mp4' \| 'srt' }` | `{ path: string \| null }` | `EXPORT_OUTPUT_EXISTS`, `IO_PERMISSION_DENIED` (xem `details.reason`) |
| `dialog:pickFolder` | — | `{ path: string \| null }` (thư mục chuẩn hoá; chỉ đăng ký làm thư mục tìm cho relink dùng một lần, không phải quyền đọc: xem ghi chú 2026-11-20) | — |
| `dialog:registerDropped` (nội bộ, chỉ preload gọi; `window.api.invoke` trả `VALIDATION_ERROR`) | `{ paths: string[] }` | `{ paths: string[]; skipped: string[] }` (chỉ đăng ký file thường đang tồn tại, đuôi media) | — |
| `settings:get` | — | `AppSettings` | `IO_PERMISSION_DENIED` |
| `settings:set` | `Partial<AppSettings>` | `AppSettings` (giá trị đã ghi; `cacheLimitBytes` đã bị chặn trần, xem ghi chú 2026-11-15) | `VALIDATION_ERROR` (`details.fields` = tên field sai), `DISK_FULL`, `IO_PERMISSION_DENIED`, `INTERNAL` |
| `recent:list` | — | `RecentProject[]` (có `exists: boolean`) | — |
| `recent:remove` | `{ path }` | `{}` | `IO_PERMISSION_DENIED` / `DISK_FULL` / `INTERNAL` (không đọc/ghi được danh sách; `details.reason` = mã errno) |

### Project
| Channel | Request | Response `data` | Lỗi |
|---|---|---|---|
| `project:open` | `{ path }` | `{ project: ProjectV1, migratedFrom?: number, missingAssetIds: string[] }` | `PROJECT_PARSE_ERROR` (JSON hỏng hoặc file > 64 MiB), `PROJECT_SCHEMA_INVALID`, `PROJECT_SCHEMA_UNSUPPORTED`, `PROJECT_MIGRATION_FAILED`, `IO_PERMISSION_DENIED` (`details.reason`: `not-granted`, `extension`, hoặc mã errno) |
| `project:save` | `{ path, project: ProjectV1 }` | `{ savedAt: string }` (ISO) | `PROJECT_SCHEMA_INVALID`, `PROJECT_SCHEMA_UNSUPPORTED` (file trên đĩa có `schemaVersion` mới hơn: không ghi đè), `DISK_FULL`, `IO_PERMISSION_DENIED` (gồm `ENOENT`/`ELOOP`/`EISDIR`…, mã errno ở `details.reason`), `INTERNAL` (lỗi I/O không phân loại) |
| `project:autosave` | `{ project: ProjectV1, originalPath: string \| null }` | `{ savedAt }` | `VALIDATION_ERROR` (`details.reason='too-large'`: bản ghi > 64 MiB, không ghi gì; hoặc `project.id` không phải uuid), `DISK_FULL`, `IO_PERMISSION_DENIED`, `INTERNAL` |
| `project:listRecovery` | — | `{ items: { projectId, originalPath, autosavePath, savedAt }[] }` | — |
| `project:recover` | `{ projectId }` | `{ project: ProjectV1, missingAssetIds }` | như `project:open`, thêm `VALIDATION_ERROR` (`projectId` không phải uuid) |
| `project:discardRecovery` | `{ projectId }` | `{}` | — |

### Media
| Channel | Request | Response `data` | Lỗi |
|---|---|---|---|
| `media:import` | `{ paths: string[], projectFps: 30 \| 60, projectPath?: string }` | `{ assets: MediaAsset[], failed: { path, error: AppError }[], jobs: { assetId, jobId, kind }[] }` | (từng file) `MEDIA_PROBE_FAILED`, `MEDIA_UNSUPPORTED`, `MEDIA_NOT_FOUND` |
| `media:ensureDerived` | `{ assets: MediaAsset[], projectFps }` | `{ jobs: { assetId, jobId, kind }[] }` (chỉ job còn thiếu trong cache; từ chối một phần vẫn trả `ok`, xem ghi chú 2026-11-15) | `JOB_RUNNING`, `DISK_FULL` (chỉ khi không xếp được job nào mà có asset bị từ chối) |
| `media:getDerived` | `{ assetId, fingerprintKey }` | `{ proxyPath?, thumbsSpritePath?, thumbIntervalUs?, waveformPath?, samplesPerPeak? }` | `CACHE_MISS` |
| `media:relinkCheck` | `{ asset: MediaAsset, candidatePath }` | `{ match: boolean, candidateFingerprint }`: `match` luôn `true` khi `ok`; file khác trả lỗi `FINGERPRINT_MISMATCH` (xem ghi chú 2026-11-20) | `MEDIA_NOT_FOUND`, `FINGERPRINT_MISMATCH` (`retryable=false`, `details.candidateFingerprint`), `MEDIA_PROBE_FAILED` |
| `media:relinkSearch` | `{ folder, assets: MediaAsset[] }` | `{ matches: { assetId, path }[], unresolved: string[] }` (`unresolved` = asset chưa khớp, kể cả khi tìm bị dừng sớm) | `IO_PERMISSION_DENIED` (`details.reason`: `not-granted`, `not-a-folder`, `cache-folder`, hoặc mã errno), `JOB_RUNNING`, lỗi I/O khác của thư mục gốc (`DISK_FULL`, `INTERNAL`) |

### Subtitle
| Channel | Request | Response `data` | Lỗi |
|---|---|---|---|
| `subtitle:importSrt` | `{ path }` | `{ cues: SubtitleCue[], warnings: { line: number, reason: string }[] }` | `SRT_PARSE_ERROR` (khi 0 cue hợp lệ), `SRT_ENCODING_UNSUPPORTED` |
| `subtitle:exportSrt` | `{ path, cues: SubtitleCue[] }` | `{}` | `DISK_FULL`, `IO_PERMISSION_DENIED` |

### Export và job
| Channel | Request | Response `data` | Lỗi |
|---|---|---|---|
| `export:start` | `ExportRequest` | `{ jobId }` | `VALIDATION_ERROR`, `EXPORT_OUTPUT_EXISTS`, `MEDIA_NOT_FOUND`, `FFMPEG_NOT_FOUND`, `JOB_RUNNING` |
| `job:cancel` | `{ jobId }` | `{}` | `JOB_NOT_FOUND` |
| `job:list` | — | `{ jobs: { jobId, kind, assetId?, ratio }[] }` | — |
| `cache:getUsage` | — | `{ bytes, limitBytes }` (`limitBytes` = `AppSettings.cacheLimitBytes` hiện hành) | — |
| `cache:clear` | `{ scope: 'proxies' \| 'all' }` | `{ freedBytes }` | `JOB_RUNNING` (khi đang có job hoặc export, kể cả export đang khởi động; không bao giờ xoá `export-tmp`) |

```ts
interface ExportRequest {
  project: ProjectV1;
  presetId: '1080p' | '720p' | 'vertical1080';
  quality: 0 | 1 | 2;                      // Thấp/Vừa/Cao, ánh xạ ở OQ-013
  burnSubtitles: boolean;                  // mặc định true (BR-009)
  outputPath: string;                      // main ghi file .part ẩn cạnh đích rồi link/rename vào đích (xem ghi chú 2026-11-25)
  overwrite: boolean;
  rasters: { refId: string; png: Uint8Array; width: number; height: number }[]; // refId = TextOverlay.id | SubtitleCue.id
}
```
- `presetId` phải khớp tỉ lệ project: `vertical1080` chỉ cho 9:16; `1080p`/`720p` cho 16:9 (vi phạm → `VALIDATION_ERROR`).

### Updater
| Channel | Request | Response `data` | Lỗi |
|---|---|---|---|
| `update:check` | — | `{ available: boolean, version? }` | `UPDATE_NETWORK_ERROR` |
| `update:install` | — | `{}` (khởi động lại app) | `UPDATE_NOT_DOWNLOADED`, `UPDATE_SIGNATURE_INVALID` |

### Events (main → renderer)
| Event | Payload | Ghi chú |
|---|---|---|
| `job:progress` | `{ jobId, kind, assetId?, ratio, outTimeUs, speed?: number, etaSec?: number }` | ≥ 1 lần/s khi đang chạy (AC-032); parse từ `-progress pipe:1` |
| `job:done` | `{ jobId, kind, assetId?, result: { outputPath?: string } }` | |
| `job:failed` | `{ jobId, kind, assetId?, error: AppError }` | huỷ → `error.code = 'JOB_CANCELLED'` |
| `update:available` | `{ version }` | |
| `update:downloaded` | `{ version }` | |
| `app:beforeQuit` | `{ hasRunningExport: boolean }` | Không dùng: khi thoát lúc đang export, hộp thoại xác nhận là hộp thoại native ở main (chủ sản phẩm duyệt D1, 2026-11-24). Giữ nguyên tên kênh và dạng payload (`src/shared/ipc-contract.ts:76`), phiên bản hợp đồng không đổi |

Huỷ job: `job:cancel` → main gửi SIGTERM, sau 2 s SIGKILL, xoá file dở, phát `job:failed{JOB_CANCELLED}`.
Thoát app: main huỷ mọi job ở sự kiện `will-quit` (không phải `before-quit`: thoát có thể bị close guard của renderer huỷ khi project chưa lưu). Sau `cancelAll()` job mới bị từ chối.

### Error codes
| Code | Nghĩa | retryable |
|---|---|---|
| `VALIDATION_ERROR` | Payload sai schema | false |
| `PROJECT_PARSE_ERROR` | JSON hỏng | false |
| `PROJECT_SCHEMA_INVALID` | Không khớp JSON Schema | false |
| `PROJECT_SCHEMA_UNSUPPORTED` | `schemaVersion` mới hơn app | false |
| `PROJECT_MIGRATION_FAILED` | Migrate lỗi; file gốc không đổi | false |
| `MEDIA_NOT_FOUND` / `MEDIA_PROBE_FAILED` / `MEDIA_UNSUPPORTED` | File thiếu hoặc không đọc được, `details.reason` là: `no-such-file` (`media:import`, `media:relinkCheck`: file thiếu, chưa được cấp quyền đọc, nằm trong thư mục cache, không phải file thường, hoặc đo fingerprint lỗi: cùng một lỗi, `media-import-service.ts:22`, `relink-service.ts:50`; đường dẫn không tuyệt đối `probe.ts:20`; ffprobe báo `No such file or directory`, `probe.ts:48`) / `permission-denied` (ffprobe báo `Permission denied`, `probe.ts:48`; `media:import`, và `media:relinkCheck` khi file trùng byte) / chỉ ở `export:start`: `not-granted` (asset đang dùng chưa có quyền đọc, `export-service.ts:52`), `unreadable` (`EACCES`) hoặc `missing` (lỗi khác, `export-service.ts:56`) / ffprobe lỗi (kể cả ffprobe quá thời gian: `details.reason='timeout'`) / không có stream dùng được, định dạng không nằm trong whitelist (`reason='format-not-whitelisted'`), nguồn dài hơn 24 h, hoặc output của job chạm trần `-fs` (`reason='invalid-data'`) | false |
| `FINGERPRINT_MISMATCH` | File chọn khác fingerprint asset (`media:relinkCheck`; `details.candidateFingerprint` = fingerprint đo được của file đã chọn) | false |
| `CACHE_MISS` | Chưa có proxy/thumbnail/waveform (renderer chỉ coi đây là "chưa tạo"; mã khác là lỗi thật) | true |
| `SRT_PARSE_ERROR` / `SRT_ENCODING_UNSUPPORTED` | SRT lỗi / encoding không hỗ trợ | false |
| `FFMPEG_NOT_FOUND` / `FFMPEG_EXIT_NONZERO` / `FFMPEG_CRASHED` | Thiếu binary / exit ≠ 0 / bị signal | false / true / true |
| `JOB_CANCELLED` / `JOB_NOT_FOUND` / `JOB_STALLED` / `JOB_RUNNING` | Huỷ / không có / treo 60 s không có progress (`details.reason='unknown'`), hoặc quá thời gian tối đa của job (`details.reason='timeout'`) / `cache:clear` khi đang có job hoặc export bận (kể cả export đang khởi động mà job chưa vào runner), hoặc `export:start` khi một export đang chạy hoặc đang khởi động, hoặc `media:ensureDerived` khi đã có 500 job chờ (job `export` không tính), hoặc `media:relinkSearch` khi một lần tìm khác còn chạy | false / false / true / true |
| `EXPORT_OUTPUT_EXISTS` | File đích đã có, `overwrite=false` | false |
| `DISK_FULL` / `IO_PERMISSION_DENIED` | `ENOSPC` hoặc ổ cache không đủ chỗ trống cho job dẫn xuất (kiểm lúc xếp job và lại lúc job bắt đầu; không spawn gì) / `EACCES`, hoặc main từ chối vị trí lưu (`details.reason`: `unresolvable`, `extension-mismatch`), hoặc `media:relinkSearch` từ chối thư mục (`details.reason`: `not-granted`, `not-a-folder`, `cache-folder`) | true / false |
| `UPDATE_NETWORK_ERROR` / `UPDATE_NOT_DOWNLOADED` / `UPDATE_SIGNATURE_INVALID` | Lỗi cập nhật | true / false / false |
| `INTERNAL` | Lỗi không lường trước; có log | false |

> Ghi chú hành vi (2026-11-13, không đổi chữ ký v1): các kênh `dialog:*` lọc theo danh sách đuôi cho phép (file đuôi khác bị bỏ qua) và cấp quyền trong main: mở = chỉ đọc, lưu/export = ghi đúng file đó. Renderer chạy ở origin `app://beto`.
>
> Ghi chú hành vi (2026-11-14, contract v2):
> - `skipped` = đường dẫn người dùng đã chọn/thả mà main từ chối (sai đuôi, không tồn tại, thư mục, không phải file thường, symlink trỏ tới đích không hợp lệ, đường dẫn không dùng được), giữ nguyên chuỗi đã nhận, không kèm lý do. `paths` = đường dẫn chuẩn hoá (đã giải symlink) đã được cấp quyền đọc; một đường dẫn không bao giờ nằm ở cả hai danh sách. `paths` không trùng: cùng một file (kể cả chọn qua symlink hoặc viết đường dẫn khác đi) chỉ xuất hiện một lần, lần đầu thắng, lần lặp không vào `skipped`. File thả không có đường dẫn trên đĩa (file ảo) không được báo trong `skipped`.
> - Đuôi project là `.beto.json`. Panel macOS không lọc được đuôi nhiều đoạn (`UTType(filenameExtension: "beto.json")` = nil) nên panel chỉ lọc `json`, main ép `.beto.json`: mở file `.json` thường trả `{ path: null }` và không cấp quyền. Đích thật (sau khi giải symlink) phải là file thường có đuôi `.beto.json`, nếu không cũng `{ path: null }`; `path` trả về là đường dẫn chuẩn hoá. Với mọi kênh lưu (`dialog:saveProject`, `dialog:saveExport`), đích thật sau khi giải symlink cũng phải có đuôi yêu cầu (`.beto.json` / `.mp4` / `.srt`): symlink `x.beto.json` hoặc `out.mp4` trỏ tới file đuôi khác (kể cả file media đang là input) ⇒ `IO_PERMISSION_DENIED` với `details.reason = 'extension-mismatch'`, không cấp quyền ghi. Các `details.reason` của lỗi lưu: `exists`, `is-input` (`EXPORT_OUTPUT_EXISTS`), `unresolvable`, `extension-mismatch` (`IO_PERMISSION_DENIED`). Lưu: `suggestedName` được thêm `.beto.json`; tên người dùng gõ thiếu đuôi thì main thêm `.beto.json`, còn tên panel đã tự thêm `.json` (`vlog.json`) thì đổi thành `vlog.beto.json`.
> - Quy tắc ghi đè (N-01): khi tên cuối cùng khác tên panel đã xác nhận (đã thêm/đổi đuôi) mà `<tên>.beto.json` đã tồn tại ⇒ `EXPORT_OUTPUT_EXISTS` (`details.reason = 'exists'`), không cấp quyền ghi; panel đã xác nhận đúng tên `.beto.json` có sẵn thì cấp quyền (luồng "Lưu" thường).

> Ghi chú hành vi (2026-11-15, P03/P04, không đổi chữ ký, `IPC_CONTRACT_VERSION` vẫn 2):
> - `project:*`: mọi path đi qua path guard, main chỉ dùng đường dẫn chuẩn hoá trả về. `project:open` chỉ nhận file `.beto.json`; quyền đọc đến từ đúng file đã chọn trong hộp thoại, hoặc từ danh sách recent do main tự lưu. Thư mục người dùng chọn (relink) không bao giờ thành quyền ghi hay quyền mở project. Mở thành công thì cấp quyền ghi đúng file đó, bỏ quyền của project trước; file lỗi hoặc `schemaVersion` mới hơn thì không cấp quyền ghi. Không có kênh `project:close`: quyền của project cũ hết khi `project:open`/`project:recover` kế tiếp thành công hoặc khi đóng cửa sổ. Kênh `project:close` được hoãn sang contract v3 (chốt 2026-11-14, chưa có trong code).
> - `project:save`: đường dẫn phải đã có quyền ghi và đuôi `.beto.json`. Ghi atomic (file tạm `<tên>.<12 hex>.part` → rename). Nếu file trên đĩa có `schemaVersion` thấp hơn, lần lưu đầu sao chép nó sang `<tên>.v<N>.bak.json` (không ghi đè bản sao cũ). Lưu xong xoá bản autosave của project.
> - `project:autosave` / `project:recover`: bản ghi `autosave/<projectId>.json` giữ tối đa 50 bản và không quá 30 ngày (dọn khi `project:listRecovery` và khi ghi project id mới), tối đa 64 MiB mỗi bản. `originalPath` chỉ được lưu khi đang có quyền ghi. Danh sách media được cấp quyền lại khi recover do main đóng dấu lúc autosave (chỉ file đã cấp quyền đúng từng file, không tính file chỉ đọc được qua thư mục), không lấy từ nội dung project; asset khác báo `missingAssetIds`. Recover cấp quyền ghi cho `originalPath` chỉ khi path đó nằm trong recent của main và file chưa được lưu sau thời điểm autosave; ngược lại renderer phải Save As.
> - `settings:set`: `autosaveIntervalSec` nguyên 1..30; `cacheLimitBytes` nguyên ≥ 0 và main chặn trần `MAX_CACHE_LIMIT_BYTES` = 1 TiB (`1024 ** 4`, `src/main/settings/settings-store.ts`): giá trị lớn hơn được ghi và trả về đã bị chặn, không báo lỗi (schema IPC chưa có `maximum`). Mặc định `cacheLimitBytes` 20 GiB, `autosaveIntervalSec` 20. Đổi `cacheLimitBytes` có hiệu lực ngay (dọn cache về hạn mức mỗi lần đổi và lúc khởi động), không cần khởi động lại. Không có event `settings:changed` gửi sang renderer; chỉ code main đăng ký `onSettingsChanged`. `recent`: tối đa 20 mục, `name` cắt còn 256 code point.
> - `media:import`: path chưa được cấp quyền đọc trả `MEDIA_NOT_FOUND` giống file không tồn tại; file nằm trong thư mục cache bị từ chối như nguồn. Mỗi file lỗi riêng, file khác vẫn nhập. Nhập xong asset vẫn `ok` dù job dẫn xuất bị từ chối (chỉ ghi log).
> - `media:ensureDerived`: main chỉ làm việc với path có quyền đọc và fingerprint khớp file hiện tại, rồi tự probe lại (không tin `probe` renderer gửi). Từ chối vì hàng đợi đầy hoặc hết chỗ chỉ làm asset đó không có job; job đã xếp của asset trước vẫn được trả. Lỗi `JOB_RUNNING`/`DISK_FULL` chỉ trả khi không xếp được job nào. Thumbnail và waveform tạo từ proxy và được xếp khi job proxy thành công; khi phải tạo proxy, ref của chúng chưa có trong phản hồi này mà chỉ thấy qua `job:progress`/`job:done`/`job:list`. Khi proxy đã có trong cache, chúng được xếp ngay và có trong phản hồi. Kế hoạch (chưa có trong code, chốt 2026-11-14): contract v3 thêm `refused: { assetId, code }[]` vào phản hồi để renderer biết asset nào không có job.
> - Giới hạn job dẫn xuất: tối đa 2 job dẫn xuất chạy cùng lúc (`export` chạy trước và không tính); tối đa 500 job chờ; thời gian tối đa 6 h (`JOB_TIMEOUT_CAP_MS`), mặc định `max(120 s, 4× thời lượng)`; nguồn dài hơn 24 h bị từ chối (`MEDIA_UNSUPPORTED`). Output bị chặn bằng `-fs`: proxy = thời lượng(s) × 1,5 MB + 50 MB, waveform PCM = thời lượng(s) × 8000 × 2 × 1,5 + 1 MB, mỗi loại tối đa 20 GiB. Chạm trần là thất bại (`MEDIA_UNSUPPORTED`, `reason='invalid-data'`), file bị bỏ, vì ffmpeg thoát 0 sau khi cắt cụt. Chỗ trống ổ cache: proxy cần `ceil(trần/2)`, kiểm lúc xếp job và lại lúc job nhận slot; waveform cần đúng trần PCM, kiểm lúc job nhận slot. Thiếu chỗ ⇒ `DISK_FULL`, không spawn.
> - `media:getDerived`: `thumbsSpritePath` là một PNG lưới cố định, ô 160x90, một ô mỗi `thumbIntervalUs` (1 000 000 µs), tối đa 50 cột và 3600 ô (8000x6480 px); số ô/cột/hàng suy ra bằng `thumbnailGrid(durationUs)` ở `src/shared/thumbnail-sprite.ts` (hợp đồng không có field cột; hiện chưa có code renderer nào gọi hàm này). `waveformPath` là 1 byte mỗi 10 ms (`samplesPerPeak` = 80 mẫu ở 8 kHz). Request không có fps nên proxy lấy theo profile của lần `media:ensureDerived` gần nhất cho `assetId`; chưa có (sau khi khởi động lại) thì lấy proxy mới nhất trên đĩa cho fingerprint.
> - `beto-media://local/<path>`: chỉ phục vụ file trong thư mục dẫn xuất (proxies/thumbs/waveforms), còn lại 404 (path bị từ chối và path không tồn tại cùng 404). Chỉ `GET`/`HEAD`; một `Range` đơn; tối đa 64 stream mở cùng lúc, vượt thì 503 kèm `Retry-After: 1`. `<video>`/`<img>` nạp URL này phải đặt `crossorigin="anonymous"`.

> Ghi chú hành vi (2026-11-20, P06 relink, không đổi chữ ký, `IPC_CONTRACT_VERSION` vẫn 2):
> - `dialog:pickFolder`: `path` trả về là đường dẫn chuẩn hoá. Main chỉ ghi nhớ thư mục đó làm "search root" (`allowSearchRoot`, `src/main/dialog/dialog-ipc.ts`); nó KHÔNG phải quyền đọc, nên file bên trong không đọc, nhập (`media:import`) hay băm (`media:relinkCheck`) được. Huỷ hộp thoại ⇒ `{ path: null }`, không đăng ký gì. Search root bị xoá cùng các quyền khác khi project đổi hoặc cửa sổ đóng (`clearGrants`).
> - `media:relinkCheck`: `candidatePath` phải đã có quyền đọc đúng file đó (từ `dialog:openMedia`, hoặc là file một lần `media:relinkSearch` đã khớp); file chưa cấp quyền, không tồn tại, không phải file thường hoặc nằm trong thư mục cache ⇒ `MEDIA_NOT_FOUND` (`details.reason='no-such-file'`). Khớp khi size, `headTailSha256` và `durationUs` (ffprobe, so bằng nhau) đều trùng asset: khi đó trả `{ match: true, candidateFingerprint }`. File khác ⇒ lỗi `FINGERPRINT_MISMATCH` (`retryable: false`, `details.candidateFingerprint` = fingerprint đo được; `durationUs` = 0 nếu ffprobe không đọc được file), nên nhánh `match: false` của kiểu trả về không bao giờ xảy ra. Byte trùng nhưng ffprobe lỗi ⇒ trả nguyên lỗi probe, không phải mismatch: `MEDIA_PROBE_FAILED`, hoặc `MEDIA_NOT_FOUND` với `details.reason` `permission-denied`/`no-such-file` (`relink-service.ts:70`, `probe.ts:48`). Version contract không đổi vì mã lỗi đã có trong danh sách. "Vẫn dùng file này" (xác nhận lần hai ở UI) đi qua `media:import`, không qua kênh này.
> - `media:relinkSearch`: `folder` phải đúng thư mục `dialog:pickFolder` vừa trả và chỉ dùng được một lần (main xoá nó khi nhận); thư mục khác, thư mục con của nó hoặc lần gọi thứ hai ⇒ `IO_PERMISSION_DENIED` (`reason='not-granted'`). Đang có một lần tìm chạy ⇒ `JOB_RUNNING` (kiểm trước khi lấy search root, nên thư mục vẫn dùng được). Thư mục là, hoặc nằm trong, thư mục dẫn xuất của cache ⇒ `IO_PERMISSION_DENIED` (`reason='cache-folder'`); thư mục chỉ chứa cache (home, `/`) vẫn được tìm và file cache bị bỏ qua từng file. Không phải thư mục ⇒ `reason='not-a-folder'`.
> - Cách tìm (`src/main/media/relink-walk.ts`, `relink-service.ts`): duyệt theo chiều rộng, theo thứ tự tên; không theo symlink (mọi symlink bị bỏ qua, kể cả link trỏ vào trong thư mục); bỏ mục ẩn (tên bắt đầu bằng `.`), bundle `.app`/`.photoslibrary` và thư mục con trên thiết bị khác (mount point, so `st_dev`). Giới hạn (`RELINK_LIMITS`): 20 000 file, 50 000 thư mục, độ sâu 32, 120 s. Chạm giới hạn hoặc hết giờ thì dừng và trả `ok` với những gì đã khớp, phần còn lại vào `unresolved` (hợp đồng không có field "bị cắt"; chỉ log mã lý do dừng và số lượng). Lọc theo size trước khi băm, chỉ file trùng hash mới bị ffprobe. Chỉ file khớp đủ (size, hash, duration) mới được `allowRead` (đường dẫn chuẩn hoá, phải nằm trong thư mục gốc), nên `matches[].path` dùng ngay được cho `media:ensureDerived`. Mỗi asset nhận tối đa một khớp.

> Ghi chú hành vi (2026-11-25, P08 export, không đổi chữ ký, `IPC_CONTRACT_VERSION` không đổi; mã nguồn `src/main/export/`):
> - `export:start`, `VALIDATION_ERROR` kèm `details.reason`. Từ `createExportService` (`src/main/export/export-service.ts`), theo thứ tự kiểm: `preset-aspect` (:72), `project-invalid` (:73, vi phạm ràng buộc project), `rasters-unsupported` (:75, `rasters` không rỗng bị từ chối cho đến P10), `not-granted` (:79, `outputPath` không đến từ hộp thoại lưu), `extension` (:80, không phải `.mp4`), `not-writable` (:84, thư mục đích không ghi được). Từ `compileExport` (`src/shared/export-compiler/compile-export.ts`): `preset-aspect` (:23, kiểm lần hai), `empty-timeline` (:25), `asset-path-missing` (:31), `too-many-inputs` (:44, quá 64 input video mỗi đoạn hoặc 256 input audio, `export-limits.ts:4-5`). Từ `clipOnFrameGrid` (`src/shared/export-compiler/frame-grid.ts:20`): `clip-too-short`. Từ `validateFilterScript` (`src/shared/export-compiler/validate-filter-script.ts:70-84`, gọi ở `compile-export.ts:48`): `label-not-allowed`, `filter-not-allowed`, `option-not-allowed`, `value-not-allowed` (đồ thị filter bị từ chối). Tất cả reason trên chỉ có ở `export:start`. Payload sai schema (gồm `rasters` sai dạng) trả `VALIDATION_ERROR` không có `reason`, chỉ có `details.errors` (`src/main/ipc/ipc-dispatch.ts:13`), như mọi kênh.
> - `export:start`, `MEDIA_NOT_FOUND` (`export-service.ts:52,56`): `details.reason` là `not-granted` (asset đang dùng chưa có quyền đọc), `unreadable` (`EACCES`) hoặc `missing`. Khác `no-such-file` của `media:import`. `DISK_FULL` (`ENOSPC`) hoặc `INTERNAL` khi không khởi động được (`export-service.ts:94,128,129`).
> - `export:start` khi đã có một export đang chạy hoặc đang khởi động ⇒ `JOB_RUNNING` (`export-service.ts:41,136`), kiểm trước mọi kiểm tra khác.
> - `EXPORT_OUTPUT_EXISTS`: `details.reason` là `exists` (đích có sẵn, `overwrite=false`) hoặc `is-input` (đích là chính một input của project, kiểm trước `exists`, kể cả khi `overwrite=true`). Trả ngay từ `export:start` (`export-service.ts:90,91,104`) và lại ở bước công bố file khi job xong, qua `job:failed` (`src/main/export/export-publish.ts:69,76,78`; đích có thể đã thành bản sao của input hoặc đã xuất hiện trong lúc ffmpeg chạy). `dialog:saveExport` cũng trả mã này (`src/main/dialog/dialog-ipc.ts:44`).
> - `FFMPEG_EXIT_NONZERO` của job `export` (`src/main/jobs/job-errors.ts:51,67`): `details.reason = 'segment-frame-count'` khi một đoạn video không có đúng số khung đã lập kế hoạch (ffmpeg thoát 0; payload không có số khung, đường dẫn hay stderr); các trường hợp ffmpeg thoát ≠ 0 mang reason phân loại từ stderr trong tập cố định `format-not-whitelisted`, `invalid-data`, `no-such-file`, `permission-denied`, `filter-graph-error`, `encoder-error`, `timeout`, `unknown` (`src/main/ffmpeg/ffmpeg-spawn-policy.ts:6-14,39-52`; `timeout` do runner quyết định, không do bộ phân loại).
> - `cache:clear`: chỉ xoá proxies, thumbs, waveforms (`src/main/cache/cache-manager.ts:47,161`), không bao giờ xoá `export-tmp` (chỉ quét lúc khởi động bằng `src/main/export/export-tmp-sweep.ts`, gọi ở `src/main/index.ts`). Trả `JOB_RUNNING` khi runner còn bất kỳ job nào hoặc export đang bận, kể cả khi export đang khởi động mà job chưa vào runner (`cache-manager.ts:172`, `src/main/export/export-activity.ts:13-14`, nối ở `src/main/media/media-ipc.ts:17,23`). `freedBytes` không gồm file tạm export.

## Changelog
| Ngày | Phiên bản | Thay đổi |
|---|---|---|
| 2026-11-11 | 1 (draft) | Bản đầu, chưa freeze. Freeze khi T-007 duyệt plan + stack. |
| 2026-11-13 | 1 (frozen) | Freeze ở P01. Thêm `window.api.registerDroppedFiles(files: File[]): Promise<Result<{ paths: string[] }>>`: preload lấy đường dẫn bằng `webUtils.getPathForFile` rồi gọi kênh nội bộ `dialog:registerDropped` (Q3, chủ sản phẩm duyệt 2026-11-12). Kênh này không cho renderer gọi trực tiếp để renderer không vượt được path guard. |
| 2026-11-14 | 2 | `dialog:openMedia` và `dialog:registerDropped` trả `{ paths: string[]; skipped: string[] }`; `window.api.registerDroppedFiles(files: File[]): Promise<Result<{ paths: string[]; skipped: string[] }>>` (finding L9: renderer báo được file bị bỏ qua). Đuôi project chốt là `.beto.json` cho `dialog:openProject`/`dialog:saveProject` (main ép đuôi; xem ghi chú hành vi). Request không đổi. Lưu project/export: đích sau khi giải symlink phải có đúng đuôi, sai thì `IO_PERMISSION_DENIED` với `details.reason='extension-mismatch'` (không đổi version). |
