import { useEffect } from 'react';
import { useT } from '../../i18n/i18n';
import { useModalFocus } from '../../lib/use-modal-focus';
import { useProjectStore } from '../../state/project-store';
import { RecentList } from './RecentList';
import { openProjectFromDialog, refreshRecent, startNewProject } from './project-actions';
import { useProjectUi } from './project-ui-store';

/** Shown while no project is open (and after the startup lookups finished, so it never flashes under a recovery prompt). */
export function StartScreen() {
  const t = useT();
  const hasProject = useProjectStore((s) => s.project !== null);
  const ready = useProjectUi((s) => s.ready);
  const ref = useModalFocus<HTMLElement>();
  useEffect(() => {
    if (!hasProject) void refreshRecent();
  }, [hasProject]);
  if (hasProject || !ready) return null;
  return (
    <div className="project-overlay">
      <section ref={ref} className="project-start" role="dialog" aria-modal="true" aria-label={t('project.start.title')}>
        <h1>{t('app.title')}</h1>
        <div className="project-start-actions">
          <button type="button" onClick={() => void startNewProject()}>
            {t('project.toolbar.new')}
          </button>
          <button type="button" onClick={() => void openProjectFromDialog()}>
            {t('project.toolbar.open')}
          </button>
        </div>
        <h2>{t('project.recent.title')}</h2>
        <RecentList />
      </section>
    </div>
  );
}
