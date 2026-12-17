// The FR-001 golden recipe as a project builder (test support). Phase 01 validates it, phase 02 renders it and compares with the app's export.
// Layout (30 fps, 9:16): clip 1 0-3 s, clip 2 2.5-5.5 s (0.5 s crossfade with clip 1, colour adjusted), clip 3 5.5-8.5 s; one text overlay, three SRT cues.
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { parseSrt } from '@shared/srt/srt';
import { makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition, nextId } from '../../../support/project-builder';

const SRT = `1
00:00:00,500 --> 00:00:02,000
Xin chào BETO

2
00:00:03,000 --> 00:00:04,500
Dòng thứ hai

3
00:00:06,000 --> 00:00:08,000
Dòng thứ ba
`;

const CLIP_US = 3_000_000;
const CROSSFADE_US = 500_000;

/** `assets.clip` is a video asset of at least 10 s (the 10 s coded fixture); all three clips cut different 3 s windows of it. */
export function buildCliGoldenRecipe(assets: { clip: MediaAsset }): ProjectV1 {
  const video = makeTrack('video', { order: 0, name: 'V1' });
  const text = makeTrack('text', { order: 1, name: 'T1' });
  const subtitle = makeTrack('subtitle', { order: 2, name: 'S1' });
  const place = (timelineStartUs: number, sourceInUs: number) =>
    makeClip({ trackId: video.id, assetId: assets.clip.id, timelineStartUs, sourceInUs, sourceOutUs: sourceInUs + CLIP_US });
  const first = place(0, 0);
  const second = { ...place(CLIP_US - CROSSFADE_US, 3_000_000), effects: [{ id: nextId(), kind: 'colorAdjust' as const, brightness: 0.1, contrast: 1.15, saturation: 1.3 }] };
  const third = place(second.timelineStartUs + CLIP_US, 6_000_000);
  return makeProject({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    name: 'CLI golden recipe',
    settings: { aspect: '9:16', ...PROJECT_ASPECTS['9:16'], fps: 30, sampleRate: 48000 },
    assets: [assets.clip],
    tracks: [video, text, subtitle],
    clips: [first, second, third],
    transitions: [makeTransition({ trackId: video.id, kind: 'crossfade', fromClipId: first.id, toClipId: second.id, durationUs: CROSSFADE_US })],
    textOverlays: [makeTextOverlay({ trackId: text.id, timelineStartUs: 1_000_000, durationUs: 3_000_000, text: 'BETO CLI' })],
    subtitleCues: parseSrt(SRT).cues.map((c) => makeCue({ trackId: subtitle.id, ...c })),
  });
}
