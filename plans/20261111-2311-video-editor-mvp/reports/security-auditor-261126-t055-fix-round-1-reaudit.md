## Summary
- Scope: /Users/nguyenvanmanh/AI-Workspace/src/OnADate · working tree (no git). Range: the 20 files under `src/` and `tests/` changed after my first audit (22:56). · surface: IPC trust boundary (renderer → main → ffmpeg), file-system read, process lifetime · env: Electron main on macOS, fake ffmpeg shims, local tests only
- Verdict: CLEAN. S-01, S-02 and S-03 are closed, each with a test that fails when its fix is removed. Fix round 1 adds no new finding. No verdict floor applies.
- Findings: 0 Critical, 0 High, 0 Medium, 0 Low · scanner: 0 findings on 20 files (`/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t055r1/scan.md`) · gitleaks: not run (not installed) · npm audit: not run (no dependency change; no git to diff the lockfile)
- Top finding: none. All 9 mutants of the three fixes fail the suite.
- Not assessed: real ffmpeg on hostile media (same as round 0); whether the other channels that carry `project` should get the same IPC path bound (see Còn lại 2).

## Findings
None.

### Closure of round-0 findings
| ID | Fix (path:line) | Test | Mutant result (scratch) |
|---|---|---|---|
| S-01 | Supersede check moved to `src/main/media/still-frame-service.ts:109` `if (mine !== ticket) return superseded();` (was :104) | `test_stillFrame_concurrent_requests_spawn_at_most_one_ffmpeg` (`tests/unit/main/media/still-frame-service.test.ts:124`) and 2 siblings (:146, :165) | Line 109 deleted: 3 failed, including the concurrency test. Line 137 `ticket += 1` deleted: 1 failed (:165). |
| S-02 | `let closed = false` at :52, set first in `cancelAll` at :136, checked at the top of `render` at :97. A `cancelAll` that lands mid-request bumps the ticket (:137), so :109 stops it. | `test_stillFrame_request_after_cancelAll_does_not_spawn` (:181); e2e `test_stillFrame_real_quit_kills_a_still_decode_that_is_running` | :97 deleted: red. :136 deleted: red. Both deleted (the round-0 code): red. |
| S-03 | `src/shared/ipc-schemas.ts:37` `asset = { allOf: [MediaAsset, { type:'object', properties:{ originalPath: absPath } }] }`; `absPath` at :17 (`^/`, max 4096, no NUL) | `test_ipcSchema_stillFrame_rejects_long_or_relative_originalPath`, `test_ipcSchema_%s_rejects_a_relative_asset_path` (`tests/unit/shared/ipc-contract.test.ts:106,120`) | Schema reverted to a plain `MediaAsset`: 4 failed. `maxLength` dropped: 1 failed. `^` anchor dropped: 4 failed. |
| Low 5 (code-reviewer) | `src/renderer/features/preview/use-preview-engine.ts:25`: a reply whose size differs from the request is refused | `tests/unit/renderer/preview/fetch-still.test.ts` | Size check removed: 1 failed |

### The S-03 bound on `relinkCheck` / `relinkSearch` / `ensureDerived`: security impact
- The effect is positive. It bounds the payload: before, `assets` (up to 5,000 items, :38) could carry unbounded strings. Now each path is at most 4,096 code points, so at most about 16 KB of UTF-8.
- No bypass found.
  - Probe P1 sent 9 bad paths on all four channels. Each was refused on every channel: 1 MB, 4097 chars, relative, NUL, empty, `../etc/passwd`, `~/x`, `C:\x`, `file:///etc/passwd`. One bad asset in an `ensureDerived` batch refuses the whole batch.
  - Under `allOf`, an extra asset property, an array `originalPath` and a missing `originalPath` are still refused. `MediaAsset`'s own `additionalProperties:false` still applies.
  - Four shapes pass the schema, as designed: `/tmp/../etc/passwd`, a path with a newline, 4,095 astral characters, and 4,095 `a`. Authorization stays with `resolveAllowed`, which round 0 showed denies traversal and symlink escape (`path-guard.ts:57-58,78`).
- Relink handlers do not read `asset.originalPath` at all (`rg originalPath src/main` shows only `still-frame-service.ts:100`, `derived-service.ts:52`, `export-service.ts:51` and the project/autosave code). So on the relink channels the bound only limits input size; it changes no access decision.
- Which data can now be refused: the app only writes canonical absolute paths (`media-import-service.ts:42`, `asset-resolver.ts:27`), and macOS `PATH_MAX` is 1024. A request is refused only when a `.beto` file was hand-crafted with a relative or over-long `originalPath`. `asset-resolver.ts:23-25` keeps such a path as it is and marks the asset missing. Relink and derived requests for that project then fail with `VALIDATION_ERROR`. This only affects availability for the crafted file; there is no confidentiality or integrity impact. The functional side belongs to code-reviewer.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| Renderer → `media:stillFrame` | oversize or relative path, NUL, extra props, type confusion | `ipc-schemas.ts:17,37,70`; `MediaAsset` `additionalProperties:false` | none |
| Renderer → relink / ensureDerived | the same, in batches of up to 5,000 | `ipc-schemas.ts:38,68,71,72` | none (crafted-project availability note above) |
| Requests → ffmpeg fan-out | N concurrent requests, staggered requests | ticket check `still-frame-service.ts:102,109`; stop previous `:103`; `current` set with no await between :109 and :124 | none |
| Quit → child lifetime | spawn after quit, quit during the access/stop window | latch `:52,97,136`; ticket bump `:137`; `cancel-on-quit.ts:15-16` on `will-quit` only, which is never vetoed (`rg preventDefault src/main`: only `before-quit` in `export-quit-guard.ts:31`) | none |
| Main → renderer reply | wrong-size bitmap drawn full-frame, SharedArrayBuffer | `use-preview-engine.ts:25` | none |

## Checked, no finding
- Probe P2:
  - A `render` followed by `cancelAll` in the same tick gives `JOB_CANCELLED` with `runs 0`.
  - 3 more renders after that all give `JOB_CANCELLED`.
  - A fresh service still decodes (`ok: true`, `runs 1`).
- Probe P3: 20 staggered requests on `hang-silent` gave `maxLive 1`. After `cancelAll`, 0 processes were alive. `runs 20` means each request started its own ffmpeg in turn, with never two alive at once.
- e2e `tests/e2e/media/still-quit-kills-decode.spec.ts` ran in the scratch copy through `npm run e2e:locked`: 1 passed (6.3 s).
- Log lines added in round 1 carry only `{assetId, sourceUs}`, no path (`still-frame-service.ts:44,75,78,81,84,120`). stderr is still redacted (`:78,:81`).
- Test helper `killLeftovers` kills only processes whose argv has the test's own `--tag` (`tests/unit/main/media/live-fake-processes.ts:4-9,13-14`). It cannot hit another agent's processes.
- Scanner: 0 findings on the 20 changed files.

## Đã thay đổi
- Only this report. No repo file was edited.
- Scratch: `/private/tmp/claude-501/-Users-nguyenvanmanh-AI-Workspace/6c661fcb-553b-43b3-8a57-7474f4d37557/scratchpad/t055r1/`. It holds: `w/` (a copy of src, tests, scripts, vendor, docs and configs, with `node_modules` symlinked), `w/tests/unit/probe/reaudit-probe.test.ts`, `mut.py`, `mut-*.log`, `mut-summary.txt`, `probe-out.txt`, `e2e.log` and `scan.md`.
- No `rm` was used. No process was killed: none of my own were left over. Pid 30931 (`scratchpad/rv2`, tag `still-29952-…`) belongs to another agent; I left it alone. The protected pids were not touched.

## Đã kiểm chứng
- Repo untouched: `find <repo> -path <repo>/node_modules -prune -o -type f -newer t055r1/ref-start -print` gave no output. The e2e build wrote only the scratch `out/`.
- After the mutant run, the three mutated files in scratch are byte-identical to the repo (`cmp` ok).
- Unit runs on unmodified code:
  - `tests/unit/main/media` + `ipc-contract` + `fetch-still` + probes: 14 files, 145 tests passed, rc 0.
  - Probe file alone: 3/3 passed.
- Mutants: 9/9 red (`mut-summary.txt`).

## Chưa kiểm chứng
- Whether an IPC invoke can reach main after `will-quit`; this is still the S-02 precondition. The latch now makes the question moot.
- The full unit, integration and e2e suites. I ran only the files in scope; the dev report covers the full runs.
- Real ffmpeg on hostile media.

## Còn lại
1. owner: code-reviewer. Decide whether failing the whole batch when one crafted `originalPath` is bad (relink, ensureDerived) is acceptable behaviour. It has no security impact.
2. Optional hardening, outside this fix and not new: `project:save`, `project:autosave` and `export:start` carry `project`, whose `MediaAsset.originalPath` is still unbounded (`ipc-schemas.ts:33,62,63,76`). `resolveAllowed` checks the path at `project-commands.ts:138` and `export-service.ts:51`. Autosave runs every 1-30 s. The cost is bounded the same way as round-0 S-03. I did not rate it.
3. owner: docs-manager. Add the `API_CONTRACT.md` changelog row for the stricter asset path (dev open question 1).

## Câu hỏi mở
1. Should the same IPC-side path bound also cover assets inside `project` on `project:save`, `project:autosave` and `export:start`?
   - Khuyến nghị: not in T-055. Open a P09 hardening ticket. Bounding there would refuse to save or export a project that a crafted `.beto` file opened, so it needs a product decision.
   - Hệ quả nếu chọn sai: doing it now can block saving a user's (crafted or corrupted) project. Never doing it leaves a bounded, low-value amplification on a channel that fires every few seconds.
   - Độ tin cậy: medium.
2. Should a crafted asset path be refused per asset instead of failing the whole relink or ensureDerived batch?
   - Khuyến nghị: leave it as is for security. A per-asset error is a UX choice for code-reviewer or the planner. Main still gives no access either way.
   - Hệ quả nếu chọn sai: refusing the whole batch makes a crafted project unable to relink or build proxies. Relaxing it per asset without care could reopen unbounded strings.
   - Độ tin cậy: high.
