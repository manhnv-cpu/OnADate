// Export SRT and "add cue" of the subtitle flow (FR-017, FR-018, AC-020), with a fake window.api and the real project store.
import { describe, expect, it } from 'vitest';
import type { SubtitleCue } from '@shared/project/project-types';
import { failure, setup } from './subtitle-flow-harness';
import { makeCue, makeProject, makeTrack } from '../../../support/project-builder';

describe('subtitleFlow export', () => {
  const withCues = () => {
    const sub = makeTrack('subtitle', { order: 0 });
    const cues = [makeCue({ trackId: sub.id, text: 'b', startUs: 2_000_000, endUs: 3_000_000 }), makeCue({ trackId: sub.id, text: 'a', startUs: 0, endUs: 1_000_000 })];
    return { project: makeProject({ name: 'My: video', tracks: [sub], subtitleCues: cues }), cues };
  };

  it('test_subtitleFlow_export_sends_the_track_cues_sorted_by_start_to_the_granted_path', async () => {
    // Arrange
    const { project, cues } = withCues();
    const t = setup({ project });
    // Act
    await t.flow.exportSrt();
    // Assert: a clean name for the dialog, the cues in time order, one done notice
    expect(t.calls[0]).toEqual(['dialog:saveExport', { suggestedName: 'My  video', ext: 'srt' }]);
    expect(t.calls[1]?.[0]).toBe('subtitle:exportSrt');
    const sent = t.calls[1]?.[1] as { path: string; cues: SubtitleCue[] };
    expect(sent.path).toBe('/tmp/out.srt');
    expect(sent.cues.map((c) => c.text)).toEqual(['a', 'b']);
    expect(sent.cues.map((c) => c.id).sort()).toEqual(cues.map((c) => c.id).sort());
    expect(t.notices.at(-1)).toEqual({ kind: 'info', key: 'subtitles.export.done', params: { count: 2 } });
    expect(t.store.getState().canUndo).toBe(false); // exporting a file is not an edit
  });

  it('test_subtitleFlow_export_with_no_cue_says_so_and_opens_no_dialog', async () => {
    // Arrange
    const t = setup();
    // Act
    await t.flow.exportSrt();
    // Assert
    expect(t.calls).toEqual([]);
    expect(t.notices.at(-1)).toEqual({ kind: 'error', key: 'subtitles.export.empty' });
  });

  it('test_subtitleFlow_export_with_more_cues_than_a_file_can_hold_says_so', async () => {
    // Arrange: 20001 cues on the track (the channel takes at most 20000)
    const sub = makeTrack('subtitle', { order: 0 });
    const many = Array.from({ length: 20001 }, (_, k) => makeCue({ trackId: sub.id, startUs: k * 1000, endUs: k * 1000 + 500 }));
    const t = setup({ project: makeProject({ tracks: [sub], subtitleCues: many }) });
    // Act
    await t.flow.exportSrt();
    // Assert
    expect(t.calls).toEqual([]);
    expect(t.notices.at(-1)).toEqual({ kind: 'error', key: 'subtitles.export.tooMany', params: { max: 20000, count: 20001 } });
  });

  it('test_subtitleFlow_export_cancelled_save_dialog_writes_nothing', async () => {
    // Arrange
    const t = setup({ project: withCues().project, reply: { 'dialog:saveExport': { ok: true, data: { path: null } } } });
    // Act
    await t.flow.exportSrt();
    // Assert
    expect(t.calls.map((c) => c[0])).toEqual(['dialog:saveExport']);
    expect(t.notices).toEqual([]);
  });

  it('test_subtitleFlow_export_a_failure_of_main_shows_its_typed_message', async () => {
    // Arrange
    const t = setup({ project: withCues().project, reply: { 'subtitle:exportSrt': failure('DISK_FULL') } });
    // Act
    await t.flow.exportSrt();
    // Assert
    expect(t.notices.at(-1)).toEqual({ kind: 'error', key: 'subtitles.error.DISK_FULL' });
  });
});

describe('subtitleFlow addCue', () => {
  it('test_subtitleFlow_addCue_adds_one_cue_at_the_playhead_and_selects_it', () => {
    // Arrange
    const t = setup();
    // Act
    t.flow.addCue('Phụ đề mới');
    // Assert: 5 s (the fake playhead) on the first subtitle track, selected
    const cue = t.store.getState().project?.subtitleCues[0];
    expect(cue).toMatchObject({ trackId: t.sub0.id, startUs: 5_000_000, endUs: 7_000_000, text: 'Phụ đề mới' });
    expect(t.store.getState().selection).toEqual({ kind: 'subtitleCue', id: cue?.id });
  });

  it('test_subtitleFlow_addCue_with_no_subtitle_track_asks_for_one', () => {
    // Arrange
    const t = setup({ project: makeProject({ tracks: [] }) });
    // Act
    t.flow.addCue('x');
    // Assert
    expect(t.toasts).toEqual(['subtitles.notice.noTrack']);
  });
});
