import { useT } from '../../i18n/i18n';
import { clampPxPerSecond } from './timeline-geometry';
import { timelineUi, useTimelineUi } from './timeline-ui-store';

const ZOOM_FACTOR = 1.5;

/** Snap and ripple switches, zoom buttons, and the last notice (a refused edit, a locked track, ...). */
export function TimelineControls() {
  const t = useT();
  const snap = useTimelineUi((s) => s.snapEnabled);
  const ripple = useTimelineUi((s) => s.rippleEnabled);
  const notice = useTimelineUi((s) => s.notice);
  const zoom = (factor: number): void => timelineUi.set({ pxPerSecond: clampPxPerSecond(timelineUi.get().pxPerSecond * factor) });
  return (
    <div className="timeline-controls">
      <label>
        <input type="checkbox" data-testid="timeline-snap" checked={snap} onChange={(e) => timelineUi.set({ snapEnabled: e.target.checked })} /> {t('timeline.snap')}
      </label>
      <label>
        <input type="checkbox" data-testid="timeline-ripple" checked={ripple} onChange={(e) => timelineUi.set({ rippleEnabled: e.target.checked })} /> {t('timeline.ripple')}
      </label>
      <button type="button" data-testid="timeline-zoom-out" onClick={() => zoom(1 / ZOOM_FACTOR)}>
        {t('timeline.zoomOut')}
      </button>
      <button type="button" data-testid="timeline-zoom-in" onClick={() => zoom(ZOOM_FACTOR)}>
        {t('timeline.zoomIn')}
      </button>
      {notice && (
        <span className="timeline-notice" role="status" data-testid="timeline-notice">
          {t(notice.key, notice.params)}
          <button type="button" onClick={() => timelineUi.set({ notice: null })}>
            {t('timeline.dismiss')}
          </button>
        </span>
      )}
    </div>
  );
}
