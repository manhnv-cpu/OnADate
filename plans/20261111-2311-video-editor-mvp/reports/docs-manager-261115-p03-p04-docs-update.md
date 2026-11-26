## Summary
- Report: /Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/reports/docs-manager-261115-p03-p04-docs-update.md
- Mode: update · Repo: /Users/nguyenvanmanh/AI-Workspace/src/OnADate (T-021..T-024, P03 + P04)
- Docs changed:
  - docs/API_CONTRACT.md: error columns of `settings:set`, `recent:remove`, `project:open`, `project:autosave`, `project:recover`, `media:ensureDerived`, `cache:getUsage` note; error-code rows `MEDIA_*`, `CACHE_MISS`, `JOB_*`, `DISK_FULL`; will-quit line under job cancel; new behaviour-note block "2026-11-15" (project trust, autosave limits, settings clamp, media/job limits, sprite grid, beto-media rules). `IPC_CONTRACT_VERSION` text left at 2 (see Needs decision 1). No Changelog row added (no signature or version change).
  - docs/SYSTEM_ARCHITECTURE.md: `persist:beto` session binding of `app` and `beto-media`, derived-dirs-only serving, P13 rule; grant lifetime (fixed stale "xoá grant khi đóng project"); logging rule (error codes only, `-v error`).
  - docs/TECHNICAL_DESIGN.md: import notes (derived from proxy, queue order, sprite grid, waveform, cache limit live); autosave limits/retention/grantedMedia/discard timing; watchdog 6 h cap and resource caps; will-quit; new section "Renderer stores" (cursor `{epoch,id}`, `getCursor`/`markSaved`/`markDirty`, derived-store error semantics, LRU 300); module row pointer.
  - docs/DEVELOPMENT_GUIDELINES.md: filled "Coding conventions" (logs = codes only, `-v error`, Result) and "Testing" (commands, ffmpeg-shim e2e rule); status line changed TEMPLATE -> PARTIAL. Other sections stay empty.
- Verified against: src/shared/{ipc-contract,ipc-error-codes,thumbnail-sprite}.ts; src/main/project/{project-ipc,project-commands,autosave-service,project-file-service,io-errors}.ts; src/main/settings/{settings-ipc,settings-store,recent-projects}.ts; src/main/media/{derived-service,derived-plan,derived-jobs,probe-parser,media-import-service,media-protocol,media-protocol-handler,media-ipc,waveform-peaks}.ts; src/main/jobs/{job-runner,job-errors,job-finalize,cancel-on-quit,error-code,jobs-ipc}.ts; src/main/ffmpeg/{run-process,ffmpeg-spawn-policy,ffmpeg-paths}.ts; src/main/cache/{cache-manager,cache-limit-wiring,free-space}.ts; src/main/window/{beto-session,app-protocol,create-main-window}.ts; src/main/security/web-contents-hardening.ts; src/main/index.ts; src/renderer/state/{project-store,derived-store}.ts; src/renderer/features/project/project-actions.ts; tests/e2e/media/quit-kills-children.spec.ts; package.json scripts. Reports and PROJECT_STATUS read for context only; each statement above was re-read in code.
- Gaps:
  - Contract v3 is NOT in code: `src/shared/ipc-contract.ts` still has `IPC_CONTRACT_VERSION = 2` and no `refused` field on `media:ensureDerived` (rg `refused` finds only internal variables). Documented as "planned, not in code".
  - `maxLength`/`maxItems` schema caps "with contract v3" (PROJECT_STATUS 2026-11-14): not verified as a v3 change; `src/shared/ipc-schemas.ts` has older caps (e.g. `media:import` 500 paths) and `cacheLimitBytes` has only `minimum: 0`. Not documented as a v3 item.
  - No renderer consumer of `thumbnailGrid` or `DerivedInfo.error` exists yet; docs say so.
  - `settings:get`/`changed` event: no `settings:changed` event exists in `IpcEvents`. Only main-side `onSettingsChanged`. Documented that way.
  - Not run: no test, build or e2e (as briefed). The reviewer's "e2e not run" claims for quit-kills-children, cache-limit-setting, permissions-denied were not re-verified by me.
  - ARCHITECTURE_DECISIONS.md and database/DATABASE_DESIGN.md not reviewed for P03/P04 drift (not in the brief).
- Stale found, not fixed:
  - docs/SYSTEM_ARCHITECTURE.md line 5: "Mọi quyết định ở đây là Proposed ... chờ spike" while PROJECT_STATUS says ADR-001..003 Accepted (2026-11-13). Header status "DRAFT v0.1" on API_CONTRACT/SYSTEM_ARCHITECTURE/TECHNICAL_DESIGN also predates the freeze.
  - docs/API_CONTRACT.md line 12 `IPC_CONTRACT_VERSION = 2` is correct for code; the heading text of the frozen-contract intro (line 6) still says "freeze trước khi code song song", fine.
  - docs/TECHNICAL_DESIGN.md Import diagram line "proxy ... h264_videotoolbox ... aac" not re-checked against `derived-jobs.ts` (spike report says `-q:v 60` on arm64, `-b:v 4M` otherwise).
  - Code, not docs: `src/main/index.ts:28-29` and `src/main/ipc/ipc-dispatch.ts:17` still log `{ err }`/`{ reason }`; listed under "Known places" in DEVELOPMENT_GUIDELINES.md.
- Needs decision: see questions below.

## What conflicted between the brief/reports and code
- "contract v3 — `refused` returned": code is v2, field absent. Followed code; wrote it as a planned item (source: PROJECT_STATUS PM ruling 2026-11-14).
- Brief "settings get/changed channels": only `settings:get` and `settings:set` exist; no changed event to the renderer.
- Brief "P03 `project:close`": not in code; deferred to v3 per PROJECT_STATUS. Documented as absent.
- Dev report said sprite is single-row in the first round; later round and code use the grid. Docs follow code (`src/shared/thumbnail-sprite.ts`).
- Free-space check: proxy is checked at queue time and at job start; waveform only at job start (`derived-plan.ts` queue path). Documented exactly that, not "both for every job".

## Unresolved questions
1. Should `IPC_CONTRACT_VERSION` and the docs jump to 3 now, or only when `refused`/`project:close` land in code?
   - Khuyến nghị: keep 2 in docs until code changes (as done); bump docs, code, `ipc-contract.ts` header and the Changelog row in the same commit as the first v3 field.
   - Hệ quả nếu chọn sai: docs ahead of code make the test that keeps `ERROR_CODES` equal to the doc table and any contract-version check misleading; docs behind code hide a breaking change from P05+ developers.
   - Độ tin cậy: cao.
2. Who adds the "contract v3" Changelog row and the `refused` / `project:close` / schema-cap entries to the contract table when they are implemented?
   - Khuyến nghị: the developer of the v3 task, with docs-manager updating the tables; project-manager records status only.
   - Hệ quả nếu chọn sai: the planned note in `docs/API_CONTRACT.md` ("chưa có trong code") stays after the field ships, becoming a stale status flag.
   - Độ tin cậy: trung bình.
3. Should the "DRAFT v0.1 / Proposed" headers of the five docs be refreshed now that ADR-001..003 are Accepted and the contract is frozen?
   - Khuyến nghị: yes, one small docs-manager pass after the owner accepts ADR-004..006 (ADR status is owner-decided, not mine).
   - Hệ quả nếu chọn sai: readers treat accepted decisions as provisional; low impact.
   - Độ tin cậy: trung bình.
4. Is the `{ err }` logging in `src/main/index.ts` and `src/main/ipc/ipc-dispatch.ts` an accepted exception or a ticket?
   - Khuyến nghị: ticket (T-027-sized): log `errorCode(err)` there too, then delete the "Known places" line from `docs/DEVELOPMENT_GUIDELINES.md`.
   - Hệ quả nếu chọn sai: a handler that throws with a path in its message still lands in `main.log`, against the rule the doc now states.
   - Độ tin cậy: cao.
