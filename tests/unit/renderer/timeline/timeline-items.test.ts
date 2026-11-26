import { describe, expect, it } from 'vitest';
import { alignUs, collectEdgesUs, findItem, itemsByTrack, listItems } from '../../../../src/renderer/features/timeline/commands/timeline-items';
import { makeFixture } from './timeline-fixtures';

describe('timeline items', () => {
  it('test_items_list_covers_clips_overlays_and_cues_with_end_times', () => {
    const { project, clipA, overlay, cue } = makeFixture();
    const items = listItems(project);
    expect(items).toHaveLength(5);
    expect(findItem(project, { kind: 'clip', id: clipA.id })).toMatchObject({ startUs: 0, endUs: 4_000_000 });
    expect(findItem(project, { kind: 'textOverlay', id: overlay.id })).toMatchObject({ startUs: 1_000_000, endUs: 3_000_000 });
    expect(findItem(project, { kind: 'subtitleCue', id: cue.id })).toMatchObject({ startUs: 1_000_000, endUs: 3_000_000 });
    expect(findItem(project, { kind: 'clip', id: 'missing' })).toBeUndefined();
  });

  it('test_items_by_track_sorted_by_start', () => {
    const { project, v1, clipA, clipB, clipC } = makeFixture();
    const shuffled = { ...project, clips: [clipC, clipA, clipB] };
    expect(itemsByTrack(shuffled).get(v1.id)?.map((i) => i.ref.id)).toEqual([clipA.id, clipB.id, clipC.id]);
  });

  it('test_items_collect_edges_excludes_dragged_item_and_includes_zero', () => {
    const { project, clipB, clipC } = makeFixture();
    const edges = collectEdgesUs(project, [{ kind: 'clip', id: clipC.id }]);
    expect(edges).toContain(0);
    expect(edges).toContain(8_000_000); // B's end, kept
    expect(edges).not.toContain(12_000_000); // C's end: C is the dragged item
    expect(collectEdgesUs(project, [{ kind: 'clip', id: clipB.id }])).toContain(4_000_000); // A's end still there
    expect(collectEdgesUs(project).length).toBe(1 + 2 * 5);
  });

  it('test_items_align_grid_unless_exact_edge_of_another_item', () => {
    const { project, clipB } = makeFixture();
    expect(alignUs(project, 1_234_567)).toBe(1_233_333); // frame 37 at 30 fps
    const odd = { ...project, clips: project.clips.map((c) => (c.id === clipB.id ? { ...c, sourceOutUs: c.sourceOutUs + 1 } : c)) };
    expect(alignUs(odd, 8_000_001)).toBe(8_000_001);
    expect(alignUs(odd, 8_000_001, [{ kind: 'clip', id: clipB.id }])).toBe(8_000_000); // its own edge no longer counts
  });
});
