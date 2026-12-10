// P12b: deleting a clip also deletes the transitions that name it. Without that the store refuses the delete (REF_MISSING, a transition
// pointing at a clip that is gone), so a clip with a fade or crossfade could not be removed at all.
import { describe, expect, it } from 'vitest';
import { deleteItemsCommand } from '../../../../src/renderer/features/timeline/commands/timeline-commands';
import { makeTransition } from '../../../support/project-builder';
import { loadedStore } from './timeline-fixtures';

describe('deleteItemsCommand transitions', () => {
  it('test_deleteItems_clip_with_fade_and_crossfade_removes_both_transitions_accepted', () => {
    // Arrange: B has a fade to black and a crossfade A -> B (B starts 1 s early, so the overlap is exactly 1 s); C has a fade of its own
    const f = loadedStore();
    const { clipA, clipB, clipC, v1 } = f;
    const project = structuredClone(f.project);
    project.clips = project.clips.map((c) => (c.id === clipB.id ? { ...c, timelineStartUs: 3_000_000 } : c));
    project.transitions = [
      makeTransition({ trackId: v1.id, kind: 'crossfade', fromClipId: clipA.id, toClipId: clipB.id, durationUs: 1_000_000 }),
      makeTransition({ trackId: v1.id, kind: 'fadeToBlack', fromClipId: clipB.id, toClipId: null, durationUs: 1_000_000 }),
      makeTransition({ trackId: v1.id, kind: 'fadeToBlack', fromClipId: clipC.id, toClipId: null, durationUs: 1_000_000 }),
    ];
    const { store } = loadedStore(project);
    // Act
    const r = store.apply(deleteItemsCommand([{ kind: 'clip', id: clipB.id }], false));
    // Assert: accepted; only the transition of C is left
    expect(r.ok).toBe(true);
    expect(store.getState().project?.transitions.map((t) => t.fromClipId)).toEqual([clipC.id]);
    expect(store.getState().project?.clips.map((c) => c.id)).toEqual([clipA.id, clipC.id]);
  });

  it('test_deleteItems_clip_that_is_the_from_side_of_a_crossfade_removes_it_too', () => {
    // Arrange
    const f = loadedStore();
    const project = structuredClone(f.project);
    project.clips = project.clips.map((c) => (c.id === f.clipB.id ? { ...c, timelineStartUs: 3_000_000 } : c));
    project.transitions = [makeTransition({ trackId: f.v1.id, kind: 'crossfade', fromClipId: f.clipA.id, toClipId: f.clipB.id, durationUs: 1_000_000 })];
    const { store } = loadedStore(project);
    // Act
    const r = store.apply(deleteItemsCommand([{ kind: 'clip', id: f.clipA.id }], false));
    // Assert
    expect(r.ok).toBe(true);
    expect(store.getState().project?.transitions).toEqual([]);
  });
});
