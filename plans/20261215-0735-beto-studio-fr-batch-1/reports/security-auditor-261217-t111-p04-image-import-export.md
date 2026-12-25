## Summary
- Scope: OnADate worktree agent-a923c16eb5e0be1ef, branch feat/t111-images-p04, `85d2540..working tree` (26 modified + 15 untracked) · surface: upload (untrusted image files → ffmpeg decoders), project-file input · env: Electron 45 desktop, vendor ffmpeg 9.0.2 LGPL (all decoders built, demuxers aac/concat/image2/lavfi/mov/mp3/rawvideo/wav, protocols file/pipe); experiments ran locally in the scratchpad only
- Verdict: MERGE_WITH_FOLLOWUP. No Critical or High findings. I recommend landing S-01 inside phase 04 anyway: it is about 20 lines, and it is the answer to dev question 2.
- Findings: 0 Critical, 0 High, 1 Medium, 2 Low · scanner: 0 findings over 41 files (`/private/tmp/claude-501/s/268136240296/scratchpad/audit-p04/scan.md`) · gitleaks: not run (not installed) · npm audit: not run (no lockfile in the range)
- Top finding: S-01. Export and still-frame decode an image asset with none of the import caps. A crafted project can name a 441 KiB PNG that is refused at import, and the export-like ffmpeg run on it peaked at 5.2 GB RSS.
- Not assessed: the phase 05 renderer preview of images (not written yet). HEIF demux through `mov` (HEIC is off; that path is pre-existing video surface). The pre-existing video path has no pixel cap: see "Pre-existing, outside RANGE".

## Findings
### S-01 [Medium] Image caps run only at import; export and still-frame trust the project's `kind`/probe (dev Q2 + scope 5, 6)
- Boundary: `.beto.json` file (untrusted) → project:open grant → `export:start` / still-frame → ffmpeg image2 decoder.
- Scenario: someone sends a project that contains `bomb.png` (12000×12000 grey, 441 KiB) plus a `.beto.json` asset `{kind:'image', relativePath:'bomb.png', probe:{width:16,height:16,…}}`. On open, `asset-resolver.ts:19` grants the `.png` path through the media extension rule. No probe runs. The user places the clip and exports, or scrubs it so a still frame is rendered. ffmpeg decodes the full picture with no `-max_pixels`, and with `-loop 1 -framerate 30` it does that 30 times per second. A file swapped on disk after a real import reaches the same decode.
- Measured: the export-like command (the app's preArgs and chain, 1 s) on bomb.png took 8.9 s wall, 41 s user CPU and **5,199,478,784 B max RSS**. `checkImageHeader` on the same file returns `image-too-large`, so import refuses it.
- Evidence:
  - `src/main/export/export-service.ts:57` `const path = resolveAllowed(asset.originalPath, 'read');`. That line and the `access()` at 59 are the only checks per asset.
  - `src/main/media/still-frame-service.ts:99` does the same, and `:111` takes `r.asset.kind` from the renderer.
  - `src/shared/export-compiler/clip-source-chain.ts:41` puts no pixel cap on the image input.
  - Guard expected: the same `checkImageFile` that `src/main/media/probe.ts:24-41` runs before ffprobe.
- Kind confusion was tested and is closed. `kind:'image'` on `.mp4`/`.mov`/`.png`-content files: ffmpeg picks the demuxer by extension and answers `Format not on whitelist 'image2'`. `kind:'video'` on `.jpg` or a `%03d.png` name answers `Format not on whitelist 'mov,mp3,aac,wav'`. Constraints refuse an image on an audio track (`project-constraints.ts:48`).
- Impact: a memory/CPU DoS of the user's machine. A 16000² picture is estimated at about 9 GB, which can freeze an 8 GB Mac. The project and the media can come from someone else. There is no data or code-execution impact. The same impact is already reachable through the pre-existing video path (see below), so this is Medium, not High.
- Remediation:
  - Move `checkImageFile` out of `probe.ts` into a shared helper such as `src/main/media/image-file-check.ts`.
  - In `assetPathsOf` (export-service.ts:53) and in still-frame `render()` before spawn: `codec = imageCodecOf(path)`. Refuse with `MEDIA_UNSUPPORTED` reason `kind-mismatch` when `(asset.kind === 'image') !== (codec !== null)`. Then `await checkImageFile(path, codec)` for each image and return its error.
  - Cost is at most 512 KiB read per picture.
  - Do not add `-max_pixels` to the export input as the only fix. With `-loop 1` a decode error loops until the 60 s watchdog (S-02).
  - The window between the check and ffmpeg's own open stays open. Accept it: it needs local write access to the media folder.
- Verify with:
  - `test_exportStart_image_asset_bomb_header_is_image_too_large_without_spawn` in `tests/unit/main/export/export-service.test.ts`. Arrange: project with `kind:'image'` → 12000×12000 PNG header file. Act: `start()`. Assert: `MEDIA_UNSUPPORTED image-too-large`, runner got no job.
  - `test_stillFrame_image_kind_on_mp4_path_is_refused_without_spawn`, same pattern.
- Confidence: high (measured; code paths read).

### S-02 [Low] An undecodable JPEG passes import; export then spins until the 60 s stall watchdog
- Boundary: picked/dropped `.jpg` → probe → export or still frame.
- Scenario: `dsof.jpg` is a valid 16×16 JPEG with a second SOF0 (16000×16000) inserted before DHT/SOS. `sof55.jpg` has a JPEG-LS SOF after the SOF0 instead. Both pass `checkImageHeader` (16×16), which stops at the first SOF. ffprobe with the app's arguments exits rc 0 with stream 16×16 and **0 frames**. `parseImageProbe` accepts the file because it reads only the stream size. At export the decoder fails on every packet and `-loop 1` re-reads the file forever: killed at 90 s by my alarm, 61 s user + 77 s sys, 6.6 MB RSS. stdout has no `-progress` block, so `STALL_WATCHDOG_MS` (60 s) ends the job with `JOB_STALLED`; still frames end at the 20 s timeout. PNG content in a `.jpg` (crafted project only) spins the same way.
- Evidence: `src/main/media/image-probe.ts:96-101` takes width/height from `streams[]`. `frames[0]` is read only for orientation (`:79-80`) and is never required.
- Impact: up to 60 s of more than one core per export attempt, and a misleading "stopped making progress" error. Memory stays bounded: the decoder refuses the size change, and a concatenated second JPEG is ignored (measured, 16 MB).
- Remediation: in `parseImageProbe`, return `unreadable()` unless `frames[0]` exists with integer `width`/`height` equal to the stream's. The probe already asks for `-show_frames -read_intervals %+#1`.
- Verify with: `test_probeImage_no_decoded_frame_is_invalid_data` in `tests/unit/main/media/probe-image.test.ts`. Arrange: JSON with a mjpeg stream 16×16 and `frames: []`. Act: `parseImageProbe`. Assert: `MEDIA_PROBE_FAILED invalid-data`. Add an integration case with a dsof fixture.
- Confidence: high (measured).

### S-03 [Low] The spawn policy does not enforce `-pattern_type none` on image2 inputs
- Boundary: any `ExportInput` of kind `image` → `inputArgs` (`export-job-spec.ts:20`).
- Scenario: the trap is real. In my run, `a%03d.png` next to a 12000×12000 `a001.png` probed as 12000×12000 without the option and 16×16 with it. Every user-image input carries `-pattern_type none` today (`probe.ts:58`, `clip-source-chain.ts:41`). But `overlay-stage.ts:39` adds an image2 input without it. That path is app-made (`<cache>/export-tmp/export-XXXX/raster-<uuid>.png`), so it is not exploitable. Still, `validateFfmpegArgs` (`ffmpeg-spawn-policy.ts:80-91`), the "last line of defence", would not catch a future image path that forgets the option.
- Remediation: in `validateFfmpegArgs`, refuse an `-i` whose `-format_whitelist` is `image2` unless `-pattern_type none` comes earlier in the same input group. Add `-pattern_type none` to the overlay-stage preArgs.
- Verify with: `test_validateFfmpegArgs_image2_input_without_pattern_type_none_is_refused` in the spawn-policy unit test file.
- Confidence: high.

## Pre-existing, outside RANGE (not counted)
- The video path has no pixel cap. A 442 KiB `.mov` with one 12000×12000 PNG frame (`-c:v copy` of bomb.png) is accepted by the app's video probe arguments: rc 0, png 12000×12000, probe RSS 438 MB. `probe-parser.ts:59-61` checks only `width >= 1`. Proxy, thumbnails and export then decode it without a cap, because every decoder in the build is reachable inside `mov`. This is why S-01 is Medium: the image caps are only as strong as this path. Khuyến nghị: separate ticket, pixel cap in `probe-parser.ts` + `-max_pixels` on the video ffprobe.

## Threat model
| Boundary | Threats considered | Controls found (path:line) | Gaps |
|---|---|---|---|
| dialog/drop → grant | other file types, symlink | `allowed-extensions.ts` (jpg/jpeg/png only; heic/heif not granted), `vet-media-paths.ts:37` | none |
| grant → probe | `%d`/glob, magic≠ext, HEIC, size bomb, FIFO, symlink | `probe.ts:21` O_NOFOLLOW/O_NONBLOCK, `:29-33` regular file + 64 MiB + header, `:50` HEIC before spawn, `:58` `-max_pixels` + `-pattern_type none` + image2 whitelist | S-02 (no decoded-frame requirement) |
| header parser | unbounded walk, recursion, overflow, truncated SOF/IHDR | `image-probe.ts:45-59` (4096 steps, forward only, `pos+9` bound, `len<2` null), `:61-64` IHDR at 12, `:73-74` w,h ≥ 1 and JS double product | first-SOF-only (S-02) |
| project:open → export/still | crafted kind/probe, swap after import | path guard, whitelists by kind (`export-job-spec.ts:19`), constraints | S-01 |
| export/still args | pattern, script options, protocols | `clip-source-chain.ts:41`, `validateFfmpegArgs` | S-03 |
| schema v3 / IPC v6 | kind injection, migration | `project-schema-defs.ts:72` enum, `MIGRATIONS[2]` identity | none beyond S-01 |

## Checked, no finding
- `-pattern_type none` is on every user-image input: probe `probe.ts:58`, export `video-clip-chain.ts:75-76` → `clip-source-chain.ts:41`, still frame `still-frame-pass.ts:42-43` → the same chain.
- A `%d` name under a video kind cannot reach image2: the media whitelist refuses it (tested).
- Text named `.jpg` → `invalid-data`. PNG bytes in `.jpg` and JPEG bytes in `.png` → `image-codec-mismatch`. All tested on the real `checkImageHeader`.
- Header bomb (16000² SOF) → `image-too-large`. bomb.png → `image-too-large`.
- Only mjpeg/png decode user pictures. image2 picks the codec from the extension, and the grant rule allows only jpg/jpeg/png. Every other extension is guessed as `mov` and refused under `image2` (tested).
- Concatenated JPEG (small + 16000² header): only the first picture is decoded (16 MB RSS).
- Still-frame: one ffmpeg at a time (`still-frame-service.ts:102`), 20 s timeout, audio refused (`:57`).
- Derived jobs: none for images (`derived-plan.ts:41,49`).
- Scanner clean. Targeted unit tests: `npx vitest run` probe-image, clip-source-chain-image and project-constraints-image gave 3 files, 20 passed.

## Next steps
1. fullstack-developer: S-01 (recheck in export-service + still-frame) and S-02 (require a decoded frame) in phase 04. S-03 can go with them or follow.
2. tester: the four tests named above, plus a `dsof.jpg` fixture.
3. code-reviewer: re-review after the fixes. The Risk line can stay Low.
4. PM: open the video pixel-cap ticket (pre-existing).

## Unresolved questions
1. Dev Q2: should the export trust an image imported earlier? Khuyến nghị: không chấp nhận như hiện tại. Kiểm tra lại header (`checkImageFile` + kind↔đuôi) trong main ở `export:start` và still-frame, làm ngay trong phase 04 (S-01). Không thêm `-max_pixels` vào input export (lặp lỗi tới watchdog). Hệ quả nếu chọn sai: nếu chấp nhận, một project gửi kèm PNG 441 KiB làm ffmpeg chiếm khoảng 5 GB RAM khi xuất. Nếu chỉ dùng `-max_pixels`, mỗi lần xuất tốn 60 s CPU rồi báo JOB_STALLED. Độ tin cậy: cao (đã đo).
2. The video path has no pixel cap (pre-existing). Should it be fixed in T-111? Khuyến nghị: tách ticket riêng, không chặn T-111. Hệ quả nếu chọn sai: nếu gộp vào T-111, phạm vi phase 04 phình ra và chạm Track A (probe-parser dùng chung CLI). Nếu bỏ qua hẳn, cap ảnh có thể bị vượt qua bằng `.mov` chứa PNG. Độ tin cậy: cao.

## Re-check 1 (after dev "Fix round 1", 2026-12-17)
- Scope: the same worktree, still uncommitted. I read `image-file-check.ts`, the wiring in `export-service.ts:66-67` and `still-frame-service.ts:109-111`, the first-frame check at `image-probe.ts:101-104`, the new branch at `ffmpeg-spawn-policy.ts:93,97`, and the preArgs at `overlay-stage.ts:39`.
- Verdict: **MERGE_WITH_FOLLOWUP**. S-01 and S-03 are closed. S-02 is closed for import. One Low remains (R-01). The decision on it is yours: accept or fix (question 3 below).
- Findings now: 0 Critical, 0 High, 0 Medium, 1 Low (R-01) · scanner on the 8 changed files: 0 findings · the dev's guard tests and policy tests: 5 files, 29 passed.

### How I tested
I wrote my own attack test in the scratchpad (`/private/tmp/claude-501/s/268136240296/scratchpad/audit-p04/rt/recheck.test.ts`). It uses the real `setupExportHarness`, the real `createStillFrameService` and the vendor ffmpeg. Every asset in it is forged: `kind` and `probe` are invented, as they would be in a crafted project. The run (`npx vitest run --config …/rt/vitest.recheck.config.mts`) exited 0. It did not touch `out/`, so no lock was needed.

| Attack | Result | Spawned? |
|---|---|---|
| A. Export of a forged `kind:'image'` → bomb.png (12000², 441 KiB) | `MEDIA_UNSUPPORTED image-too-large` | no (`runner.list()` = 0) |
| B. Export of `kind:'image'` on a `.mp4` / `kind:'video'` on a `.jpg` | `kind-mismatch` / `kind-mismatch` | no |
| C. Still frame on the bomb / `kind:'video'` on a `.jpg` | `image-too-large` (2 ms) / `kind-mismatch` | no |
| D. Export of `img-double-sof-16x16.jpg` / `img-jpegls-sof55-16x16.jpg` through a forged project | job starts, then `JOB_STALLED` "stopped making progress" after **60,185 ms / 60,180 ms** | yes, spins |
| E. Still frame on the same two files | `JOB_STALLED` (timeout) after **20,008 ms / 20,003 ms** | yes, spins |

- S-01: **closed**. Both sites run the check before temp-dir/compile/spawn. It opens the file with O_NOFOLLOW, applies the 64 MiB cap, checks the header, and checks that `kind` agrees with the extension.
- S-02: **closed for import**. `parseImageProbe` now needs `frames[0]` to match the stream size. I also checked three corrupt pictures I made by hand: an IDAT-corrupted PNG, a truncated JPEG and a JPEG with corrupt scan data. ffprobe decodes no frame for any of them, so import refuses them.
- S-03: **closed**. `validateFfmpegArgs` is called from `spawn-ffmpeg.ts:25` (which covers probe and still frame) and from `run-job-steps.ts:41,44`. The pattern option is reset after each `-i`.
- PM ruling noted: a swapped picture that is valid but has another size (≤ 50 MP) is accepted. That only changes the framing.

### R-01 [Low] An undecodable picture reached through a forged project or a swap spins to the watchdog (this answers dev Q2)
- The dev's Q2 expected "ffmpeg exits non-zero → EXPORT_FAILED, not a hang". **That is not what happens.** The header check passes these files: the first SOF says 16×16. Then image2 `-loop 1` retries the failing decode and prints no `-progress`. The job ends as `JOB_STALLED` after about 60 s (export) or 20 s (still frame), not promptly.
- The three hand-made corrupt pictures (`badidat.png`, `trunc.jpg`, `badscan.jpg`) behave the same way. In the export-like command each was still running when my 15 s alarm killed it. So a header-only check cannot close this class.
- Impact: CPU only (more than one core), bounded by the watchdog, about 6.6 MB RSS. There is one export at a time and one still frame at a time, and a newer still-frame request stops the previous one. The user sees a misleading "stopped making progress" message. It needs a forged project or a file swapped after import.
- Remediation options:
  - (a) Accept it as Low and document it.
  - (b) In `assetPathsOf`, for each image asset, re-run `probeFile(path)`. It already decodes one frame under `-max_pixels` with a 30 s timeout. Refuse when it fails. Cost: one decode per distinct picture before the job starts.
  - (c) Partial: let `jpegSize` walk on to SOS and refuse a second SOF or a SOF other than C0/C1/C2. That closes the two fixtures, but not corrupt entropy data.

## Unresolved questions (Re-check 1)
3. R-01: accept the 60 s / 20 s spin for an undecodable picture that reaches export through a forged project or a swap? Khuyến nghị: chấp nhận (Low) cho T-111 và ghi vào known limitations. Nếu PM muốn lỗi rõ ràng thay cho JOB_STALLED, chọn (b): gọi lại `probeFile` cho mỗi ảnh trong `assetPathsOf`. Không chọn (c) một mình. Hệ quả nếu chọn sai: nếu chấp nhận, người dùng mở project giả mạo mất tối đa 60 s CPU cho mỗi lần xuất và nhận thông báo sai nguyên nhân. Nếu chọn (b), xuất chậm thêm một lần decode cho mỗi ảnh (≤ 30 s timeout mỗi ảnh). Độ tin cậy: cao (đã chạy thật: 60,185 ms và 20,008 ms).
