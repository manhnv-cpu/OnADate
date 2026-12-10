import { memo } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { useT } from '../../i18n/i18n';
import { projectStore } from '../../state/project-store';
import { ClipThumbnails } from './ClipThumbnails';
import { ClipWaveform } from './ClipWaveform';
import { FadeMarkers } from './FadeMarkers';
import { usToPx } from './timeline-geometry';
import { TRACK_HEIGHT_PX } from './timeline-view-model';
import type { ItemView } from './timeline-view-model';
import { startItemDrag } from './use-timeline-drag';
import type { DragMode } from './use-timeline-drag';
import type { TrackKind } from '@shared/project/project-types';

interface Props {
  item: ItemView;
  trackKind: TrackKind;
  pxPerUs: number;
  selected: boolean;
  locked: boolean;
  /** On-screen part of the lane (px from the lane's left), rounded outwards; drives which thumbnail tiles / waveform part are drawn. */
  windowFromPx: number;
  windowToPx: number;
}

/** Re-renders only when its own props change: a drag never re-renders it (the preview is written to the DOM), scrolling only every few hundred px. */
export const TimelineItemView = memo(function TimelineItemView({ item, trackKind, pxPerUs, selected, locked, windowFromPx, windowToPx }: Props) {
  const t = useT();
  const left = usToPx(item.startUs, pxPerUs);
  const width = Math.max(2, usToPx(item.endUs - item.startUs, pxPerUs));
  const heightPx = TRACK_HEIGHT_PX[trackKind] - 8;
  const from = Math.max(0, windowFromPx - left);
  const to = Math.min(width, windowToPx - left);
  const down = (mode: DragMode) => (e: PointerEvent<HTMLElement>): void => {
    if (mode !== 'move') e.stopPropagation();
    startItemDrag(e, item.ref, mode);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>): void => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      projectStore.select({ kind: item.ref.kind, id: item.ref.id });
    }
  };
  const media =
    item.ref.kind === 'clip' && item.assetId !== undefined && item.assetDurationUs !== undefined && item.sourceInUs !== undefined && to > from
      ? { assetId: item.assetId, assetDurationUs: item.assetDurationUs, sourceInUs: item.sourceInUs }
      : null;
  return (
    <div
      className={`timeline-item kind-${item.ref.kind}${selected ? ' selected' : ''}${locked ? ' locked' : ''}`}
      data-testid="timeline-item"
      data-item-id={item.ref.id}
      data-item-kind={item.ref.kind}
      data-start-us={item.startUs}
      data-end-us={item.endUs}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={t(`timeline.item.${item.ref.kind}`, { name: item.label })}
      style={{ left, width, height: heightPx }}
      onPointerDown={down('move')}
      onKeyDown={onKeyDown}
    >
      {media &&
        (trackKind === 'audio' ? (
          <ClipWaveform assetId={media.assetId} sourceInUs={media.sourceInUs} pxPerUs={pxPerUs} heightPx={heightPx} fromPx={from} toPx={to} />
        ) : (
          <ClipThumbnails {...media} pxPerUs={pxPerUs} heightPx={heightPx} fromPx={from} toPx={to} />
        ))}
      {item.ref.kind === 'clip' && <FadeMarkers item={item} trackKind={trackKind} pxPerUs={pxPerUs} widthPx={width} />}
      <span className="timeline-item-label">{item.label}</span>
      <span className="timeline-trim start" data-testid="trim-start" title={t('timeline.trim.start')} onPointerDown={down('trimStart')} />
      <span className="timeline-trim end" data-testid="trim-end" title={t('timeline.trim.end')} onPointerDown={down('trimEnd')} />
    </div>
  );
});
