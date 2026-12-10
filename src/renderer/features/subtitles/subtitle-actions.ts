// Wiring of subtitle-flow.ts to the real window.api and stores, and the edit helper the subtitle inspector uses.
import type { Result } from '@shared/ipc-contract';
import { api } from '../../api';
import { playbackStore } from '../../state/playback-store';
import { projectStore } from '../../state/project-store';
import type { EditCommand } from '../../state/project-store';
import { timelineUi } from '../timeline/timeline-ui-store';
import { createSubtitleFlow } from './subtitle-flow';
import { isNoticeStale, noticeAfterEdit } from './subtitle-notice-scope';
import { subtitleUi } from './subtitle-ui-store';

export const subtitleFlow = createSubtitleFlow({
  invoke: (channel, req) => api.invoke(channel, req),
  getState: () => projectStore.getState(),
  apply: (cmd) => projectStore.apply(cmd),
  select: (s) => projectStore.select(s),
  playheadUs: () => playbackStore.getState().playheadUs,
  ui: subtitleUi,
  toast: (key) => timelineUi.set({ notice: { key } }),
});

// UI review H1: a notice belongs to one subtitle track of one project; moving to another track or project clears it.
projectStore.subscribe(() => {
  const { notice } = subtitleUi.get();
  if (notice !== null && isNoticeStale(notice, projectStore.getState())) subtitleUi.set({ notice: null });
});

/**
 * One edit of the subtitle inspector (a cue field, the track style) on track `trackId`. A refused edit leaves the project untouched;
 * `panel` says why at the top of the inspector, `row` leaves the message to the caller (the cue row shows it next to the field, H3).
 * A successful edit clears an earlier refusal message.
 */
export function editSubtitles(cmd: EditCommand, trackId: string, where: 'panel' | 'row' = 'panel'): Result<void> {
  const result = projectStore.apply(cmd);
  const projectId = projectStore.getState().project?.id;
  if (projectId === undefined) return result;
  if (!result.ok && where === 'row') return result;
  const next = noticeAfterEdit(subtitleUi.get().notice, result, { projectId, trackId });
  if (next !== subtitleUi.get().notice) subtitleUi.set({ notice: next });
  return result;
}
