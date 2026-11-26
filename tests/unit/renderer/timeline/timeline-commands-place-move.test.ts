import { describe, expect, it } from 'vitest';
import {
  moveItemCommand,
  placeClipCommand,
} from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { clipsOf, loadedStore } from './timeline-fixtures';

const code = (r: { ok: boolean } & Record<string, unknown>): string | undefined => (r.ok ? undefined : (r.error as { code: string }).code);

describe('place', () => {
  it('test_placeClip_sets_source_range_full_asset_and_snapped_start', () => {
    // Arrange: V2 is empty; a start that is not on the 30 fps grid
    const { store, asset, v2 } = loadedStore();
    // Act
    const result = store.apply(placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: 1_000_010, asset }));
    // Assert: AC-011, start = round(n * 1e6 / 30); source = the whole 10 s asset
    expect(result.ok).toBe(true);
    const [clip] = clipsOf(store, v2.id);
    expect(clip?.timelineStartUs).toBe(1_000_000);
    expect([clip?.sourceInUs, clip?.sourceOutUs]).toEqual([0, 10_000_000]);
    expect(clip?.assetId).toBe(asset.id);
    expect(store.getState().canUndo).toBe(true);
  });

  it('test_placeClip_asset_not_whole_frames_drops_tail_partial_frame_so_end_stays_on_grid', () => {
    // Arrange: 10.01 s = 300.3 frames
    const { store, asset, v2 } = loadedStore();
    const odd = { ...asset, probe: { ...asset.probe, durationUs: 10_010_000 } };
    store.load({ ...store.getState().project!, assets: [odd] }, null);
    // Act
    store.apply(placeClipCommand({ assetId: odd.id, trackId: v2.id, startUs: 0, asset: odd }));
    // Assert
    expect(clipsOf(store, v2.id)[0]?.sourceOutUs).toBe(10_000_000);
  });

  it('test_placeClip_onto_occupied_range_rejected_VALIDATION_ERROR', () => {
    const { store, asset, v1 } = loadedStore();
    const result = store.apply(placeClipCommand({ assetId: asset.id, trackId: v1.id, startUs: 1_000_000, asset }));
    expect(code(result)).toBe('VALIDATION_ERROR');
    expect(clipsOf(store, v1.id)).toHaveLength(3);
  });

  it('test_placeClip_negative_start_clamped_to_zero', () => {
    const { store, asset, v2 } = loadedStore();
    store.apply(placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: -5_000_000, asset }));
    expect(clipsOf(store, v2.id)[0]?.timelineStartUs).toBe(0);
  });
});

describe('move', () => {
  it('test_moveItem_onto_occupied_range_rejected_VALIDATION_ERROR', () => {
    // Arrange: B (4..8 s) dragged 1 s left over A (0..4 s)
    const { store, clipB, v1 } = loadedStore();
    const before = store.getState();
    // Act
    const result = store.apply(moveItemCommand({ kind: 'clip', id: clipB.id }, { startUs: 3_000_000 }));
    // Assert
    expect(code(result)).toBe('VALIDATION_ERROR');
    expect(store.getState()).toBe(before);
    expect(clipsOf(store, v1.id)[1]?.timelineStartUs).toBe(4_000_000);
  });

  it('test_moveItem_to_free_space_snaps_start_and_keeps_duration', () => {
    const { store, clipC, v1 } = loadedStore();
    store.apply(moveItemCommand({ kind: 'clip', id: clipC.id }, { startUs: 20_000_010 }));
    const moved = clipsOf(store, v1.id)[2];
    expect(moved?.timelineStartUs).toBe(20_000_000);
    expect((moved?.sourceOutUs ?? 0) - (moved?.sourceInUs ?? 0)).toBe(4_000_000);
  });

  it('test_moveItem_start_equal_to_neighbour_edge_kept_exact_not_regridded', () => {
    // Arrange: C ends at 12 000 001 us (off the 30 fps grid); a V2 clip is dragged to start exactly there
    const { store, asset, clipC, v2 } = loadedStore();
    store.apply({ label: 'odd end', run: (d) => void (d.clips.find((c) => c.id === clipC.id)!.sourceOutUs += 1) });
    store.apply(placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: 0, asset }));
    const placed = clipsOf(store, v2.id)[0]!;
    // Act
    store.apply(moveItemCommand({ kind: 'clip', id: placed.id }, { startUs: 12_000_001 }));
    // Assert: abutting the edge beats the grid (12 000 000), else the pair would overlap by 1 us
    expect(clipsOf(store, v2.id)[0]?.timelineStartUs).toBe(12_000_001);
  });

  it('test_moveItem_negative_start_clamped_to_zero', () => {
    const { store, asset, v2 } = loadedStore();
    store.apply(placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: 5_000_000, asset }));
    store.apply(moveItemCommand({ kind: 'clip', id: clipsOf(store, v2.id)[0]!.id }, { startUs: -1_000_000 }));
    expect(clipsOf(store, v2.id)[0]?.timelineStartUs).toBe(0);
  });

  it('test_moveItem_to_other_video_track_changes_track', () => {
    const { store, clipB, v2 } = loadedStore();
    const result = store.apply(moveItemCommand({ kind: 'clip', id: clipB.id }, { trackId: v2.id, startUs: 4_000_000 }));
    expect(result.ok).toBe(true);
    expect(clipsOf(store, v2.id).map((c) => c.id)).toEqual([clipB.id]);
  });

  it('test_moveItem_audio_asset_clip_to_video_track_rejected_VALIDATION_ERROR', () => {
    const { store, audioAsset, a1, v2 } = loadedStore();
    store.apply(placeClipCommand({ assetId: audioAsset.id, trackId: a1.id, startUs: 0, asset: audioAsset }));
    const clip = store.getState().project!.clips.find((c) => c.trackId === a1.id)!;
    const result = store.apply(moveItemCommand({ kind: 'clip', id: clip.id }, { trackId: v2.id, startUs: 0 }));
    expect(code(result)).toBe('VALIDATION_ERROR');
  });

  it('test_moveItem_textOverlay_and_cue_supported', () => {
    // Arrange
    const { store, overlay, cue } = loadedStore();
    // Act
    const a = store.apply(moveItemCommand({ kind: 'textOverlay', id: overlay.id }, { startUs: 5_000_010 }));
    const b = store.apply(moveItemCommand({ kind: 'subtitleCue', id: cue.id }, { startUs: 6_000_000 }));
    // Assert: overlay keeps its duration, cue keeps its length (end moves with start)
    expect([a.ok, b.ok]).toEqual([true, true]);
    const p = store.getState().project!;
    expect(p.textOverlays[0]).toMatchObject({ timelineStartUs: 5_000_000, durationUs: 2_000_000 });
    expect(p.subtitleCues[0]).toMatchObject({ startUs: 6_000_000, endUs: 8_000_000 });
  });

  it('test_moveItem_unknown_id_returns_INTERNAL_state_unchanged', () => {
    const { store } = loadedStore();
    const before = store.getState();
    const result = store.apply(moveItemCommand({ kind: 'clip', id: 'nope' }, { startUs: 0 }));
    expect(code(result)).toBe('INTERNAL');
    expect(store.getState()).toBe(before);
  });
});
