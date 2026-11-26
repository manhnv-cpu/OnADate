import { memo, useEffect, useRef } from 'react';
import type { PointerEvent } from 'react';
import { useT } from '../../i18n/i18n';
import { playbackStore } from '../../state/playback-store';
import { projectStore } from '../../state/project-store';
import { formatRulerLabel, pxToUs, rulerStepUs, usToPx } from './timeline-geometry';
import type { RangeUs } from './timeline-geometry';
import { RULER_HEIGHT_PX } from './timeline-view-model';
import { snapToFrameUs } from '@shared/time';

interface Props {
  range: RangeUs;
  pxPerUs: number;
  laneWidthPx: number;
}

/** Ticks of the visible range. Pressing or dragging on it moves the playhead (snapped to a frame); the drag follows the pointer anywhere in the window. */
export const TimeRuler = memo(function TimeRuler({ range, pxPerUs, laneWidthPx }: Props) {
  const t = useT();
  const step = rulerStepUs(pxPerUs);
  const ticks: number[] = [];
  for (let us = Math.floor(range.fromUs / step) * step; us <= range.toUs; us += step) ticks.push(us);

  const scrub = useRef<{ pointerId: number; stop(): void } | null>(null);
  useEffect(() => () => scrub.current?.stop(), []);

  const seekAtClientX = (ruler: HTMLElement, clientX: number): void => {
    const fps = projectStore.getState().project?.settings.fps ?? 30;
    const x = clientX - ruler.getBoundingClientRect().left;
    playbackStore.seek(snapToFrameUs(Math.max(0, pxToUs(x, pxPerUs)), fps));
  };
  // Scrubbing listens on `window` and filters by pointerId, like the item drag (use-timeline-drag.ts): Chromium can drop pointer
  // capture mid-drag, and a move with buttons === 0 means the button was released where no pointerup reached us.
  const onDown = (e: PointerEvent<HTMLElement>): void => {
    if (e.button !== 0) return;
    e.preventDefault();
    const ruler = e.currentTarget;
    const pointerId = e.pointerId;
    scrub.current?.stop(); // a new press ends whatever scrub is still active: its pointerup never reached us, or a second finger takes over
    seekAtClientX(ruler, e.clientX);
    const onMove = (ev: globalThis.PointerEvent): void => {
      if (ev.pointerId !== pointerId) return;
      seekAtClientX(ruler, ev.clientX);
      if (ev.buttons === 0) stop();
    };
    const onEnd = (ev: globalThis.PointerEvent): void => {
      if (ev.pointerId === pointerId) stop();
    };
    const stop = (): void => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (scrub.current?.pointerId === pointerId) scrub.current = null;
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    scrub.current = { pointerId, stop };
  };
  return (
    <div className="timeline-row timeline-ruler-row" style={{ height: RULER_HEIGHT_PX }}>
      <div className="timeline-header timeline-corner" />
      <div className="timeline-lane timeline-ruler" data-testid="time-ruler" aria-label={t('timeline.ruler')} style={{ width: laneWidthPx }} onPointerDown={onDown}>
        {ticks.map((us) => (
          <span key={us} className="timeline-tick" style={{ left: usToPx(us, pxPerUs) }}>
            {formatRulerLabel(us, step)}
          </span>
        ))}
      </div>
    </div>
  );
});
