import { useT } from '../../i18n/i18n';
import { exportFlow } from './export-actions';
import { exportErrorKey, formatEta } from './export-model';
import { useExportUi } from './export-ui-store';

/** The running export (percent, time left, Cancel) or how the last one ended. Shown inside the dialog and, when it is closed, in the panel. */
export function ExportProgress() {
  const t = useT();
  const run = useExportUi((s) => s.run);
  const starting = useExportUi((s) => s.starting);
  const percent = Math.floor(run.ratio * 100);
  const eta = formatEta(run.etaSec);
  if (run.phase === 'running' || (starting && run.phase === 'idle')) {
    return (
      <div className="export-progress" data-testid="export-progress">
        <progress max={100} value={percent} aria-label={t('export.progress.label')} />
        <span role="status" data-testid="export-percent">
          {t('export.progress.percent', { percent })}
          {eta !== null && ` · ${t('export.progress.eta', { eta })}`}
        </span>
        <button type="button" data-testid="export-cancel" disabled={run.phase !== 'running'} onClick={() => void exportFlow.cancel()}>
          {t('export.cancel')}
        </button>
      </div>
    );
  }
  if (run.phase === 'done') return <p role="status" className="export-result export-done" data-testid="export-done">{t('export.done')}</p>;
  if (run.phase === 'cancelled') return <p role="status" className="export-result" data-testid="export-cancelled">{t('export.cancelled')}</p>;
  if (run.phase === 'failed' && run.error !== null) {
    return (
      <p role="alert" className="export-result export-error" data-testid="export-error" data-code={run.error}>
        {t(exportErrorKey(run.error, run.reason))}
      </p>
    );
  }
  return null;
}
