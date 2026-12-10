// The X over the overlap of a crossfade in force (P14f, UI-09), a button of the track lane (T-089): it sits at the start of the clip that is faded INTO,
// as wide as the overlap, and is rendered just before that clip so the Tab order reads clip A, X, clip B. It is not a child of a clip: a clip clips
// its overflow (the focus ring would be cut) and a button inside a role=button clip is a nested interactive control. Click or Enter / Space select
// the clip BEFORE the crossfade and focus its crossfade field. Only pointerdown is stopped (no drag starts from it); keydown is NOT, so the global
// shortcuts (Cmd+Z, S) still reach the window.
import { memo } from 'react';
import { Icon } from '../../app/icons';
import { getLocale, useT } from '../../i18n/i18n';
import { formatNumber } from '../../i18n/number-format';
import { focusCrossfadeOf } from './fade-marker-actions';
import { usToPx } from './timeline-geometry';
import type { ItemView } from './timeline-view-model';

interface Props {
  /** The clip faded into (its `crossfadeIn` is set). */
  item: ItemView;
  pxPerUs: number;
}

export const CrossfadeMarker = memo(function CrossfadeMarker({ item, pxPerUs }: Props) {
  const t = useT();
  const crossfade = item.crossfadeIn;
  if (!crossfade) return null;
  const clipWidth = Math.max(2, usToPx(item.endUs - item.startUs, pxPerUs));
  return (
    <button
      type="button"
      className="timeline-xfade"
      data-testid="crossfade-marker"
      data-to-clip-id={item.ref.id}
      /* no mark is wider than its clip; the 12 px minimum lives in timeline.css (.timeline-xfade) */
      style={{ left: usToPx(item.startUs, pxPerUs), width: Math.min(clipWidth, usToPx(crossfade.durationUs, pxPerUs)) }}
      aria-label={t('timeline.crossfade.marker', { seconds: formatNumber(crossfade.durationUs / 1_000_000, getLocale()) })}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={() => focusCrossfadeOf(crossfade.fromClipId)}
    >
      <Icon name="x" />
    </button>
  );
});
