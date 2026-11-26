import { usePlayback } from '../../state/playback-store';
import { usToPx } from './timeline-geometry';
import { HEADER_WIDTH_PX } from './timeline-view-model';

/** Own component so a moving playhead (playback, scrubbing) re-renders only this line, not the tracks. */
export function Playhead({ pxPerUs }: { pxPerUs: number }) {
  const playheadUs = usePlayback((s) => s.playheadUs);
  return <div className="timeline-playhead" data-testid="timeline-playhead" data-playhead-us={playheadUs} style={{ left: HEADER_WIDTH_PX + usToPx(playheadUs, pxPerUs) }} />;
}
