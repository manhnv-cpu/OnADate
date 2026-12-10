# P11 refresh · planner · 2026-12-03

Plan: `/Users/nguyenvanmanh/AI-Workspace/src/OnADate/plans/20261111-2311-video-editor-mvp/`. Direct mode (no SU). Owner approved the refresh on 2026-12-03. I touched no code, docs, plan.md, progress.md or PROJECT_STATUS.md, ran no git, deleted nothing.

## Files written
- `phase-11-audio-mix-gain-detach-fade.md`: rewritten as the index (56 lines, 8 074 B). Holds decisions D1-D6, the AC table, the IPC and shared-file statement, conflict prevention and rollback.
- `phase-11a-gain-fade-shared-formula-export-preview-inspector.md`: new (≈106 lines, 15 269 B). Gain and fade end to end. Covers AC-022, AC-023, AC-025.
- `phase-11b-detach-audio-command-inspector-av-sync.md`: new (73 lines, 8 848 B). Detach audio. Covers AC-024.
- The split follows the P10 pattern. One file would have gone over 15 KB because Vietnamese is multi-byte.

## What the code says (read 2026-12-03)
- Export stub: `audioGainFilters(_clip, _track): string[]` returns `[]` (`src/shared/export-compiler/stages/audio-gain-stage.ts:4`). Its only call is `audio-chain.ts:24`, before `adelay`. The audio pass runs once over the whole timeline, with `amix normalize=0`, `apad`, `atrim` (`audio-chain.ts:28`).
- Preview stub: `clipGainAt(p, clip, tUs)` returns 1 (`src/renderer/preview-engine/audio/audio-gain-plan.ts:5`). It is called every frame through `audio.setGain` (`frame-renderer.ts:76`). `setGain` uses `setValueAtTime` (`audio-engine.ts:66`).
- Mute and `audioEnabled=false` already exclude a clip in both paths: `timeline-index.ts:102-107` and `frame-plan.ts:54-59`. Music longer than the picture is already cut: `timeline-index.ts:142-155` plus `atrim`.
- Filter schema S-01 has no `volume` and no `afade` (`filter-option-schema.ts:22-29`). Values must match `^-?\d+(\.\d+)?$` (`validate-filter-script.ts:12`). The FFmpeg build enables `volume`, `afade` and `volumedetect` (`scripts/ffmpeg/configure-flags.txt`).
- The data fields exist from P01: `project-types.ts:63-97`, schema gain −60…+12 at `project-schema-defs.ts:12`, `FADE_TOO_LONG` at `project-constraints.ts:53`. A video asset on an audio track is allowed (`:47`). The video proxy keeps its audio (`src/main/media/derived-jobs.ts:63`).
- UI: no clip inspector section exists yet, and no UI selects a track (`TrackHeader.tsx` only has flag buttons). The track mute button already exists (`TrackHeader.tsx:8`). The toolbar width is locked by `tests/e2e/text/toolbar-layout.spec.ts`, which requires 1100 px, one-line labels and no overflow.

## Old phase text vs code: mismatches fixed
1. `volume=-6dB` does not pass validation, since only numbers are allowed. The plan now writes linear factors and adds 2 keys to the schema. The old plan never added them.
2. `audioGainFilters` has no clip duration on the export grid, so fade-out could end up to half a frame late. The plan adds a `durUs` parameter, a one-line change in `audio-chain.ts:24`.
3. The old test `test_audioGainStage_muted_track_emits_volume_0` was wrong. Muted clips never reach the stage, so the plan tests "no audio stream" instead (Q-S1).
4. The old AC-025 test used music, but `music-7min.m4a` has a 0.5 Hz tremolo. The product t·(0.6+0.4·sin πt) falls near t = 1 s, so "monotonic" would fail because of the source itself. The plan uses `sine-1khz-10s.wav` instead (Q1).
5. The old Security section said detach writes a new file through `.part`/`O_EXCL`. Detach writes no file: it reuses the asset. That section is removed.
6. The old `tests/support/audio-analysis.ts` would break `npm run typecheck`, because `tsconfig.web.json:12` includes `tests/support/**` and the file needs `node:child_process`. The helper moves to `tests/integration/audio/`.
7. The old plan put a "Tách audio" button in the toolbar. That risks the 1100 px layout test, and P12 adds 3 buttons there. The button moves into the inspector (D5).
8. The old AC-022 "mixed" check used a fixed RMS level. Music RMS is −18 to −22 dBFS and the beep is −21 dBFS, so a naive window comparison only gives about 1 dB. The plan compares windows 2 s apart, which have the same tremolo phase, for a margin of +3.4 dB.

## Decisions taken (owner or PM confirms; Q-list below)
- D1: linear `volume` factor plus `afade curve=tri`. No validator change.
- D2: `audioGainFilters(clip, track, durUs)`.
- D3: one formula in `src/shared/audio-gain.ts`.
- D4: preview `setTargetAtTime` with a 10 ms time constant (Q5).
- D5: no toolbar button. Track gain and detach live in the clip inspector (Q4).
- D6: detach copies gain and fades and keeps no link afterwards (Q3).

## OWNED (exact paths)
**11a create:** `src/shared/audio-gain.ts`; `src/renderer/features/audio/{audio-commands.ts,audio-actions.ts,AudioInspector.tsx,inspector-section.tsx}`; `src/renderer/features/audio/locales/{vi,en}.json`; `tests/unit/shared/audio-gain.test.ts`; `tests/unit/shared/export-compiler/audio-gain-stage.test.ts`; `tests/unit/renderer/audio/{audio-gain-plan,audio-commands,audio-actions}.test.ts`; `tests/integration/audio/{audio-analysis.ts,audio-analysis.test.ts,audio-export.test.ts,music-bed.test.ts}`; `tests/e2e/audio/audio-inspector.spec.ts`.
**11a modify:** `src/shared/export-compiler/stages/audio-gain-stage.ts` (whole file); `src/shared/export-compiler/audio-chain.ts:24`; `src/shared/export-compiler/filter-option-schema.ts:22-29` (+2 keys); `src/renderer/preview-engine/audio/audio-gain-plan.ts`; `src/renderer/preview-engine/audio-engine.ts:62-67`; `tests/unit/renderer/preview/audio-engine.test.ts:15` plus 1 new test.
**11b create:** `src/renderer/features/audio/{detach-audio-command.ts,detach-audio-actions.ts}`; `tests/unit/renderer/audio/{detach-audio-command,detach-audio-effects,detach-audio-actions}.test.ts`; `tests/integration/audio/detach-av-sync.test.ts`; `tests/e2e/audio/detach.spec.ts`.
**11b modify:** `src/renderer/features/audio/AudioInspector.tsx` and `locales/{vi,en}.json` (11a's own files).
**Must not touch:** `stages/{overlay,transition,color-adjust}-stage.ts`, `video-clip-chain.ts`, `compile-export.ts`, `segment-plan.ts`, `preview-engine/passes/**`, `frame-renderer.ts`, `frame-plan.ts`, `src/shared/project/**`, `src/shared/ipc-*.ts`, `src/main/**`, `features/{timeline,text,subtitles,effects}/**`, every `toolbar-actions.ts`, `tests/e2e/text/**`, `tests/golden/**`, `tests/unit/renderer/preview/passes-stub.test.ts`, `scripts/ffmpeg/**`, `tsconfig*.json`, `package.json`, `docs/**`.

## IPC / schema / shared files
- IPC: no change, so no v5. `IPC_CONTRACT_VERSION` stays 4. The project schema is unchanged and no migration is needed.
- P10 shared files: none touched (overlay-stage, video-clip-chain, compile-export, segment-plan, export-service, raster check, ipc, frame-renderer, overlay-pass).
- Shared files P11 does change: `filter-option-schema.ts` (additive), `audio-chain.ts` (1 line), `audio-engine.ts` (D4).

## Likely overlap with P12 (color + transitions)
- **`filter-option-schema.ts`** is the only file both phases edit. P11 adds `volume` and `afade` in the audio block (`:22-29`). P12 adds `lutyuv`/`hue`/`xfade`/`fade` (and possibly `settb`) in the video blocks. The conflict is additive; the phase that merges second rebases.
- **Semantics:** `clip.fadeInUs/fadeOutUs` are audio fades (`DATABASE_DESIGN.md:63`). P12's video fades are `Transition` `fadeFromBlack/fadeToBlack`. P12's `clipFadeFilters` must not read these fields for the picture. `segment-plan.ts:40-43` already treats them as no-cut zones. Neither phase edits `segment-plan.ts`.
- **Inspector:** both add a section for a clip selection. P11 uses `id 'audio', order 10`. P12 must use a different id; for a stable order it should also use a different order value.
- **Toolbar:** P11 adds no button. P12's planned 3 buttons alone carry the risk to `toolbar-layout.spec.ts`.
- **`passes-stub.test.ts`:** P12 will edit it (color and transition identity). P11 does not need to, because the default clip still gets gain 1.
- `features/effects/**`, `color-adjust/transition` pass and stage files: no overlap with P11.

## plan.md edits for the PM (I did not touch plan.md)
- P11 row (`plan.md:25`): link the index plus 11a and 11b. Owns = the OWNED list above (short form: `F/audio/**`, `src/shared/audio-gain.ts`, `preview-engine/audio/audio-gain-plan.ts`, `preview-engine/audio-engine.ts`, `S/audio-gain-stage.ts`, `audio-chain.ts`, the `filter-option-schema.ts` audio block, `tests/{unit/renderer/audio,unit/shared/audio-gain.test.ts,unit/shared/export-compiler/audio-gain-stage.test.ts,integration/audio,e2e/audio}/**`, `tests/unit/renderer/preview/audio-engine.test.ts`). Rollback: "revert 11b then 11a; no migration". Effort M (11a M, 11b S-M).
- Dependencies: P07+P08 → P11a → P11b.
- AC row (`plan.md:44`): `npm run test:integration -- tests/integration/audio` (PCM decoded and RMS computed in JS; `volumedetect` mean for AC-023), plus `npm run test:unit -- tests/unit/renderer/audio`, plus `npm run e2e:locked -- tests/e2e/audio`.
- Docs follow-up after P11 (docs-manager): `docs/TECHNICAL_DESIGN.md:27,56,71,110` still call gain/fade a stub.

## Risks (top)
- The AAC level in the first and last 10 ms is estimated at about −65 dBFS against a −50 threshold. It is not measured yet; step 11a/7 measures it. If it lands close to the threshold, do not lower the threshold.
- `filter-option-schema.ts` is shared with P12; it needs a merge order.
- Combined gain up to +24 dB with `amix normalize=0` can clip. There is no limiter (out of scope).
- A detached clip adds one hidden `<video>` decode in the preview. AC-015 is re-measured at P14.

## Questions for the owner
- **Q1** AC-025 says "clip nhạc". The plan uses `sine-1khz-10s.wav` as the music clip because the tremolo in `music-7min.m4a` makes the "monotonic over the first 1 s" check fail at the source. Accept?
  Khuyến nghị: accept the sine (steady signal, deterministic).
  Hệ quả nếu chọn sai: if the music fixture is required, the AC-025 test fails for a reason unrelated to the code. That needs a new steady music fixture (P02 file) or an envelope-corrected metric, about 0.5 day.
  Độ tin cậy: cao.
- **Q2** AC-023 says "mute track thì im lặng". When every audible clip is on a muted track, the export has no audio stream (Q-S1: no `anullsrc`). Does "no audio stream" count as silent?
  Khuyến nghị: yes. Mixed projects are covered by the unit check that the muted clip is not in the audio pass.
  Hệ quả nếu chọn sai: if a silent audio stream is required, the FFmpeg build must change (`anullsrc`, P02 + license gate), about 1-2 days.
  Độ tin cậy: cao.
- **Q3** Detach (D6): the new audio clip copies gain and fades. Afterwards it is not linked: moving or trimming the video clip does not move the audio. Accept for MVP?
  Khuyến nghị: accept. FR-021 only requires the same timing at the moment of detach.
  Hệ quả nếu chọn sai: if linked move is expected, timeline move/trim (P05 files) must change, about 2-3 days, and it may conflict with P12's transition shifting.
  Độ tin cậy: trung bình.
- **Q4** UI (D5): track gain, fades and the "Tách audio" button live in the clip's inspector section. No toolbar button, no track selection UI. Accept?
  Khuyến nghị: accept. It needs no P05 edit and puts no extra width pressure on the toolbar layout gate.
  Hệ quả nếu chọn sai: a toolbar button or track-header gain changes P05/toolbar files and can turn `toolbar-layout.spec.ts` red together with P12's buttons, about 1 day.
  Độ tin cậy: trung bình.
- **Q5** D4 changes a finished P07 file (`audio-engine.ts` `setGain` → `setTargetAtTime` 10 ms) so preview fades do not step at frame rate. No AC measures this. Keep it in P11?
  Khuyến nghị: keep it. It is 1 line plus 1 test, and FR-022's purpose is a fade that does not jump.
  Hệ quả nếu chọn sai: dropping it leaves audible stepping in preview fades; keeping it, the worst case is a 10 ms gain tail when a pooled element is reused.
  Độ tin cậy: trung bình.
- **Q6 (PM)** `filter-option-schema.ts` merge order with P12.
  Khuyến nghị: whichever phase merges second rebases. Each phase edits only its own block.
  Hệ quả nếu chọn sai: a trivial textual conflict. If it is resolved by dropping lines, the export is refused with `filter-not-allowed`, and the phase's own tests catch that.
  Độ tin cậy: cao.

## Owner duyệt (2026-12-06)
- Q1-Q5 duyệt theo khuyến nghị: fixture sóng sin cho AC-025; track mute ⇒ export không có luồng audio; audio tách không liên kết; UI trong inspector, không nút toolbar; giữ 10 ms làm mượt gain.
- Q6 (PM) duyệt: `filter-option-schema.ts` chung P12, phase merge sau thì rebase.
- Việc đầu 11a: đo mức AAC ở mép fade (ước ≈ -65 dBFS, ngưỡng -50) trước khi viết test AC-025.
