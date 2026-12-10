// Edit commands of the effects feature (FR-023 colour adjust). One EditCommand = one undo step; they only change the draft. A missing
// clip, a clip that is not on a video track, or a value outside the project schema throws before anything changes (apply reports INTERNAL).
import type { Draft } from 'immer';
import { assertColorParams, isDefaultColor } from '@shared/color-adjust-formula';
import type { ColorParams } from '@shared/color-adjust-formula';
import type { Clip, ProjectV1 } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';

function videoClip(d: Draft<ProjectV1>, clipId: string): Draft<Clip> {
  const clip = d.clips.find((c) => c.id === clipId);
  if (!clip) throw new Error('clip not found');
  if (d.tracks.find((t) => t.id === clip.trackId)?.kind !== 'video') throw new Error('colour applies only to a clip on a video track');
  return clip;
}

/** Sets the clip's colour: at most one colorAdjust effect, updated in place; the defaults (0, 1, 1) remove it (`effects: []`). */
export function setColorAdjustCommand(clipId: string, p: ColorParams): EditCommand {
  return {
    label: 'adjust colour',
    run(d: Draft<ProjectV1>): void {
      const clip = videoClip(d, clipId);
      assertColorParams(p);
      const others = clip.effects.filter((e) => e.kind !== 'colorAdjust');
      const current = clip.effects.find((e) => e.kind === 'colorAdjust');
      if (isDefaultColor(p)) {
        if (current) clip.effects = others;
        return;
      }
      if (!current) {
        clip.effects.push({ id: crypto.randomUUID(), kind: 'colorAdjust', brightness: p.brightness, contrast: p.contrast, saturation: p.saturation });
        return;
      }
      current.brightness = p.brightness; // field by field: an unchanged field makes no patch
      current.contrast = p.contrast;
      current.saturation = p.saturation;
      if (clip.effects.length !== others.length + 1) clip.effects = [current, ...others]; // drop extra colour effects of an old file
    },
  };
}

/** Reset button: back to (0, 1, 1), i.e. no colour effect. */
export function resetColorAdjustCommand(clipId: string): EditCommand {
  return { ...setColorAdjustCommand(clipId, { brightness: 0, contrast: 1, saturation: 1 }), label: 'reset colour' };
}
