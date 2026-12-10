// What the "Tách audio" button triggers: the sound of the selected video clip becomes its own audio clip, which is then selected. A locked
// video track is refused with a notice before any command runs (owner D1); every other refusal goes through applyAudioEdit, which shows
// `audio.notice.rejected` and leaves the project untouched. Logic only.
import { projectStore } from '../../state/project-store';
import { timelineUi } from '../timeline/timeline-ui-store';
import { applyAudioEdit } from './audio-actions';
import { detachAudioCommand } from './detach-audio-command';

/** True when the sound was detached. The new audio clip becomes the selection, so the inspector shows it. */
export function detachSelectedClipAudio(): boolean {
  const { project, selection } = projectStore.getState();
  if (project === null || selection?.kind !== 'clip') return false;
  const clip = project.clips.find((c) => c.id === selection.id);
  if (clip === undefined) return false;
  if (project.tracks.find((t) => t.id === clip.trackId)?.locked === true) {
    timelineUi.set({ notice: { key: 'audio.notice.locked' } });
    return false;
  }
  if (!applyAudioEdit(detachAudioCommand(clip.id))) return false;
  const added = projectStore.getState().project?.clips.filter((c) => c.detachedFromClipId === clip.id).at(-1);
  if (added) projectStore.select({ kind: 'clip', id: added.id });
  return true;
}
