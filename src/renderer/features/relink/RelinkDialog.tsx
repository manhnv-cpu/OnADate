import { useMemo } from 'react';
import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { useProjectStore } from '../../state/project-store';
import { baseName } from '../media-bin/media-bin-model';
import { useProjectUi } from '../project/project-ui-store';
import { acceptMismatchedFile, dismissMismatch, pickFileFor, pickFolderAndSearch } from './relink-actions';
import { useRelinkUi } from './relink-ui-store';

/** Opened by RelinkPanel when project:open / project:recover left assets missing. Nothing is relinked without a click here. */
export function RelinkDialog({ onLater }: { onLater: () => void }) {
  const t = useT();
  const ref = useModalFocus<HTMLElement>();
  const project = useProjectStore((s) => s.project);
  const missingIds = useProjectUi((s) => s.missingAssetIds);
  const { busy, notice, mismatch, unresolved } = useRelinkUi((s) => s);
  const missing = useMemo(() => (project?.assets ?? []).filter((a) => missingIds.includes(a.id)), [project, missingIds]);
  return (
    <div className="relink-overlay">
      <section ref={ref} className="relink-dialog" role="dialog" aria-modal="true" aria-labelledby="relink-title" onKeyDown={(e) => e.key === 'Escape' && onLater()}>
        <h2 id="relink-title">{t('relink.title')}</h2>
        <p>{t('relink.body', { count: missing.length })}</p>
        <div className="relink-toolbar">
          <button type="button" autoFocus disabled={busy} onClick={() => void pickFolderAndSearch()}>
            {t('relink.searchFolder')}
          </button>
          {busy && <span role="status">{t('relink.searching')}</span>}
        </div>
        {notice !== null && (
          <p role="status" className={notice.kind === 'error' ? 'relink-notice relink-notice-error' : 'relink-notice'}>
            {notice.kind === 'error' ? errorText(t, notice.code) : t('relink.result', { found: notice.found, unresolved: notice.unresolved })}
          </p>
        )}
        <ul className="relink-list">
          {missing.map((asset) => (
            <li key={asset.id} className="relink-item">
              <div className="relink-item-row">
                <span className="relink-asset-name">{baseName(asset.originalPath)}</span>
                {unresolved.includes(asset.id) && <span className="relink-unresolved">{t('relink.notFoundInFolder')}</span>}
                <button type="button" disabled={busy} onClick={() => void pickFileFor(asset.id)}>
                  {t('relink.pickFile')}
                </button>
              </div>
              <span className="relink-asset-path muted">{asset.originalPath}</span>
              {mismatch[asset.id] !== undefined && (
                <div className="relink-mismatch" role="alert">
                  <span>{t('relink.mismatch.warning')}</span>
                  <span className="relink-asset-path">{baseName(mismatch[asset.id] ?? '')}</span>
                  <div className="relink-mismatch-actions">
                    <button type="button" disabled={busy} onClick={() => void acceptMismatchedFile(asset.id)}>
                      {t('relink.mismatch.accept')}
                    </button>
                    <button type="button" disabled={busy} onClick={() => dismissMismatch(asset.id)}>
                      {t('relink.mismatch.cancel')}
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="relink-actions">
          <button type="button" onClick={onLater}>
            {t('relink.later')}
          </button>
        </div>
      </section>
    </div>
  );
}

function errorText(t: (key: string) => string, code: string): string {
  const specific = t(`relink.error.${code}`);
  return specific === `relink.error.${code}` ? t('relink.error.generic') : specific;
}
