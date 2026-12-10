// Preview gain of a clip: the formula the export graph uses (src/shared/audio-gain.ts), evaluated at the playhead.
import { clipLinearGain } from '@shared/audio-gain';
import { clipDurationUs } from '@shared/project/timeline-index';
import type { Clip, ProjectV1 } from '@shared/project/project-types';

/** Linear gain of `clip` at `tUs` on the timeline (clip gain, track gain, fades). A clip whose track is gone is silent. */
export function clipGainAt(p: ProjectV1, clip: Clip, tUs: number): number {
  const track = p.tracks.find((x) => x.id === clip.trackId);
  if (!track) return 0;
  return clipLinearGain(clip, track, tUs - clip.timelineStartUs, clipDurationUs(clip));
}
