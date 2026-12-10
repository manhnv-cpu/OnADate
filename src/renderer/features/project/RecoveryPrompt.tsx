import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { discardRecovery, recoverProject } from './project-actions';
import { projectUi, useProjectUi } from './project-ui-store';

const baseName = (p: string): string => p.slice(p.lastIndexOf('/') + 1);

/** Offered at startup when project:listRecovery has entries (a previous session ended without saving). */
export function RecoveryPrompt() {
  const t = useT();
  const items = useProjectUi((s) => s.recovery);
  const ref = useModalFocus<HTMLElement>();
  if (items.length === 0) return null;
  return (
    <div className="project-overlay project-overlay-top">
      <section ref={ref} className="project-dialog" role="alertdialog" aria-modal="true" aria-labelledby="project-recovery-title">
        <h2 id="project-recovery-title">{t('project.recovery.title')}</h2>
        <p>{t('project.recovery.body')}</p>
        <ul className="project-recovery-list">
          {items.map((item) => (
            <li key={item.projectId}>
              <span>{item.originalPath ? baseName(item.originalPath) : t('project.recovery.unsaved')}</span>
              <span className="muted">{new Date(item.savedAt).toLocaleString()}</span>
              <button type="button" onClick={() => void recoverProject(item)}>
                {t('project.recovery.restore')}
              </button>
              <button type="button" onClick={() => void discardRecovery(item)}>
                {t('project.recovery.discard')}
              </button>
            </li>
          ))}
        </ul>
        <div className="project-dialog-actions">
          <button type="button" onClick={() => projectUi.set({ recovery: [] })}>
            {t('project.recovery.later')}
          </button>
        </div>
      </section>
    </div>
  );
}
