import { THUMB_CELL_HEIGHT, THUMB_CELL_WIDTH, THUMB_INTERVAL_US, thumbnailGrid } from '@shared/thumbnail-sprite';
import { useDerived } from '../../state/derived-store';

interface Props {
  assetId: string;
  assetDurationUs: number;
  sourceInUs: number;
  pxPerUs: number;
  heightPx: number;
  /** Part of the clip that is on screen, in px from the clip's left edge: only these tiles are drawn. */
  fromPx: number;
  toPx: number;
}

/** Strip of frames cropped out of the asset's thumbnail sprite (one cell per second). Draws nothing until the sprite exists. */
export function ClipThumbnails({ assetId, assetDurationUs, sourceInUs, pxPerUs, heightPx, fromPx, toPx }: Props) {
  const url = useDerived(assetId)?.thumbsSpriteUrl;
  if (!url) return null;
  const grid = thumbnailGrid(assetDurationUs);
  const scale = heightPx / THUMB_CELL_HEIGHT;
  const cellW = THUMB_CELL_WIDTH * scale;
  const tileW = Math.max(1, Math.round(cellW));
  const first = Math.max(0, Math.floor(fromPx / tileW));
  const last = Math.min(first + 120, Math.ceil(toPx / tileW));
  const tiles = [];
  for (let i = first; i < last; i++) {
    const centerUs = sourceInUs + ((i + 0.5) * tileW) / pxPerUs;
    const cell = Math.min(grid.count - 1, Math.max(0, Math.floor(centerUs / THUMB_INTERVAL_US)));
    tiles.push(
      <span
        key={i}
        className="timeline-thumb"
        style={{
          left: i * tileW,
          width: tileW,
          backgroundImage: `url("${url}")`,
          backgroundSize: `${grid.columns * cellW}px ${grid.rows * THUMB_CELL_HEIGHT * scale}px`,
          backgroundPosition: `-${(cell % grid.columns) * cellW}px -${Math.floor(cell / grid.columns) * THUMB_CELL_HEIGHT * scale}px`,
        }}
      />,
    );
  }
  return <span className="timeline-thumbs" aria-hidden="true">{tiles}</span>;
}
