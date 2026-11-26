import { useEffect, useMemo, useRef, useState } from 'react';
import { timelineDurationUs } from '@shared/project/timeline-index';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import { Playhead } from './Playhead';
import { TimeRuler } from './TimeRuler';
import { TimelineControls } from './TimelineControls';
import { TrackRow } from './TrackRow';
import { contentWidthPx, pxPerSecondToPxPerUs, quantizeWindowPx, visibleRangeUs } from './timeline-geometry';
import { useTimelineUi } from './timeline-ui-store';
import { HEADER_WIDTH_PX, buildTrackViews } from './timeline-view-model';
import { useTimelineKeys } from './use-timeline-keys';

const OVERSCAN_PX = 400;
const WINDOW_QUANTUM_PX = 512;

export function Timeline() {
  const t = useT();
  const project = useProjectStore((s) => s.project);
  const selection = useProjectStore((s) => s.selection);
  const pxPerSecond = useTimelineUi((s) => s.pxPerSecond);
  const scroller = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ scrollLeft: 0, width: 1200 });
  const open = project !== null;
  useTimelineKeys();

  // Mirror the scroll position and width of the scroller (throttled to one read per frame) so only the on-screen items render.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let frame = 0;
    const read = (): void => {
      frame = 0;
      setViewport((v) => (v.scrollLeft === el.scrollLeft && v.width === el.clientWidth ? v : { scrollLeft: el.scrollLeft, width: el.clientWidth }));
    };
    const schedule = (): void => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    read();
    el.addEventListener('scroll', schedule, { passive: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    return () => {
      el.removeEventListener('scroll', schedule);
      observer.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [open]);

  const views = useMemo(() => (project ? buildTrackViews(project) : []), [project]);
  const durationUs = useMemo(() => (project ? timelineDurationUs(project) : 0), [project]);
  const pxPerUs = pxPerSecondToPxPerUs(pxPerSecond);
  const laneViewportPx = Math.max(0, viewport.width - HEADER_WIDTH_PX);
  const laneWidthPx = contentWidthPx(durationUs, pxPerUs, laneViewportPx);
  const range = visibleRangeUs(viewport.scrollLeft, laneViewportPx, pxPerUs, OVERSCAN_PX);
  const lanePx = quantizeWindowPx(viewport.scrollLeft - OVERSCAN_PX, viewport.scrollLeft + laneViewportPx + OVERSCAN_PX, WINDOW_QUANTUM_PX);
  const selectedKey = selection ? `${selection.kind}:${selection.id}` : null;

  if (!project) {
    return (
      <Panel titleKey="panel.timeline" className="timeline">
        <p className="muted">{t('timeline.noProject')}</p>
      </Panel>
    );
  }
  return (
    <Panel titleKey="panel.timeline" className="timeline">
      <TimelineControls />
      <div className="timeline-scroll" ref={scroller} data-testid="timeline-scroll">
        <div className="timeline-canvas" style={{ width: HEADER_WIDTH_PX + laneWidthPx }}>
          <TimeRuler range={range} pxPerUs={pxPerUs} laneWidthPx={laneWidthPx} />
          {views.map((view) => (
            <TrackRow
              key={view.track.id}
              view={view}
              range={range}
              pxPerUs={pxPerUs}
              laneWidthPx={laneWidthPx}
              selectedKey={selectedKey}
              windowFromPx={lanePx.fromPx}
              windowToPx={lanePx.toPx}
            />
          ))}
          <Playhead pxPerUs={pxPerUs} />
        </div>
      </div>
    </Panel>
  );
}
