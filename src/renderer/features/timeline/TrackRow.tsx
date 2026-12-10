import { Fragment, memo } from 'react';
import type { DragEvent, PointerEvent } from 'react';
import { ASSET_DRAG_MIME } from '@shared/dnd-mime';
import { projectStore } from '../../state/project-store';
import { CrossfadeMarker } from './CrossfadeMarker';
import { TimelineItemView } from './TimelineItemView';
import { TrackHeader } from './TrackHeader';
import { refKey } from './commands/timeline-items';
import { dropAsset } from './timeline-actions';
import { pxToUs, visibleItems } from './timeline-geometry';
import type { RangeUs } from './timeline-geometry';
import { TRACK_HEIGHT_PX } from './timeline-view-model';
import type { TrackView } from './timeline-view-model';

interface Props {
  view: TrackView;
  range: RangeUs;
  pxPerUs: number;
  laneWidthPx: number;
  selectedKey: string | null;
  windowFromPx: number;
  windowToPx: number;
}

export const TrackRow = memo(function TrackRow({ view, range, pxPerUs, laneWidthPx, selectedKey, windowFromPx, windowToPx }: Props) {
  const { track } = view;
  const onDragOver = (e: DragEvent<HTMLElement>): void => {
    if (!e.dataTransfer.types.includes(ASSET_DRAG_MIME)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };
  const onDrop = (e: DragEvent<HTMLElement>): void => {
    const assetId = e.dataTransfer.getData(ASSET_DRAG_MIME);
    if (!assetId) return;
    e.preventDefault();
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left;
    dropAsset(assetId, track.id, pxToUs(x, pxPerUs), pxPerUs);
  };
  const onLaneDown = (e: PointerEvent<HTMLElement>): void => {
    if (e.target === e.currentTarget) projectStore.select(null);
  };
  return (
    <div className={`timeline-row${track.hidden ? ' hidden-track' : ''}`} style={{ height: TRACK_HEIGHT_PX[track.kind] }}>
      <TrackHeader track={track} />
      <div
        className="timeline-lane"
        data-testid="track-lane"
        data-track-id={track.id}
        data-track-kind={track.kind}
        data-track-locked={track.locked}
        style={{ width: laneWidthPx }}
        onDragOver={onDragOver}
        onDrop={onDrop}
        onPointerDown={onLaneDown}
      >
        {visibleItems(view.items, range).map((item) => (
          <Fragment key={refKey(item.ref)}>
            {item.crossfadeIn && <CrossfadeMarker item={item} pxPerUs={pxPerUs} />}
            <TimelineItemView
              item={item}
              trackKind={track.kind}
              pxPerUs={pxPerUs}
              selected={selectedKey === refKey(item.ref)}
              locked={track.locked}
              windowFromPx={windowFromPx}
              windowToPx={windowToPx}
            />
          </Fragment>
        ))}
      </div>
    </div>
  );
});
