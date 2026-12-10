// "Thêm phụ đề" refused by the store (tester gap H1p): the refusal notice belongs to the track it was meant for, in the open project,
// so the inspector of that track shows it and moving to another subtitle track clears it (UI review H1).
import { describe, expect, it } from 'vitest';
import { isNoticeStale } from '../../../../src/renderer/features/subtitles/subtitle-notice-scope';
import { makeCue, makeProject, makeTrack } from '../../../support/project-builder';
import { setup } from './subtitle-flow-harness';

describe('subtitleFlow addCue refused', () => {
  // A project already past the 60-minute limit: the store refuses every edit (VALIDATION_ERROR), so the new cue is refused.
  const overLimit = () => {
    const sub0 = makeTrack('subtitle', { order: 0, name: 'S0' });
    const sub1 = makeTrack('subtitle', { order: 1, name: 'S1' });
    const late = makeCue({ trackId: sub0.id, startUs: 3_600_000_000, endUs: 3_601_000_000 });
    return { project: makeProject({ tracks: [sub0, sub1], subtitleCues: [late] }), sub0, sub1 };
  };

  it('test_subtitleFlow_addCue_refusal_notice_is_scoped_to_its_track_and_project', () => {
    // Arrange
    const { project, sub0 } = overLimit();
    const t = setup({ project });
    // Act
    const id = t.flow.addCue('Phụ đề mới');
    // Assert: nothing added, one refusal notice carrying where it belongs
    expect(id).toBeNull();
    expect(t.store.getState().project?.subtitleCues).toHaveLength(1);
    expect(t.scoped.at(-1)).toMatchObject({ kind: 'error', scope: { projectId: project.id, trackId: sub0.id }, source: 'edit' });
  });

  it('test_subtitleFlow_addCue_refusal_notice_stays_on_its_track_and_clears_on_another', () => {
    // Arrange
    const { project, sub0, sub1 } = overLimit();
    const t = setup({ project });
    t.flow.addCue('Phụ đề mới');
    const notice = t.scoped.at(-1);
    if (!notice) throw new Error('no notice');
    // Act
    t.store.select({ kind: 'track', id: sub0.id });
    const onItsTrack = isNoticeStale(notice, t.store.getState());
    t.store.select({ kind: 'track', id: sub1.id });
    const onAnother = isNoticeStale(notice, t.store.getState());
    // Assert
    expect([onItsTrack, onAnother]).toEqual([false, true]);
  });
});
