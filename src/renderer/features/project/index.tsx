import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../api';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import { CloseGuardDialog } from './CloseGuardDialog';
import { NewProjectDialog } from './NewProjectDialog';
import { RecoveryPrompt } from './RecoveryPrompt';
import { StartScreen } from './StartScreen';
import { projectUi, useProjectUi } from './project-ui-store';
import { refreshRecent } from './project-actions';
import { useAutosave } from './use-autosave';
import { useCloseGuard } from './use-close-guard';
import { useProjectShortcuts } from './use-project-shortcuts';
import './project.css';
import './test-hooks';

/** Startup: offer recovery of a session that ended without a manual save, then fill the recent list. */
async function bootstrap(): Promise<void> {
  const recovery = await api.invoke('project:listRecovery', {});
  projectUi.set({ recovery: recovery.ok ? recovery.data.items : [] });
  await refreshRecent();
  projectUi.set({ ready: true });
}

export function ProjectPanel() {
  const t = useT();
  const name = useProjectStore((s) => s.project?.name ?? null);
  const dirty = useProjectStore((s) => s.dirty);
  const autosaveFailed = useProjectUi((s) => s.autosaveFailed);
  useEffect(() => void bootstrap(), []);
  useAutosave();
  useCloseGuard();
  useProjectShortcuts();
  const statusText = name === null ? '' : `${name}${dirty ? ` ${t('project.status.unsaved')}` : ''}`;
  return (
    <Panel titleKey="panel.project" className="project">
      {name !== null && (
        // the name is cut with an ellipsis (project.css) and the "unsaved" mark never is; the title shows the whole text on hover
        <span className="project-status" data-testid="project-status" title={statusText}>
          <span className="project-name">{name}</span>
          {dirty && ' '}
          {dirty && <span className="project-unsaved">{t('project.status.unsaved')}</span>}
        </span>
      )}
      {autosaveFailed && (
        <span className="project-error" title={t('project.status.autosaveFailed')}>
          {t('project.status.autosaveFailed')}
        </span>
      )}
      {createPortal(
        <>
          <StartScreen />
          <NewProjectDialog />
          <RecoveryPrompt />
          <CloseGuardDialog />
        </>,
        document.body,
      )}
    </Panel>
  );
}
