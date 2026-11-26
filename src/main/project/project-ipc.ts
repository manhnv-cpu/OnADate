// project:* channels. The logic is in project-commands.ts (Electron-free, unit tested); this file only binds it to the
// IPC router and to the process-wide path guard. IPC contract v2 has no project-close channel: the previous project's
// grants end when the next project opens/recovers (project-commands.ts) or when the window closes (create-main-window.ts).
import { registerHandler } from '../ipc/ipc-router';
import { appPaths } from '../paths/app-paths';
import { allowRead, allowWrite, clearGrants, isReadInput, resolveAllowed } from '../security/path-guard';
import { configureRecent } from '../settings/recent-projects';
import { createProjectCommands } from './project-commands';

export function registerProjectIpc(): void {
  const paths = appPaths();
  const commands = createProjectCommands({
    guard: { allowRead, allowWrite, isReadInput, resolveAllowed, clearGrants },
    autosaveDir: paths.autosave,
    recent: configureRecent(paths.userData),
  });
  registerHandler('project:open', (req) => commands.open(req));
  registerHandler('project:save', (req) => commands.save(req));
  registerHandler('project:autosave', (req) => commands.autosave(req));
  registerHandler('project:listRecovery', () => commands.listRecovery());
  registerHandler('project:recover', (req) => commands.recover(req));
  registerHandler('project:discardRecovery', (req) => commands.discardRecovery(req));
}
