// Display-only marks on a timeline clip (P14f, UI-09): a dark wedge (video) or a volume ramp (audio) at the start / end for a fade. They ignore the
// pointer. The X of a crossfade in force is not drawn here: it is a lane button (CrossfadeMarker.tsx, T-089) so the clip cannot clip its focus ring.
import { memo } from 'react';
import { usToPx } from './timeline-geometry';
import type { ItemView } from './timeline-view-model';
import type { TrackKind } from '@shared/project/project-types';

interface Props {
  item: ItemView;
  trackKind: TrackKind;
  pxPerUs: number;
  /** Clip width in px: no mark is wider than the clip. */
  widthPx: number;
}

/** In: black / quiet at the left, full at the right (line rises). Out: mirrored. The shade is the part above the line. */
function Wedge({ side, audio, widthPx }: { side: 'in' | 'out'; audio: boolean; widthPx: number }) {
  const line = side === 'in' ? { x1: 0, y1: 100, x2: 100, y2: 0 } : { x1: 0, y1: 0, x2: 100, y2: 100 };
  const shade = side === 'in' ? '0,0 100,0 0,100' : '0,0 100,0 100,100';
  return (
    <span className={`timeline-fade ${side}${audio ? ' audio' : ''}`} style={{ width: widthPx }} aria-hidden="true">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        {audio && <polygon points={shade} />}
        <line {...line} />
      </svg>
    </span>
  );
}

export const FadeMarkers = memo(function FadeMarkers({ item, trackKind, pxPerUs, widthPx }: Props) {
  const audio = trackKind === 'audio';
  const fadeIn = audio ? item.audioFadeInUs : item.videoFadeInUs;
  const fadeOut = audio ? item.audioFadeOutUs : item.videoFadeOutUs;
  const px = (us: number): number => Math.min(widthPx, usToPx(us, pxPerUs));
  return (
    <>
      {fadeIn !== undefined && <Wedge side="in" audio={audio} widthPx={px(fadeIn)} />}
      {fadeOut !== undefined && <Wedge side="out" audio={audio} widthPx={px(fadeOut)} />}
    </>
  );
});
