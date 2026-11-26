// media:relinkCheck and media:relinkSearch. relinkCheck takes a file the renderer holds an exact read grant for (dialog:openMedia, or
// a file a search matched); relinkSearch takes the folder dialog:pickFolder just registered as a single-use search root. The
// services re-check both, so the renderer cannot point them at an arbitrary location.
import { registerHandler } from '../ipc/ipc-router';
import { checkRelinkCandidate, searchRelinkFolder } from './relink-service';

export function registerRelinkIpc(): void {
  registerHandler('media:relinkCheck', ({ asset, candidatePath }) => checkRelinkCandidate(asset, candidatePath));
  registerHandler('media:relinkSearch', ({ folder, assets }) => searchRelinkFolder(folder, assets));
}
