// Where a subtitle notice belongs (UI review H1). A notice is shown for ONE subtitle track of ONE project; it goes away when the user
// moves to another subtitle track or another project, and a refused edit's message goes away after the next successful edit. Pure.
import type { Result } from '@shared/ipc-contract';
import type { ProjectV1 } from '@shared/project/project-types';
import type { ProjectState, Selection } from '../../state/project-store';
import { rejectedNotice } from './subtitle-messages';
import type { SubtitleNotice } from './subtitle-messages';

export type NoticeScope = NonNullable<SubtitleNotice['scope']>;

/** The subtitle track the inspector shows for `selection` (the track itself, or the track of a selected cue), or null. */
export function inspectedSubtitleTrackId(p: ProjectV1, selection: Selection | null): string | null {
  if (selection?.kind === 'subtitleCue') return p.subtitleCues.find((c) => c.id === selection.id)?.trackId ?? null;
  if (selection?.kind === 'track') return p.tracks.some((t) => t.id === selection.id && t.kind === 'subtitle') ? selection.id : null;
  return null;
}

/** True when `n` no longer belongs to what is open: another project (or none), or another subtitle track inspected. Nothing inspected keeps it. */
export function isNoticeStale(n: SubtitleNotice, s: Pick<ProjectState, 'project' | 'selection'>): boolean {
  if (!n.scope || s.project === null || s.project.id !== n.scope.projectId) return true;
  const inspected = inspectedSubtitleTrackId(s.project, s.selection);
  return inspected !== null && inspected !== n.scope.trackId;
}

/** The panel notice after an edit: a refusal says why (scoped, `edit`); a success clears a previous refusal and keeps anything else. */
export function noticeAfterEdit(current: SubtitleNotice | null, result: Result<void>, scope: NoticeScope): SubtitleNotice | null {
  if (!result.ok) return { ...rejectedNotice(result.error), scope, source: 'edit' };
  return current?.source === 'edit' ? null : current;
}
