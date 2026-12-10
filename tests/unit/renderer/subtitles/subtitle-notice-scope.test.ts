// Where a subtitle notice belongs (UI review H1): it is shown for one subtitle track of one project, cleared when the user moves to
// another subtitle track or another project, and a refused edit's message goes away after the next successful edit.
import { describe, expect, it } from 'vitest';
import type { Result } from '@shared/ipc-contract';
import type { SubtitleNotice } from '../../../../src/renderer/features/subtitles/subtitle-messages';
import { inspectedSubtitleTrackId, isNoticeStale, noticeAfterEdit } from '../../../../src/renderer/features/subtitles/subtitle-notice-scope';
import { makeCue, makeProject, makeTrack } from '../../../support/project-builder';

const a = makeTrack('subtitle', { order: 0 });
const b = makeTrack('subtitle', { order: 1 });
const cueA = makeCue({ trackId: a.id });
const project = makeProject({ tracks: [a, b], subtitleCues: [cueA] });
const notice = (source: 'io' | 'edit' = 'io'): SubtitleNotice => ({ kind: 'info', key: 'k', scope: { projectId: project.id, trackId: a.id }, source });

describe('subtitleNoticeScope', () => {
  it('test_subtitleNotice_inspected_track_is_the_selected_track_or_the_track_of_the_selected_cue', () => {
    expect(inspectedSubtitleTrackId(project, { kind: 'track', id: b.id })).toBe(b.id);
    expect(inspectedSubtitleTrackId(project, { kind: 'subtitleCue', id: cueA.id })).toBe(a.id);
    expect(inspectedSubtitleTrackId(project, null)).toBeNull();
  });

  it('test_subtitleNotice_another_subtitle_track_or_project_makes_it_stale_and_the_same_track_does_not', () => {
    // Arrange + Act + Assert
    expect(isNoticeStale(notice(), { project, selection: { kind: 'track', id: b.id } })).toBe(true);
    expect(isNoticeStale(notice(), { project: { ...project, id: 'another-project' }, selection: { kind: 'track', id: a.id } })).toBe(true);
    expect(isNoticeStale(notice(), { project: null, selection: null })).toBe(true);
    expect(isNoticeStale(notice(), { project, selection: { kind: 'subtitleCue', id: cueA.id } })).toBe(false);
    expect(isNoticeStale(notice(), { project, selection: null })).toBe(false); // nothing inspected: kept for when the track comes back
    expect(isNoticeStale({ kind: 'info', key: 'k' }, { project, selection: null })).toBe(true); // unscoped: belongs nowhere
  });

  it('test_subtitleNotice_successful_edit_clears_a_refused_edit_message_but_keeps_an_import_result', () => {
    // Arrange
    const ok: Result<void> = { ok: true, data: undefined };
    const refused: Result<void> = { ok: false, error: { code: 'VALIDATION_ERROR', message: 'x', retryable: false, details: { violations: [{ code: 'ZERO_LENGTH' }] } } };
    const scope = { projectId: project.id, trackId: a.id };
    // Act + Assert
    expect(noticeAfterEdit(notice('edit'), ok, scope)).toBeNull();
    expect(noticeAfterEdit(notice('io'), ok, scope)).toEqual(notice('io'));
    expect(noticeAfterEdit(null, refused, scope)).toEqual({ kind: 'error', key: 'subtitles.error.rejected.ZERO_LENGTH', scope, source: 'edit' });
  });
});
