import { Icon } from '../../app/icons';
import type { IconName } from '../../app/icons';
import { ToolbarActionButtons } from '../../app/Toolbar';
import { formatNumber } from '../../i18n/number-format';
import { getLocale, useT } from '../../i18n/i18n';
import { clampPxPerSecond } from './timeline-geometry';
import { timelineUi, useTimelineUi } from './timeline-ui-store';

const ZOOM_FACTOR = 1.5;

/** A switch with a state to show: a button with aria-pressed (and the accent look of `button[aria-pressed="true"]`), icon + label. */
function ToggleButton({ testId, icon, label, pressed, onToggle }: { testId: string; icon: IconName; label: string; pressed: boolean; onToggle: () => void }) {
  return (
    <button type="button" className="btn-ghost" data-testid={testId} aria-pressed={pressed} onClick={onToggle}>
      <Icon name={icon} />
      <span className="btn-label">{label}</span>
    </button>
  );
}

/** An icon button (28 px, like the other ghost buttons of the bar); the label is its accessible name and tooltip. */
function ZoomButton({ testId, icon, label, onZoom }: { testId: string; icon: IconName; label: string; onZoom: () => void }) {
  return (
    <button type="button" className="btn-ghost btn-ico" data-testid={testId} aria-label={label} title={label} onClick={onZoom}>
      <Icon name={icon} />
    </button>
  );
}

/** Cut, delete and add-track buttons, snap and ripple switches, zoom buttons with the current scale, and the last notice (a refused edit, ...). */
export function TimelineControls() {
  const t = useT();
  const snap = useTimelineUi((s) => s.snapEnabled);
  const ripple = useTimelineUi((s) => s.rippleEnabled);
  const pxPerSecond = useTimelineUi((s) => s.pxPerSecond);
  const notice = useTimelineUi((s) => s.notice);
  const zoom = (factor: number): void => timelineUi.set({ pxPerSecond: clampPxPerSecond(timelineUi.get().pxPerSecond * factor) });
  return (
    <div className="timeline-controls">
      <div className="timeline-actions" role="group" aria-label={t('timeline.actions')}>
        <ToolbarActionButtons placement="timeline" />
      </div>
      <ToggleButton testId="timeline-snap" icon="magnet" label={t('timeline.snap')} pressed={snap} onToggle={() => timelineUi.set({ snapEnabled: !snap })} />
      <ToggleButton testId="timeline-ripple" icon="ripple" label={t('timeline.ripple')} pressed={ripple} onToggle={() => timelineUi.set({ rippleEnabled: !ripple })} />
      <ZoomButton testId="timeline-zoom-out" icon="zout" label={t('timeline.zoomOut')} onZoom={() => zoom(1 / ZOOM_FACTOR)} />
      <span className="timeline-zoom-level" data-testid="timeline-zoom-level">
        {t('timeline.zoomLevel', { n: formatNumber(Math.round(pxPerSecond * 10) / 10, getLocale()) })}
      </span>
      <ZoomButton testId="timeline-zoom-in" icon="zin" label={t('timeline.zoomIn')} onZoom={() => zoom(ZOOM_FACTOR)} />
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
