// P12b (FR-024, FR-025): the preview side of transitions, from the same geometry the export uses (src/shared/transition-geometry.ts).
// A crossfade in force draws the incoming clip with weight k/N over the outgoing one (opacity 1, drawn below by lane order); a fade takes
// the clip's picture to black with the export's per-frame factor. A stale crossfade (clips no longer overlap by its duration) is a hard cut.
import type { Clip, ProjectV1 } from '@shared/project/project-types';
import { clipEndUs } from '@shared/project/timeline-index';
import type { TimelineIndex } from '@shared/project/timeline-index';
import { blackFactorAtFrame, crossfadeInForce, crossfadeWeightAt, fadeDurationUs, fadeFrames } from '@shared/transition-geometry';
import { frameToUs, usToFrame } from '@shared/time';

/** How much of `clip` shows at `tUs` (crossfade weight) and how far it is faded to black (`blackMix`, 1 = black). */
export function transitionStateAt(p: ProjectV1, idx: TimelineIndex, clip: Clip, tUs: number): { opacity: number; blackMix: number } {
  const own = idx.transitionsByClip.get(clip.id);
  if (!own) return { opacity: 1, blackMix: 0 };
  const fps = p.settings.fps;
  const frame = usToFrame(tUs, fps);
  const tFrameUs = frameToUs(frame, fps); // the export works in whole frames, so does the preview

  const into = own.find((t) => t.toClipId === clip.id && crossfadeInForce(t, idx.clipById.get(t.fromClipId ?? ''), clip));
  const opacity = into ? crossfadeWeightAt(tFrameUs, clip.timelineStartUs, into.durationUs) : 1;

  const startF = usToFrame(clip.timelineStartUs, fps);
  const frames = usToFrame(clipEndUs(clip), fps) - startF;
  const inN = fadeFrames(fadeDurationUs(own, clip.id, 'fadeFromBlack'), fps);
  const outN = fadeFrames(fadeDurationUs(own, clip.id, 'fadeToBlack'), fps);
  const blackMix = inN === 0 && outN === 0 ? 0 : 1 - blackFactorAtFrame(Math.min(Math.max(frame - startF, 0), Math.max(frames - 1, 0)), frames, inN, outN);
  return { opacity, blackMix };
}
