// Edits the audio inspector triggers. Each one is a single store command; a refused one leaves the project untouched and shows a short
// notice in the timeline's notice area (the one place every feature's refusals already show). Logic only.
import type { ProjectV1 } from '@shared/project/project-types';
import { projectStore } from '../../state/project-store';
import type { EditCommand, Selection } from '../../state/project-store';
import { timelineUi } from '../timeline/timeline-ui-store';

const NOTICE_PREFIX = 'audio.notice.';
const notify = (key: string): void => timelineUi.set({ notice: { key } });

/** The store's refusal of a command lists the broken constraints in `details.violations` (project-store apply). */
function brokeFadeLimit(details: Record<string, unknown> | undefined): boolean {
  const violations = details?.violations;
  return Array.isArray(violations) && violations.some((v: unknown) => typeof v === 'object' && v !== null && 'code' in v && v.code === 'FADE_TOO_LONG');
}

/** True when the store has applied `cmd`. False shows `audio.notice.rejected`, or `audio.notice.fadeTooLong` when the fades do not fit the clip. */
export function applyAudioEdit(cmd: EditCommand): boolean {
  const result = projectStore.apply(cmd);
  if (!result.ok) {
    notify(brokeFadeLimit(result.error.details) ? `${NOTICE_PREFIX}fadeTooLong` : `${NOTICE_PREFIX}rejected`);
    return false;
  }
  const shown = timelineUi.get().notice;
  if (shown?.key.startsWith(NOTICE_PREFIX)) timelineUi.set({ notice: null }); // only our own refusal: another feature's notice stays
  return true;
}

/** The audio section shows for a clip that makes sound: any clip on an audio track, or a video clip whose file has sound and whose sound is on. */
export function audioSectionApplies(s: Selection, p: ProjectV1): boolean {
  if (s.kind !== 'clip') return false;
  const clip = p.clips.find((c) => c.id === s.id);
  const track = clip && p.tracks.find((t) => t.id === clip.trackId);
  if (!clip || !track) return false;
  if (track.kind === 'audio') return true;
  return track.kind === 'video' && clip.audioEnabled && p.assets.find((a) => a.id === clip.assetId)?.probe.hasAudio === true;
}
