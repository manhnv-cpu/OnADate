// What the buttons and shortcuts do: dialog:* -> project:* -> projectStore. Every call returns a Result; failures are
// shown through projectUi.error, never thrown. Paths only ever come from main (dialogs, recent list, recovery list).
import type { AppError } from '@shared/ipc-contract';
import type { ProjectV1 } from '@shared/project/project-types';
import { api } from '../../api';
import { t } from '../../i18n/i18n';
import { projectStore } from '../../state/project-store';
import type { HistoryCursor } from '../../state/project-store';
import { createNewProject } from './create-new-project';
import type { NewProjectOptions } from './create-new-project';
import { needsSave } from './needs-save';
import { projectUi } from './project-ui-store';
import type { RecoveryItem } from './project-ui-store';

export function describeError(error: AppError): string {
  const specific = t(`project.error.${error.code}`);
  return specific === `project.error.${error.code}` ? t('project.error.generic') : specific;
}

/** File-name suggestion for the save panel (main adds `.beto.json`). Slashes and control characters cannot be in a name. */
export function suggestFileName(projectName: string): string {
  // eslint-disable-next-line no-control-regex
  const cleaned = projectName.replace(/[/\u0000-\u001f]/g, '-').trim().slice(0, 200);
  return cleaned === '' ? 'project' : cleaned;
}

export async function refreshRecent(): Promise<void> {
  const r = await api.invoke('recent:list', {});
  if (r.ok) projectUi.set({ recent: r.data });
}

function loaded(project: ProjectV1, path: string | null, missingAssetIds: string[]): void {
  projectStore.load(project, path);
  projectUi.set({ error: null, missingAssetIds });
}

/** Deletes the autosave of the project the user chose to discard; call only after the replacing action succeeded (M3). */
export async function commitDiscard(): Promise<void> {
  const projectId = projectUi.get().pendingDiscardId;
  projectUi.set({ pendingDiscardId: null });
  if (projectId !== null) await api.invoke('project:discardRecovery', { projectId });
}

/** The replacing action was cancelled or failed: the old project stays open and keeps its autosave. */
export function dropPendingDiscard(): void {
  projectUi.set({ pendingDiscardId: null });
}

/**
 * Before a project is replaced or the window closes: true when it is safe to go on. "Bỏ" only records which autosave to
 * delete (`pendingDiscardId`); the caller runs commitDiscard() once the replacement happened, or dropPendingDiscard().
 */
export async function guardUnsaved(): Promise<boolean> {
  const s = projectStore.getState();
  if (!s.project || !needsSave(s)) return true;
  const project = s.project;
  const decision = await projectUi.ask();
  if (decision === 'cancel') return false;
  if (decision === 'save') return saveProject();
  projectUi.set({ pendingDiscardId: project.id });
  return true;
}

export async function startNewProject(): Promise<void> {
  if (await guardUnsaved()) projectUi.set({ newDialogOpen: true });
}

export function cancelNewProject(): void {
  projectUi.set({ newDialogOpen: false });
  dropPendingDiscard();
}

export async function createProject(o: NewProjectOptions): Promise<void> {
  loaded(createNewProject(o), null, []);
  projectUi.set({ newDialogOpen: false });
  await commitDiscard();
}

export async function openProjectPath(path: string): Promise<boolean> {
  if (!(await guardUnsaved())) return false;
  const r = await api.invoke('project:open', { path });
  if (!r.ok) {
    dropPendingDiscard();
    projectUi.set({ error: describeError(r.error) });
    await refreshRecent();
    return false;
  }
  loaded(r.data.project, path, r.data.missingAssetIds);
  await commitDiscard();
  return true;
}

export async function openProjectFromDialog(): Promise<void> {
  const picked = await api.invoke('dialog:openProject', {});
  if (!picked.ok) return void projectUi.set({ error: describeError(picked.error) });
  if (picked.data.path !== null) await openProjectPath(picked.data.path);
}

/** `at` is the history position of `project`, read in the same tick as `project` (before any await). */
async function writeTo(path: string, project: ProjectV1, at: HistoryCursor): Promise<'saved' | 'denied' | 'failed'> {
  const r = await api.invoke('project:save', { path, project });
  if (r.ok) {
    // M1: only the position `at` is in the file; edits made while main was writing (or while the dialog was open) stay unsaved.
    projectStore.markSaved(path, at);
    projectUi.set({ error: null });
    return 'saved';
  }
  projectUi.set({ error: describeError(r.error) });
  return r.error.code === 'IO_PERMISSION_DENIED' ? 'denied' : 'failed';
}

export async function saveProjectAs(): Promise<boolean> {
  const project = projectStore.getState().project;
  if (!project) return false;
  const at = projectStore.getCursor();
  const picked = await api.invoke('dialog:saveProject', { suggestedName: suggestFileName(project.name) });
  if (!picked.ok) {
    projectUi.set({ error: describeError(picked.error) });
    return false;
  }
  if (picked.data.path === null) return false;
  return (await writeTo(picked.data.path, project, at)) === 'saved';
}

/** Save to the current file; a project without a file (or whose file main no longer lets us write) goes through Save As. */
export async function saveProject(): Promise<boolean> {
  const { project, path } = projectStore.getState();
  if (!project) return false;
  if (path === null) return saveProjectAs();
  const outcome = await writeTo(path, project, projectStore.getCursor());
  return outcome === 'denied' ? saveProjectAs() : outcome === 'saved';
}

export async function recoverProject(item: RecoveryItem): Promise<boolean> {
  if (!(await guardUnsaved())) return false;
  const r = await api.invoke('project:recover', { projectId: item.projectId });
  if (!r.ok) {
    dropPendingDiscard();
    projectUi.set({ error: describeError(r.error) });
    return false;
  }
  loaded(r.data.project, item.originalPath, r.data.missingAssetIds);
  // A recovered project is not on disk in this form: unsaved at every history position (R7), so undo cannot read clean.
  projectStore.markDirty();
  projectUi.set({ recovery: projectUi.get().recovery.filter((i) => i.projectId !== item.projectId) });
  await commitDiscard();
  return true;
}

export async function discardRecovery(item: RecoveryItem): Promise<void> {
  await api.invoke('project:discardRecovery', { projectId: item.projectId });
  projectUi.set({ recovery: projectUi.get().recovery.filter((i) => i.projectId !== item.projectId) });
}

export async function removeRecent(path: string): Promise<void> {
  await api.invoke('recent:remove', { path });
  await refreshRecent();
}
