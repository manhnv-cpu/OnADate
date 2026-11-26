# Phase 01 — Scaffold, contract dùng chung (IPC + data model), shell bảo mật, CI

## Context Links
- `docs/API_CONTRACT.md` (freeze ở đây) · `database/DATABASE_DESIGN.md` · `database/INDEX_STRATEGY.md` · `docs/SYSTEM_ARCHITECTURE.md` (bảo mật) · ADR-003 · FR-004, NFR-011
- Báo cáo spike `reports/fullstack-developer-<YYMMDD>-spike-adr001-results.md` · `plan.md` D1-D4, Q3

## Overview
- Priority P0 · Status pending · Effort L (2 dev × 1 tuần, pair). Chạy song song P02 (không chung file).
- Dựng repo, mọi script npm, freeze IPC contract v1 + kiểu dữ liệu + store, cửa sổ bảo mật (AC-039), CI. Phase sau chỉ cắm vào stub/glob.

## Key Insights
- Sau freeze, đổi contract = tăng `IPC_CONTRACT_VERSION` + Changelog.
- Điểm cắm bằng `import.meta.glob`: `src/renderer/features/*/inspector-section.tsx`, `*/toolbar-actions.ts`, `*/locales/{vi,en}.json` ⇒ phase sau thêm file, không sửa file chung.
- `timelineDurationUs` = điểm cuối lớn nhất của clip video, text, cue; chỉ khi không có mục hình nào mới tính clip audio (FR-019: nhạc dài hơn bị cắt).

## Requirements
- Functional: preload chỉ expose `window.api` (`invoke`, `on`, + `registerDroppedFiles` nếu Q3 duyệt); main validate payload bằng `ajv` (API_CONTRACT Conventions); undo ≥ 100 bước (FR-004, giữ 200); i18n VI/EN (OQ-015).
- Non-functional: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, CSP chỉ `self` + `beto-media:`, chặn `window.open`/navigation (NFR-011, AC-039). Test hook chỉ có khi build với `BETO_TEST_HOOKS=1`.

## Interfaces
Produces (tên/chữ ký giữ nguyên ở mọi phase):
```ts
// src/shared/ipc-contract.ts
export const IPC_CONTRACT_VERSION = 1;
export type Result<T> = { ok: true; data: T } | { ok: false; error: AppError };
export interface AppError { code: ErrorCode; message: string; details?: Record<string, unknown>; retryable: boolean }
export type ErrorCode = /* đúng bảng Error codes của API_CONTRACT */;
export interface IpcChannels { 'project:open': { req: { path: string }; res: {...} }; /* mọi channel */ }
export interface IpcEvents { 'job:progress': {...}; /* mọi event */ }
export type ChannelName = keyof IpcChannels; export type EventName = keyof IpcEvents;
export interface WindowApi {
  invoke<C extends ChannelName>(c: C, req: IpcChannels[C]['req']): Promise<Result<IpcChannels[C]['res']>>;
  on<E extends EventName>(e: E, cb: (p: IpcEvents[E]) => void): () => void;
}
// src/shared/app-error.ts
ok<T>(data: T): Result<T>; fail(code: ErrorCode, message: string, details?: Record<string, unknown>): Result<never>; isRetryable(code: ErrorCode): boolean
// src/main/ipc/ipc-router.ts
registerHandler<C extends ChannelName>(c: C, h: (req: IpcChannels[C]['req']) => Promise<Result<IpcChannels[C]['res']>>): void
// src/main/window/send-to-renderer.ts
sendToRenderer<E extends EventName>(e: E, payload: IpcEvents[E]): void
// src/main/security/path-guard.ts
allowPath(p: string): void; allowDirectory(dir: string): void; isAllowedPath(p: string): boolean
// src/main/paths/app-paths.ts  (BETO_USER_DATA_DIR / BETO_CACHE_DIR chỉ khi !app.isPackaged)
appPaths(): { userData; cache; autosave; logs; proxies; thumbs; waveforms; exportTmp: string }
// src/main/logging/logger.ts
log.info|warn|error(msg: string, meta?: Record<string, unknown>): void   // logs/main.log, xoay 5 × 5 MB
// src/main/test-hooks/main-test-hooks.ts → globalThis.__betoMainTest
registerMainTestHook(name: string, fn: (...a: unknown[]) => unknown): void
// src/main/media/media-protocol.ts (stub; P04 hiện thực)
MEDIA_SCHEME = 'beto-media'; registerMediaProtocolHandler(): void
// src/shared/media-url.ts
toMediaUrl(absPath: string): string; fromMediaUrl(url: string): string
// src/shared/time.ts
frameToUs(n: number, fps: 30 | 60): number      // round(n*1e6/fps)
usToFrame(us: number, fps: 30 | 60): number     // round(us*fps/1e6)
snapToFrameUs(us: number, fps: 30 | 60): number; usToFfmpegTime(us: number): string /* "12.345678" */; msToUs(ms: number): number
// src/shared/dnd-mime.ts
ASSET_DRAG_MIME = 'application/x-beto-asset-id'
// src/shared/project/project-types.ts — đúng DATABASE_DESIGN (ProjectV1 … RecentProject, Fingerprint, MediaProbe); CURRENT_SCHEMA_VERSION = 1
// src/shared/project/project-schema.ts (Ajv2020)
validateProjectV1(doc: unknown): { ok: true; project: ProjectV1 } | { ok: false; errors: string[] }
// src/shared/project/project-constraints.ts
checkProjectConstraints(p: ProjectV1): ConstraintViolation[]
ConstraintViolation = { code: 'REF_MISSING'|'CLIP_OVERLAP'|'SOURCE_RANGE_INVALID'|'TRANSITION_TOO_LONG'|'FADE_TOO_LONG'|'TIMELINE_TOO_LONG'|'ZERO_LENGTH'; entityId: string; message: string }
// src/shared/project/timeline-index.ts
buildTimelineIndex(p: ProjectV1): TimelineIndex; activeItemsAt(idx: TimelineIndex, tUs: number): ActiveItems
ActiveItems = { video: { trackId: string; clips: Clip[] }[] /* order thấp→cao */; audio: Clip[]; text: TextOverlay[]; subtitle: SubtitleCue | null }
timelineDurationUs(p: ProjectV1): number; clipDurationUs(c: Clip): number
// src/renderer/state/project-store.ts
EditCommand = { label: string; run(draft: Draft<ProjectV1>): void }
Selection = { kind: 'clip'|'textOverlay'|'subtitleCue'|'transition'|'track'; id: string }
ProjectState = { project: ProjectV1 | null; path: string | null; dirty: boolean; canUndo: boolean; canRedo: boolean; selection: Selection | null; revision: number }
projectStore: { getState(); subscribe(l): () => void; load(p: ProjectV1, path: string | null): void; apply(cmd: EditCommand): Result<void>;
  undo(): void; redo(): void; markSaved(path: string): void; select(s: Selection | null): void; close(): void }
useProjectStore<T>(sel: (s: ProjectState) => T): T
// src/renderer/state/playback-store.ts
playbackStore: { getState(): { playheadUs: number; isPlaying: boolean }; seek(us: number): void; play(): void; pause(): void; subscribe(l): () => void }; usePlayback(sel)
// src/renderer/state/derived-store.ts  (gọi media:getDerived, nghe job:done)
DerivedInfo = { proxyUrl?: string; thumbsSpriteUrl?: string; thumbIntervalUs?: number; waveformUrl?: string; samplesPerPeak?: number }
useDerived(assetId: string): DerivedInfo | undefined; refreshDerived(assets: MediaAsset[]): Promise<void>
// src/renderer/i18n/i18n.ts
t(key: string, params?: Record<string, string | number>): string; setLocale(l: 'vi' | 'en'): void; useT(): typeof t
// src/renderer/features/inspector/inspector-section-types.ts
InspectorSection = { id: string; order: number; appliesTo(s: Selection, p: ProjectV1): boolean; Component: React.FC<{ selection: Selection }> }
// src/renderer/app/toolbar-action-types.ts
ToolbarAction = { id: string; order: number; labelKey: string; isEnabled(s: ProjectState): boolean; run(): void | Promise<void> }
// src/renderer/test-hooks/register-test-hooks.ts → window.__betoTest
registerTestHook(name: string, fn: (...a: unknown[]) => unknown): void   // no-op khi __TEST_HOOKS__ = false
// src/renderer/api.ts
api: WindowApi
// tests/support/project-builder.ts
makeProject(o?), makeAsset(o?), makeTrack(kind, o?), makeClip(o), makeTextOverlay(o), makeCue(o), makeTransition(o)
// tests/e2e/support/launch-app.ts
launchApp(o?: { env?: Record<string, string> }): Promise<{ app: ElectronApplication; page: Page; userDataDir: string; cacheDir: string }>
stubDialog(app: ElectronApplication, method: 'showOpenDialog' | 'showSaveDialog', result: unknown): Promise<void>
```
Script npm (chuỗi chính xác):
```json
"dev": "electron-vite dev", "build": "electron-vite build", "lint": "eslint .",
"typecheck": "tsc --noEmit -p tsconfig.node.json && tsc --noEmit -p tsconfig.web.json",
"test:unit": "vitest run --project unit", "test:integration": "vitest run --project integration",
"test:e2e": "BETO_TEST_HOOKS=1 electron-vite build && playwright test --project e2e",
"test:golden": "BETO_TEST_HOOKS=1 electron-vite build && playwright test --project golden",
"test:perf": "BETO_TEST_HOOKS=1 electron-vite build && playwright test --project perf",
"ffmpeg:build": "bash scripts/ffmpeg/build-ffmpeg-lgpl.sh",
"ffmpeg:check-license": "node scripts/ffmpeg/check-ffmpeg-buildconf.mjs",
"fixtures:gen": "node scripts/fixtures/generate-fixtures.mjs",
"dist": "electron-vite build && electron-builder --mac dmg zip --arm64 --publish never",
"verify:dist": "bash scripts/release/verify-dist-signing.sh"
```

## Related Code Files
Create (mọi đường dẫn tương đối gốc repo):
- Gốc: `package.json` (Electron `45.3.0` exact; deps khác ghim exact lúc cài) + lockfile, `tsconfig{,.node,.web}.json`, `electron.vite.config.ts` (define `__TEST_HOOKS__`), `eslint.config.mjs`, `vitest.config.ts` (projects `unit`, `integration` + `passWithNoTests`), `playwright.config.ts` (projects `e2e`, `golden`, `perf`), `.gitignore` (`vendor/`, `out/`, `dist/`, `tests/fixtures/media/generated/`, `test-results/`), `.github/workflows/ci-verify.yml`
- `src/main/index.ts`, `src/main/window/{create-main-window,send-to-renderer}.ts`, `src/main/ipc/{ipc-router,register-all-handlers}.ts`, `src/main/security/path-guard.ts`, `src/main/paths/app-paths.ts`, `src/main/logging/logger.ts`, `src/main/test-hooks/main-test-hooks.ts`, `src/main/dialog/dialog-ipc.ts` (đủ `dialog:*`)
- Stub: `src/main/{app/app,project/project,settings/settings,media/media,media/relink,jobs/jobs,subtitle/subtitle,export/export,update/update}-ipc.ts`, `src/main/media/media-protocol.ts`
- `src/preload/index.ts` · `src/shared/{ipc-contract,ipc-schemas,app-error,time,dnd-mime,media-url}.ts` · `src/shared/project/{project-types,project-schema,project-constraints,timeline-index}.ts`
- `src/renderer/{index.html,main.tsx,api.ts}`, `src/renderer/app/{AppShell.tsx,Toolbar.tsx,toolbar-action-types.ts,locales/vi.json,locales/en.json}`, `src/renderer/state/{project-store,playback-store,derived-store}.ts`, `src/renderer/i18n/i18n.ts`, `src/renderer/test-hooks/register-test-hooks.ts`, `src/renderer/features/inspector/{InspectorPanel.tsx,inspector-section-types.ts}`, placeholder `src/renderer/features/{project,media-bin,timeline,preview,export,relink,about}/index.tsx`
- Test: `tests/support/project-builder.ts`, `tests/e2e/support/launch-app.ts`, `tests/unit/shared/*.test.ts`, `tests/unit/renderer/{state/project-store,i18n}.test.ts`, `tests/e2e/security/web-preferences.spec.ts`

## Implementation Steps
1. Scaffold electron-vite React-TS, thêm eslint/vitest/playwright/ajv/immer, ghi các script ở mục Interfaces. Chạy `npm run lint && npm run typecheck && npm run build`. Expected: exit 0.
2. Test `tests/unit/shared/time.test.ts`: `test_time_frameToUs_30fps_frame1_returns_33333`, `test_time_usToFrame_roundtrip_0_to_108000_frames_exact`, `test_time_usToFfmpegTime_formats_6_decimals`. Chạy `npm run test:unit -- tests/unit/shared/time.test.ts`. Expected: FAIL (module chưa có). Viết `time.ts`. Expected: PASS.
3. Test `ipc-contract.test.ts`: `test_ipcContract_channel_names_match_api_contract_doc` (đọc `docs/API_CONTRACT.md`, so tập channel/event với keys của `ipcRequestSchemas` và danh sách event). Expected: FAIL. Viết `ipc-contract.ts` + `ipc-schemas.ts` (ajv; `Uint8Array` qua keyword `instanceof`). Expected: PASS.
4. Test `project-schema.test.ts`: `test_projectSchema_valid_builder_project_passes`, `test_projectSchema_float_time_field_rejected` (µs phải là integer), `test_projectSchema_missing_schemaVersion_rejected`. FAIL → viết `project-types.ts`, `project-schema.ts`, `tests/support/project-builder.ts` → PASS.
5. Test `project-constraints.test.ts`: `test_constraints_overlap_same_track_returns_CLIP_OVERLAP`, `test_constraints_crossfade_overlap_equal_duration_allowed`, `test_constraints_transition_longer_than_half_clip_returns_TRANSITION_TOO_LONG`, `test_constraints_timeline_over_60min_returns_TIMELINE_TOO_LONG`. FAIL → viết → PASS.
6. Test `timeline-index.test.ts`: `test_timelineIndex_activeItemsAt_returns_video_bottom_to_top`, `test_timelineIndex_duration_ignores_longer_music`, `test_timelineIndex_build_200_clips_under_50ms`. FAIL → viết → PASS.
7. Test `project-store.test.ts`: `test_projectStore_apply_violation_returns_VALIDATION_ERROR_state_unchanged`, `test_projectStore_undo_redo_150_steps_restores_states`, `test_projectStore_history_capped_at_200`. FAIL → viết `project-store.ts`, `playback-store.ts` → PASS.
8. Main + preload: window (webPreferences mục Non-functional, CSP, `setWindowOpenHandler` deny, chặn `will-navigate`), router, stub, dialog, path-guard, app-paths, logger, test hooks.
9. Test e2e `web-preferences.spec.ts`: `test_window_webPreferences_all_windows_sandboxed_isolated_no_node` (main: `BrowserWindow.getAllWindows()` → `webContents.getLastWebPreferences()`), `test_preload_exposes_only_contract_api` (renderer: `Object.keys(window.api)`, `typeof require === 'undefined'`, `invoke('x:y')` → `VALIDATION_ERROR`). Chạy `npm run test:e2e -- tests/e2e/security/web-preferences.spec.ts`. Expected: FAIL trước bước 8, PASS sau.
10. Renderer shell: `AppShell`, `Toolbar` (glob `toolbar-actions.ts`), `InspectorPanel` (glob `inspector-section.tsx`), `i18n.ts` (glob locales), `derived-store.ts`, placeholder features. Thêm `test_i18n_missing_key_returns_key` vào `tests/unit/renderer/i18n.test.ts`. FAIL → viết → PASS.
11. Q3 (nếu chủ sản phẩm duyệt ở T-007): thêm `registerDroppedFiles(files: File[]): Promise<Result<{ paths: string[] }>>` vào `WindowApi` + channel nội bộ `dialog:registerDropped`, cập nhật `docs/API_CONTRACT.md` Changelog (freeze v1). Không duyệt → bỏ bước này.
12. CI `ci-verify.yml`: job `verify` (`ubuntu-latest`: `npm ci`, `lint`, `typecheck`, `test:unit`); job `macos` (runner theo báo cáo spike: `macos-15` hoặc `[self-hosted, macOS, ARM64]`): restore cache key `ffmpeg-n9.0.2-${{ hashFiles('scripts/ffmpeg/**') }}` → `vendor/ffmpeg` (thiếu thì bỏ qua), có ffmpeg thì `npm run fixtures:gen`, rồi `test:integration`, `test:e2e`. Expected: workflow xanh.

## Todo List
- [ ] Scaffold + scripts · [ ] shared kernel (bước 2-7) · [ ] main/preload + AC-039 · [ ] shell/glob/i18n · [ ] Q3 · [ ] CI

## Success Criteria
- `npm run lint`, `typecheck`, `test:unit`, `test:e2e` exit 0; AC-039 PASS.
- `test_ipcContract_channel_names_match_api_contract_doc` PASS ⇒ contract freeze; PM ghi ngày freeze vào Changelog contract.

## Risk Assessment
- Contract thiếu channel phát hiện muộn → tăng version; giảm bằng test so tài liệu (bước 3) và Q3.
- Undo bằng patch tốn RAM → giới hạn 200 bước; đo lại ở P14.
- Glob làm thứ tự UI không ổn định → sắp theo `order`.

## Security Considerations
- Renderer không tin cậy: chỉ `window.api`; main validate schema + `isAllowedPath` trước mọi I/O.
- Test hook chỉ có khi build với `BETO_TEST_HOOKS=1`. Kiểm: sau `npm run build`, `rg -l __betoTest out/` không in gì.
- Override `BETO_*_DIR` chỉ khi `!app.isPackaged`.

## Conflict Prevention
- Song song P02: không tạo gì trong `scripts/`, `licenses/`, `ffmpeg-build.yml`; script npm chỉ trỏ tới file P02.

## Rollback
- Revert MR của phase. Không có dữ liệu người dùng.
