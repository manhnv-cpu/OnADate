import type { DragEvent } from 'react';
import type { MediaAsset } from '@shared/project/project-types';
import { ASSET_DRAG_MIME } from '@shared/dnd-mime';
import { useT } from '../../i18n/i18n';
import { cancelJob } from './import-actions';
import { assetBadges, baseName, formatDuration } from './media-bin-model';
import type { JobView } from './media-bin-model';

export function MediaBinItem({ asset, job }: { asset: MediaAsset; job: JobView | undefined }) {
  const t = useT();
  const percent = job ? Math.round(job.ratio * 100) : 0;
  const onDragStart = (e: DragEvent<HTMLLIElement>): void => {
    e.dataTransfer.setData(ASSET_DRAG_MIME, asset.id);
    e.dataTransfer.effectAllowed = 'copy';
  };
  return (
    <li className="media-bin-item" data-testid="media-asset" data-asset-id={asset.id} draggable onDragStart={onDragStart}>
      <span className="media-bin-name" title={asset.originalPath}>
        {baseName(asset.originalPath)}
      </span>
      <span className="media-bin-meta">
        {asset.kind !== 'image' && <span>{formatDuration(asset.probe.durationUs)}</span>}
        {assetBadges(asset).map((b) => (
          <span key={b} className="media-bin-badge">
            {b}
          </span>
        ))}
      </span>
      {job && (
        <span className="media-bin-job">
          <span className="media-bin-progress" role="progressbar" aria-label={t(`mediaBin.job.${job.kind}`)} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
            <span className="media-bin-progress-fill" style={{ width: `${percent}%` }} />
          </span>
          <span className="muted">{`${t(`mediaBin.job.${job.kind}`)} ${percent}%`}</span>
          <button type="button" onClick={() => void cancelJob(job.jobId)}>
            {t('mediaBin.cancel')}
          </button>
        </span>
      )}
    </li>
  );
}
