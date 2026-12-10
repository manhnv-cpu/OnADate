import { useT } from '../../i18n/i18n';
import '../text/text.css';
import { subtitleUi, useSubtitleUi } from './subtitle-ui-store';

/**
 * The result of the last import/export (or a refused edit) of THIS track of THIS project (UI review H1): a message, the numbered file
 * lines an import skipped (and why).
 */
export function SubtitleNoticeView({ projectId, trackId }: { projectId: string; trackId: string }) {
  const t = useT();
  const notice = useSubtitleUi((s) => s.notice);
  if (notice === null || notice.scope?.projectId !== projectId || notice.scope.trackId !== trackId) return null;
  return (
    <div className={`tx-notice tx-notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'} data-testid="subtitle-notice" data-key={notice.key}>
      <span>{t(notice.key, notice.params)}</span>
      {notice.listKey && <span>{t(notice.listKey, notice.params)}</span>}
      {notice.lines && notice.lines.length > 0 && (
        <ul data-testid="subtitle-notice-lines">
          {notice.lines.map((l, i) => (
            <li key={`${l.line}-${i}`}>{t('subtitles.warning.line', { line: l.line, reason: t(l.reasonKey) })}</li>
          ))}
        </ul>
      )}
      <div className="tx-notice-actions">
        <button type="button" onClick={() => subtitleUi.set({ notice: null })}>
          {t('subtitles.notice.dismiss')}
        </button>
      </div>
    </div>
  );
}
