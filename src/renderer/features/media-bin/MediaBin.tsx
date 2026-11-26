import { useEffect } from 'react';
import type { DragEvent } from 'react';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import { ensureDerivedForProject, importDropped, pickAndImport } from './import-actions';
import { MediaBinItem } from './MediaBinItem';
import { assetProgress } from './media-bin-model';
import type { Notice } from './media-bin-model';
import { dismissNotice, startMediaBinListener, useMediaBin } from './media-bin-store';
import './media-bin.css';

const isFileDrag = (e: DragEvent): boolean => e.dataTransfer.types.includes('Files');

function noticeText(t: ReturnType<typeof useT>, n: Notice): string {
  const known = (code: string): string => {
    const key = `mediaBin.error.${code}`;
    return t(key) === key ? t('mediaBin.error.generic') : t(key);
  };
  switch (n.kind) {
    case 'no-project':
      return t('mediaBin.notice.noProject');
    case 'skipped':
      return t('mediaBin.notice.skipped', { count: n.count });
    case 'error':
      return known(n.code);
    case 'import-failed':
      return t('mediaBin.notice.importFailed', { name: n.name, reason: known(n.code) });
    case 'job-failed':
      return t('mediaBin.notice.jobFailed', { job: t(`mediaBin.job.${n.jobKind}`), reason: known(n.code) });
  }
}

export function MediaBin() {
  const t = useT();
  const assets = useProjectStore((s) => s.project?.assets);
  const projectId = useProjectStore((s) => s.project?.id);
  const jobs = useMediaBin((s) => s.jobs);
  const notices = useMediaBin((s) => s.notices);
  const busy = useMediaBin((s) => s.busy);

  useEffect(() => startMediaBinListener(), []);
  // A project was opened: cached proxies cost nothing, anything missing is queued (AC-010).
  useEffect(() => {
    if (projectId) void ensureDerivedForProject();
  }, [projectId]);

  const onDragOver = (e: DragEvent): void => {
    if (isFileDrag(e)) e.preventDefault();
  };
  const onDrop = (e: DragEvent): void => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    void importDropped(Array.from(e.dataTransfer.files));
  };

  return (
    <Panel titleKey="panel.mediaBin" className="media-bin">
      <div className="media-bin-body" onDragOver={onDragOver} onDrop={onDrop}>
        <button type="button" data-testid="media-bin-import" disabled={!assets || busy} onClick={() => void pickAndImport()}>
          {t('mediaBin.import')}
        </button>
        <span className="muted media-bin-status" role="status" aria-live="polite">
          {busy ? t('mediaBin.importing') : ''}
        </span>
        {notices.length > 0 && (
          <ul className="media-bin-notices" role="alert">
            {notices.map((n) => (
              <li key={n.id}>
                <span>{noticeText(t, n)}</span>
                <button type="button" aria-label={t('mediaBin.dismiss')} onClick={() => dismissNotice(n.id)}>
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
        {assets && assets.length === 0 && <p className="muted">{t('mediaBin.empty')}</p>}
        {!assets && <p className="muted">{t('mediaBin.noProject')}</p>}
        {assets && assets.length > 0 && (
          <ul className="media-bin-list" aria-label={t('panel.mediaBin')}>
            {assets.map((a) => (
              <MediaBinItem key={a.id} asset={a} job={assetProgress(jobs, a.id)} />
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
