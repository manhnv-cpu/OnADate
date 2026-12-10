// What the "Import SRT" / "Export SRT" buttons do (FR-017, FR-018, AC-018, AC-020), with a fake window.api and the real project store.
import { describe, expect, it } from 'vitest';
import type { Result } from '@shared/ipc-contract';
import type { SubtitleCue } from '@shared/project/project-types';
import { targetSubtitleTrack } from '../../../../src/renderer/features/subtitles/subtitle-flow';
import { cuesFor, failure, imported, setup } from './subtitle-flow-harness';
import { makeCue, makeProject, makeTrack } from '../../../support/project-builder';

describe('subtitleFlow import', () => {
  it('test_subtitleFlow_import_puts_the_cues_on_the_first_subtitle_track_selects_it_and_reports_skipped_lines', async () => {
    // Arrange: the AC-018 file: 98 cues, bad blocks at lines 146 and 282
    const t = setup({ reply: imported(98, [{ line: 146, reason: 'bad-timestamp' }, { line: 282, reason: 'bad-timestamp' }]) });
    // Act
    await t.flow.importSrt();
    // Assert: dialog, then import of the granted path; 98 cues on S0 (lowest order); S0 selected; the notice names both lines
    expect(t.calls).toEqual([['dialog:openSubtitle', {}], ['subtitle:importSrt', { path: '/tmp/a.srt' }]]);
    const cues = t.store.getState().project?.subtitleCues ?? [];
    expect(cues).toHaveLength(98);
    expect(cues.every((c) => c.trackId === t.sub0.id)).toBe(true);
    expect(t.store.getState().selection).toEqual({ kind: 'track', id: t.sub0.id });
    const notice = t.notices.at(-1);
    expect([notice?.kind, notice?.key, notice?.lines?.map((l) => l.line)]).toEqual(['warning', 'subtitles.import.doneWithSkipped', [146, 282]]);
    expect(t.store.getState().canUndo).toBe(true);
  });

  it('test_subtitleFlow_import_goes_to_the_selected_subtitle_track_or_the_track_of_the_selected_cue', () => {
    // Arrange
    const sub = makeTrack('subtitle', { order: 5 });
    const other = makeTrack('subtitle', { order: 0 });
    const cue = makeCue({ trackId: sub.id });
    const p = makeProject({ tracks: [other, sub], subtitleCues: [cue] });
    // Act + Assert
    expect(targetSubtitleTrack(p, { kind: 'track', id: sub.id })?.id).toBe(sub.id);
    expect(targetSubtitleTrack(p, { kind: 'subtitleCue', id: cue.id })?.id).toBe(sub.id);
    expect(targetSubtitleTrack(p, null)?.id).toBe(other.id);
    expect(targetSubtitleTrack(p, { kind: 'track', id: 'not-a-subtitle-track' })?.id).toBe(other.id);
    expect(targetSubtitleTrack(makeProject({ tracks: [makeTrack('text', { order: 0 })] }), null)).toBeUndefined();
  });

  it('test_subtitleFlow_import_with_no_subtitle_track_asks_for_one_and_opens_no_dialog', async () => {
    // Arrange
    const t = setup({ project: makeProject({ tracks: [makeTrack('video', { order: 0 })] }) });
    // Act
    await t.flow.importSrt();
    // Assert
    expect(t.toasts).toEqual(['subtitles.notice.noTrack']);
    expect(t.calls).toEqual([]);
  });

  it('test_subtitleFlow_import_cancelled_dialog_changes_nothing', async () => {
    // Arrange
    const t = setup({ reply: { 'dialog:openSubtitle': { ok: true, data: { path: null } } } });
    // Act
    await t.flow.importSrt();
    // Assert
    expect(t.calls).toEqual([['dialog:openSubtitle', {}]]);
    expect(t.notices).toEqual([]);
    expect(t.store.getState().canUndo).toBe(false);
  });

  it('test_subtitleFlow_import_typed_failures_show_their_message_and_leave_the_project_alone', async () => {
    // Arrange + Act + Assert: one run per failure of main (owner addition A)
    const cases: [Result<never>, string][] = [
      [failure('SRT_PARSE_ERROR'), 'subtitles.error.SRT_PARSE_ERROR'],
      [failure('SRT_ENCODING_UNSUPPORTED'), 'subtitles.error.SRT_ENCODING_UNSUPPORTED'],
      [failure('VALIDATION_ERROR', 'srt-too-large'), 'subtitles.error.srt-too-large'],
      [failure('VALIDATION_ERROR', 'srt-too-many-cues'), 'subtitles.error.srt-too-many-cues'],
      [failure('IO_PERMISSION_DENIED', 'not-granted'), 'subtitles.error.IO_PERMISSION_DENIED.import'],
    ];
    for (const [reply, key] of cases) {
      const t = setup({ reply: { 'subtitle:importSrt': reply } });
      await t.flow.importSrt();
      expect({ key, shown: t.notices.at(-1)?.key, cues: t.store.getState().project?.subtitleCues.length, selected: t.store.getState().selection }).toEqual({ key, shown: key, cues: 0, selected: { kind: 'track', id: t.sub0.id } });
    }
  });

  it('test_subtitleFlow_import_refused_by_the_project_constraints_is_all_or_nothing', async () => {
    // Arrange: a cue that ends after 60 minutes
    const late: SubtitleCue = { id: 'late', trackId: '', startUs: 3_660_000_000, endUs: 3_661_000_000, text: 'late' };
    const t = setup({ reply: { 'subtitle:importSrt': { ok: true, data: { cues: [...cuesFor(2), late], warnings: [] } } } });
    // Act
    await t.flow.importSrt();
    // Assert
    expect(t.store.getState().project?.subtitleCues).toEqual([]);
    expect(t.notices.at(-1)).toMatchObject({ kind: 'error', key: 'subtitles.error.rejected.TIMELINE_TOO_LONG' });
  });

  it('test_subtitleFlow_import_a_bridge_failure_shows_the_generic_message', async () => {
    // Arrange: invoke rejects (the bridge, not main)
    const t = setup({ reply: { 'subtitle:importSrt': () => { throw new Error('/Users/someone/private.srt exploded'); } } });
    // Act
    await t.flow.importSrt();
    // Assert: a fixed key only
    expect(t.notices.at(-1)).toEqual({ kind: 'error', key: 'subtitles.error.generic' });
  });
});
