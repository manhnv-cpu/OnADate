import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { useProjectUi } from './project-ui-store';

/** The "Lưu / Bỏ / Huỷ" question asked by guardUnsaved (before closing the window or replacing the project). */
export function CloseGuardDialog() {
  const t = useT();
  const answer = useProjectUi((s) => s.decision);
  const ref = useModalFocus<HTMLElement>();
  if (!answer) return null;
  return (
    <div className="project-overlay project-overlay-top">
      <section ref={ref} className="project-dialog" role="alertdialog" aria-modal="true" aria-labelledby="project-close-title">
        <h2 id="project-close-title">{t('project.close.title')}</h2>
        <p>{t('project.close.body')}</p>
        <div className="project-dialog-actions">
          <button type="button" onClick={() => answer('cancel')}>
            {t('project.cancel')}
          </button>
          <button type="button" onClick={() => answer('discard')}>
            {t('project.close.discard')}
          </button>
          <button type="button" autoFocus onClick={() => answer('save')}>
            {t('project.close.save')}
          </button>
        </div>
      </section>
    </div>
  );
}
