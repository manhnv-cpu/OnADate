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
  const error = useProjectUi((s) => s.error);
  const autosaveFailed = useProjectUi((s) => s.autosaveFailed);
  useEffect(() => void bootstrap(), []);
  useAutosave();
  useCloseGuard();
  useProjectShortcuts();
  return (
    <Panel titleKey="panel.project" className="project">
      {name !== null && (
        <span className="project-status" data-testid="project-status">
          {name}
          {dirty ? ` — ${t('project.status.unsaved')}` : ''}
        </span>
      )}
      {error !== null && (
        <span className="project-error" role="alert">
          {error}
        </span>
      )}
      {autosaveFailed && <span className="project-error">{t('project.status.autosaveFailed')}</span>}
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
