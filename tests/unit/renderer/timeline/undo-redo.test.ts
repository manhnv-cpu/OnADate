import { describe, expect, it } from 'vitest';
import {
  addTrackCommand,
  deleteItemsCommand,
  moveItemCommand,
  placeClipCommand,
  setTrackFlagsCommand,
  splitClipCommand,
  trimItemCommand,
} from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import type { EditCommand } from '../../../../src/renderer/state/project-store';
import { frameToUs } from '../../../../src/shared/time';
import { loadedStore } from './timeline-fixtures';

describe('timeline undo/redo', () => {
  it('test_timeline_50_edits_undo50_equals_initial_redo50_equals_final', () => {
    // Arrange: an empty-V2 project; 50 edits of seven kinds, each chosen from the CURRENT state so every one is valid
    const { store, asset, v1, v2, a1, overlay, cue, clipB } = loadedStore();
    const initial = structuredClone(store.getState().project);
    const state = () => store.getState().project!;
    const lastOn = (trackId: string) => state().clips.filter((c) => c.trackId === trackId).sort((a, b) => a.timelineStartUs - b.timelineStartUs).at(-1)!;
    const endOf = (c: { timelineStartUs: number; sourceInUs: number; sourceOutUs: number }) => c.timelineStartUs + (c.sourceOutUs - c.sourceInUs);
    const place = (): EditCommand => placeClipCommand({ assetId: asset.id, trackId: v2.id, startUs: state().clips.filter((c) => c.trackId === v2.id).reduce((m, c) => Math.max(m, endOf(c)), 0), asset });
    const ops: (() => EditCommand)[] = [
      place,
      () => (state().clips.filter((c) => c.trackId === v2.id).length === 0 ? place() : trimItemCommand({ kind: 'clip', id: lastOn(v2.id).id }, 'end', endOf(lastOn(v2.id)) - frameToUs(1, 30))),
      () => {
        const c = lastOn(v2.id);
        const mid = c.timelineStartUs + frameToUs(Math.floor((c.sourceOutUs - c.sourceInUs) / 2 / 33_334), 30);
        return c.sourceOutUs - c.sourceInUs > frameToUs(4, 30) ? splitClipCommand(c.id, mid) : place();
      },
      () => moveItemCommand({ kind: 'textOverlay', id: overlay.id }, { startUs: state().textOverlays[0]!.timelineStartUs + frameToUs(3, 30) }),
      () => setTrackFlagsCommand(a1.id, { muted: !state().tracks.find((t) => t.id === a1.id)!.muted }),
      () => addTrackCommand('audio'),
      () => (state().clips.filter((c) => c.trackId === v1.id).length > 1 ? deleteItemsCommand([{ kind: 'clip', id: state().clips.find((c) => c.trackId === v1.id)!.id }], true) : moveItemCommand({ kind: 'subtitleCue', id: cue.id }, { startUs: state().subtitleCues[0]!.startUs + frameToUs(2, 30) })),
    ];
    let applied = 0;
    for (let i = 0; i < 50; i++) {
      const result = store.apply(ops[i % ops.length]!());
      expect(result.ok, `edit ${i} rejected`).toBe(true);
      applied += result.ok ? 1 : 0;
    }
    const final = structuredClone(store.getState().project);
    expect(applied).toBe(50);
    expect(state().clips.length).not.toBe(initial!.clips.length);
    expect(clipB).toBeDefined();

    // Act + Assert: AC-007
    let undone = 0;
    while (store.getState().canUndo) {
      store.undo();
      undone += 1;
    }
    expect(undone).toBe(50);
    expect(store.getState().project).toEqual(initial);
    expect(store.getState().dirty).toBe(false);
    let redone = 0;
    while (store.getState().canRedo) {
      store.redo();
      redone += 1;
    }
    expect(redone).toBe(50);
    expect(store.getState().project).toEqual(final);
  });

  it('test_timeline_split_undo_removes_second_clip_and_restores_source_out', () => {
    const { store, clipB } = loadedStore();
    const before = structuredClone(store.getState().project);
    store.apply(splitClipCommand(clipB.id, 6_000_000));
    expect(store.getState().project?.clips).toHaveLength(4);
    store.undo();
    expect(store.getState().project).toEqual(before);
  });

  it('test_timeline_ripple_delete_undo_restores_positions', () => {
    const { store, clipB } = loadedStore();
    const before = structuredClone(store.getState().project);
    store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], true));
    store.undo();
    expect(store.getState().project).toEqual(before);
  });
});
