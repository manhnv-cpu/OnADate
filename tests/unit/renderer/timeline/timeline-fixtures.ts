// Shared builders for the timeline unit tests: a 30 fps project with V1, V2, A1, T1, S1 and one 10 s video asset.
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import type { ProjectV1 } from '../../../../src/shared/project/project-types';
import { makeAsset, makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';
import { makeClip } from '../../../support/project-builder';

export function makeFixture() {
  const asset = makeAsset({ id: '00000000-0000-4000-8000-00000000a001' }); // 10 s video
  const audioAsset = makeAsset({ id: '00000000-0000-4000-8000-00000000a002', kind: 'audio' });
  const v1 = makeTrack('video', { order: 0, name: 'V1' });
  const v2 = makeTrack('video', { order: 1, name: 'V2' });
  const a1 = makeTrack('audio', { order: 2, name: 'A1' });
  const t1 = makeTrack('text', { order: 3, name: 'T1' });
  const s1 = makeTrack('subtitle', { order: 4, name: 'S1' });
  const clipA = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const clipB = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 4_000_000, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const clipC = makeClip({ trackId: v1.id, assetId: asset.id, timelineStartUs: 8_000_000, sourceInUs: 0, sourceOutUs: 4_000_000 });
  const overlay = makeTextOverlay({ trackId: t1.id, timelineStartUs: 1_000_000, durationUs: 2_000_000 });
  const cue = makeCue({ trackId: s1.id, startUs: 1_000_000, endUs: 3_000_000 });
  const project: ProjectV1 = makeProject({
    assets: [asset, audioAsset],
    tracks: [v1, v2, a1, t1, s1],
    clips: [clipA, clipB, clipC],
    textOverlays: [overlay],
    subtitleCues: [cue],
  });
  return { asset, audioAsset, v1, v2, a1, t1, s1, clipA, clipB, clipC, overlay, cue, project };
}

export function loadedStore(project?: ProjectV1) {
  const fixture = makeFixture();
  const store = createProjectStore();
  store.load(project ?? fixture.project, null);
  return { store, ...fixture };
}

export const clipsOf = (store: ReturnType<typeof createProjectStore>, trackId: string) =>
  (store.getState().project?.clips ?? []).filter((c) => c.trackId === trackId).sort((a, b) => a.timelineStartUs - b.timelineStartUs);
