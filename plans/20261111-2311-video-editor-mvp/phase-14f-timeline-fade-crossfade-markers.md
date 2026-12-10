# Phase 14f — Đề xuất ①: fade hình/tiếng và chồng mờ hiện ngay trên clip của dòng thời gian

## Context Links
- [Chỉ mục P14](phase-14-ui-redesign-index.md) (D5; UI-09, UI-11) · `reports/ui-ux-designer-261207-t067-editor-ui-demo.md` §2 M3 · §6 ① · demo `design/editor-ui-demo.html:270-280` (CSS `.fade`, `.xfade`)
- Code: `src/shared/transition-geometry.ts:24` (`activeCrossfadesByTo`), `:36` (`fadeDurationUs`) · `src/renderer/features/timeline/timeline-view-model.ts:12-55` · `TimelineItemView.tsx:47-72` · `src/renderer/features/effects/EffectsInspector.tsx:61` (ô `effects-crossfade`)
- Tiền đề: [14d](phase-14d-workspace-grid-statusbar-clip-states.md) (`timeline.css`, `HEADER_WIDTH_PX = 160`), [14e](phase-14e-inspector-vi-decimals-fade-groups-effects-first.md) (`formatNumber`, Hiệu ứng đứng đầu)

## Overview
- Priority P1 · Status done (đối chiếu 2026-12-09; `reports/fullstack-developer-261209-t083-phase-14f.md`) · Effort M (1–1,5 ngày).
- Chỉ hiển thị (không kéo chỉnh — "làm sau" theo §6 ①): nêm tối + đường chéo ở đầu/cuối clip video có fade từ/về đen; dốc âm lượng trên clip track âm thanh có fade tiếng; dấu X ở vùng chồng mờ đang có hiệu lực; bấm dấu X ⇒ chọn clip trước và focus ô "Chồng mờ với clip sau". Bài dựng chuẩn AC-038 có 1 chồng mờ, nay nhìn thấy được.

## Requirements
- Functional: số đo lấy từ dữ liệu project bằng hàm dùng chung (preview/export cũng dùng): fade hình = `fadeDurationUs`, chồng mờ = `activeCrossfadesByTo` (chỉ bản ghi đang có hiệu lực, D5 P12); fade tiếng = `clip.fadeInUs`/`clip.fadeOutUs` cho clip trên track `audio`. Dấu X đặt ở đầu clip SAU (vùng chồng lên), có `aria-label` kèm số giây (`formatNumber`).
- Non-functional: nêm/dốc `pointer-events: none` (kéo, cắt, chọn clip không đổi); dấu X chặn `pointerdown` lan lên clip (không khởi động kéo); không làm chậm AC-040 (200 clip).

## Interfaces
- Consumes: `activeCrossfadesByTo`, `fadeDurationUs` (`src/shared/transition-geometry.ts`); `formatNumber`, `getLocale` (14e, `src/renderer/i18n`); `HEADER_WIDTH_PX` (14d); `Icon` (14b); token `--select`, `--s1`, `--tx` (14a).
- Produces (trường mới của `ItemView`, chỉ có khi > 0):
```ts
videoFadeInUs?: number; videoFadeOutUs?: number;          // clip trên track video
audioFadeInUs?: number; audioFadeOutUs?: number;          // clip trên track audio
crossfadeIn?: { fromClipId: string; durationUs: number }; // clip SAU của một chồng mờ đang có hiệu lực
export function focusCrossfadeOf(fromClipId: string): void; // timeline/fade-marker-actions.ts
```

## Related Code Files
- Create: `src/renderer/features/timeline/FadeMarkers.tsx`, `src/renderer/features/timeline/fade-marker-actions.ts`, `tests/e2e/timeline/fade-markers.spec.ts`.
- Modify: `src/renderer/features/timeline/timeline-view-model.ts:12-55`, `src/renderer/features/timeline/TimelineItemView.tsx:63-69` (gắn `<FadeMarkers>`), `src/renderer/features/timeline/timeline.css` (khối mới `.timeline-fade*`, `.timeline-xfade` cuối file), `src/renderer/features/timeline/locales/{vi,en}.json` (+ `timeline.crossfade.marker`), `tests/unit/renderer/timeline/timeline-view-model.test.ts` (+4 test).

## Implementation Steps
1. Test `tests/unit/renderer/timeline/timeline-view-model.test.ts` (dựng project bằng `makeProject`, `makeClip`, `makeTrack`, `makeTransition` ở `tests/support/project-builder.ts`):
   - `test_viewModel_video_clip_with_fade_from_black_has_videoFadeInUs`
   - `test_viewModel_crossfade_in_force_sets_crossfadeIn_on_next_clip_only`
   - `test_viewModel_stale_crossfade_sets_no_crossfadeIn` (hai clip không chồng đúng thời lượng)
   - `test_viewModel_audio_track_clip_carries_audio_fades_and_video_clip_does_not`
   Chạy `npm run test:unit -- tests/unit/renderer/timeline/timeline-view-model.test.ts`. Expected: FAIL (chưa có trường).
2. `buildTrackViews`: tính `activeCrossfadesByTo(p)` 1 lần mỗi lần dựng; gán các trường trên cho clip. Chạy lại. Expected: PASS.
3. Test e2e `tests/e2e/timeline/fade-markers.spec.ts` (`makeScene`, `openProject`, `itemLocator`, `PX_PER_SECOND = 50` ở `tests/e2e/timeline/timeline-helpers.ts`):
   - `test_timeline_video_fade_in_wedge_width_matches_duration`: A có `fadeFromBlack` 1 s ⇒ `.timeline-fade.in` trong A rộng 50 ± 1 px.
   - `test_timeline_audio_clip_fade_ramp_width_matches_duration`: clip track A1 có `fadeInUs` 2 s ⇒ `.timeline-fade.audio.in` rộng 100 ± 1 px.
   - `test_timeline_crossfade_marker_click_selects_previous_clip_and_focuses_crossfade_field`: A 0-4 s, B 3-7 s, chồng mờ 1 s ⇒ `crossfade-marker` trong B; bấm ⇒ A có `aria-pressed="true"`, `effects-crossfade` `toBeFocused()`, vị trí B không đổi.
   - `test_timeline_stale_crossfade_shows_no_marker`: B 4-8 s với bản ghi chồng mờ cũ ⇒ 0 `crossfade-marker`.
   Chạy `npm run e2e:locked -- tests/e2e/timeline/fade-markers.spec.ts`. Expected: FAIL (chưa vẽ).
4. `FadeMarkers.tsx` (`memo`, props `item`, `trackKind`, `pxPerUs`): nêm `<span className="timeline-fade in|out">` rộng `usToPx(...)` có `<svg>` đường chéo; track audio thêm class `audio`; `crossfadeIn` ⇒ `<button type="button" className="timeline-xfade" data-testid="crossfade-marker" aria-label={t('timeline.crossfade.marker', { seconds })}>` với `<Icon name="x" />`, `onPointerDown` `stopPropagation`, `onClick` gọi `focusCrossfadeOf(fromClipId)`.
5. `fade-marker-actions.ts` `focusCrossfadeOf`: `projectStore.select({ kind: 'clip', id })`, rồi trong `requestAnimationFrame` focus `[data-testid="effects-crossfade"]` (ô do `EffectsInspector.tsx:61` vẽ). CSS theo demo dòng 270-280, màu đổi sang token. Thêm key locale vi "Chồng mờ {seconds} giây với clip trước, bấm để chỉnh" / en "Crossfade {seconds} s with the previous clip, click to edit". Chạy lại bước 3. Expected: PASS.
6. Hồi quy kéo/cắt/chọn: `npm run e2e:locked -- tests/e2e/timeline tests/e2e/effects tests/e2e/audio`. Expected: PASS.
7. Hiệu năng (máy chuẩn M2 16 GB): `npm run perf:locked -- tests/perf/project-scale.spec.ts` (AC-040). Expected: PASS theo ngưỡng đã chốt.
8. `npm run lint && npm run typecheck && npm run test:unit`. Expected: exit 0. Không đổi preview/export: `node scripts/build-tools/with-out-lock.mjs -- npm run test:golden -- tests/golden/effects-transitions.spec.ts` Expected: PASS, SSIM ≥ 0,95 (ngưỡng không sửa).

## Todo List
- [x] trường `ItemView` + 4 unit · [x] `FadeMarkers` nêm/dốc · [x] dấu X + focus ô chồng mờ · [x] locale · [x] e2e 4 ca · [x] hồi quy timeline/effects/audio · [x] perf AC-040 · [x] golden chuyển cảnh

## Success Criteria
- UI-09 PASS; AC-040 PASS; golden `effects-transitions` PASS với ngưỡng 0,95.

## Risk Assessment
- Focus bằng `data-testid` giòn khi đổi tên ô: khoá bằng test e2e bước 3; tên `effects-crossfade` đã dùng ở `tests/e2e/effects/effects-inspector.spec.ts:64`.
- Chồng mờ rất ngắn (vài px ở mức thu phóng nhỏ): dấu X tối thiểu 12 px, đặt giữa vùng chồng; nếu chồng mờ < 12 px vẫn bấm được nhưng che một phần clip.
- Clip video có fade tiếng không được vẽ (chỉ track audio có dạng sóng): chấp nhận ở MVP, ghi trong báo cáo usability nếu người test vướng.

## Rollback
- Revert MR 14f. Chỉ thêm trường hiển thị dẫn xuất; project không đổi, không dữ liệu ghi mới.
