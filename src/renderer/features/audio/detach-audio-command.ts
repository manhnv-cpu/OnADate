// "Tách audio" (FR-021, D6): the sound of a video clip becomes its own clip on an audio track, in ONE undo step. The new clip points at the
// same asset (its proxy has the sound), starts at the same time, plays the same source range and copies gain and fades; the video clip is
// switched to `audioEnabled = false`, which preview and export already treat as silent, so the sound is never played twice.
// No link is kept afterwards (D6). Locked tracks are never touched (owner D1): a locked video track refuses the command, a locked or muted audio
// track is never the target. A refusal throws, so the store leaves the project as it was.
import type { Draft } from 'immer';
import { clipEndUs } from '@shared/project/timeline-index';
import type { ProjectV1, Track } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';
import { addTrackCommand } from '../timeline/commands/timeline-commands';

/** True when "Tách audio" can run on `clipId`: a clip on an unlocked video track, whose file has sound, with its sound still on. */
export function canDetachAudio(p: ProjectV1, clipId: string): boolean {
  const clip = p.clips.find((c) => c.id === clipId);
  const track = clip && p.tracks.find((t) => t.id === clip.trackId);
  const asset = clip && p.assets.find((a) => a.id === clip.assetId);
  return clip !== undefined && track?.kind === 'video' && !track.locked && clip.audioEnabled && asset?.probe.hasAudio === true;
}

/** The first audio track by `order` that is neither locked nor muted (owner Q2, 2026-12-07: a muted track would silence the sound) and has no clip over [startUs, endUs) (clips that only touch the range do not count). */
function freeAudioTrack(d: Draft<ProjectV1>, startUs: number, endUs: number): Track | undefined {
  return d.tracks
    .filter((t) => t.kind === 'audio' && !t.locked && !t.muted)
    .sort((a, b) => a.order - b.order)
    .find((t) => !d.clips.some((c) => c.trackId === t.id && c.timelineStartUs < endUs && clipEndUs(c) > startUs));
}

export function detachAudioCommand(videoClipId: string): EditCommand {
  return {
    label: 'detach audio',
    run(d: Draft<ProjectV1>): void {
      const clip = d.clips.find((c) => c.id === videoClipId);
      if (!clip) throw new Error('clip not found');
      const source = d.tracks.find((t) => t.id === clip.trackId);
      if (source?.kind !== 'video') throw new Error('only a clip on a video track has sound to detach');
      if (source.locked) throw new Error('the video track is locked');
      if (!clip.audioEnabled) throw new Error('the sound of this clip is already off or detached');
      if (d.assets.find((a) => a.id === clip.assetId)?.probe.hasAudio !== true) throw new Error('the file of this clip has no sound');
      let target = freeAudioTrack(d, clip.timelineStartUs, clipEndUs(clip));
      if (!target) {
        addTrackCommand('audio').run(d); // same draft: the new track and the clip are one undo step
        target = d.tracks[d.tracks.length - 1];
      }
      if (target?.kind !== 'audio') throw new Error('no audio track to receive the sound');
      d.clips.push({
        id: crypto.randomUUID(),
        trackId: target.id,
        assetId: clip.assetId,
        timelineStartUs: clip.timelineStartUs,
        sourceInUs: clip.sourceInUs,
        sourceOutUs: clip.sourceOutUs,
        gainDb: clip.gainDb,
        audioEnabled: true,
        detachedFromClipId: clip.id,
        fadeInUs: clip.fadeInUs,
        fadeOutUs: clip.fadeOutUs,
        effects: [],
      });
      clip.audioEnabled = false;
    },
  };
}
