// Edits the text UI triggers (toolbar button, inspector fields). Each one is a single store command; a refused one leaves the project
// untouched and shows a short notice in the timeline's notice area (the one place every feature's refusals already show). Logic only.
import type { ProjectV1, Track } from '@shared/project/project-types';
import { t } from '../../i18n/i18n';
import { playbackStore } from '../../state/playback-store';
import { projectStore } from '../../state/project-store';
import type { Selection } from '../../state/project-store';
import { timelineUi } from '../timeline/timeline-ui-store';
import { addTextOverlayCommand, updateTextOverlayCommand } from './text-commands';
import type { TextOverlayPatch } from './text-commands';

const notify = (key: string): void => timelineUi.set({ notice: { key } });

/** The text track a new text goes on: the selected one, the track of the selected text, else the first (lowest `order`). */
export function targetTextTrack(p: ProjectV1, selection: Selection | null): Track | undefined {
  const textTracks = p.tracks.filter((x) => x.kind === 'text').sort((a, b) => a.order - b.order);
  const wanted = selection?.kind === 'track' ? selection.id : selection?.kind === 'textOverlay' ? p.textOverlays.find((o) => o.id === selection.id)?.trackId : undefined;
  return textTracks.find((x) => x.id === wanted) ?? textTracks[0];
}

/** One new text of 2 s at the playhead; it becomes the selection, so the inspector shows it. */
export function addTextAtPlayhead(defaultText: string = t('text.defaultText')): boolean {
  const { project, selection } = projectStore.getState();
  if (project === null) return false;
  const track = targetTextTrack(project, selection);
  if (track === undefined) {
    notify('text.notice.noTrack');
    return false;
  }
  if (track.locked) {
    notify('text.notice.locked');
    return false;
  }
  const result = projectStore.apply(addTextOverlayCommand(track.id, playbackStore.getState().playheadUs, defaultText));
  if (!result.ok) {
    notify('text.notice.rejected');
    return false;
  }
  const added = projectStore.getState().project?.textOverlays.at(-1);
  if (added) projectStore.select({ kind: 'textOverlay', id: added.id });
  if (timelineUi.get().notice) timelineUi.set({ notice: null });
  return true;
}

export function patchTextOverlay(id: string, patch: TextOverlayPatch): boolean {
  const result = projectStore.apply(updateTextOverlayCommand(id, patch));
  if (!result.ok) notify('text.notice.rejected');
  return result.ok;
}
