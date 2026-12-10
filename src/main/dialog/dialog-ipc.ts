// dialog:* channels. What comes back from a system dialog (or a Finder drop) becomes a grant in the path guard, and the
// renderer gets the canonical path back (the string later calls must use):
//  - picked media / dropped files: READ grant for that exact regular file, extension re-checked here (vet-media-paths.ts);
//    what was rejected comes back as `skipped` (contract v2);
//  - picked project: READ grant for that exact `.beto.json` file (anything else: path null, no grant);
//  - picked subtitle (contract v4): READ grant for that exact `.srt` file, same vetting as a project (anything else: path null, no grant);
//  - save project / save export: WRITE grant for that exact file only (extension forced), never for a media file;
//  - picked folder (relink search): a single-use SEARCH ROOT, not a read grant (P06 security audit S-01): main may walk it once
//    and grants only the exact files that match an asset; nothing in the folder becomes readable or importable.
import { BrowserWindow, dialog } from 'electron';
import type { OpenDialogOptions, OpenDialogReturnValue, SaveDialogOptions, SaveDialogReturnValue } from 'electron';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { registerHandler } from '../ipc/ipc-router';
import { log } from '../logging/logger';
import { allowRead, allowSearchRoot, allowWrite, isReadInput } from '../security/path-guard';
import { MEDIA_EXTENSIONS, PROJECT_EXTENSIONS, PROJECT_PANEL_FILTER_EXTENSIONS, SUBTITLE_EXTENSIONS, ensureExtension } from './allowed-extensions';
import { checkSaveTarget } from './save-target';
import { summarizeSkipped } from './summarize-skipped';
import { vetMediaPaths, vetPaths } from './vet-media-paths';

// `dialog` is read at call time (not destructured) so e2e tests can replace its methods (stubDialog).
function showOpen(options: OpenDialogOptions): Promise<OpenDialogReturnValue> {
  const win = BrowserWindow.getFocusedWindow();
  return win ? dialog.showOpenDialog(win, options) : dialog.showOpenDialog(options);
}
function showSave(options: SaveDialogOptions): Promise<SaveDialogReturnValue> {
  const win = BrowserWindow.getFocusedWindow();
  return win ? dialog.showSaveDialog(win, options) : dialog.showSaveDialog(options);
}

function logSkipped(channel: string, skipped: string[]): void {
  if (skipped.length === 0) return;
  log.warn('dialog: files skipped (extension or type not allowed)', { channel, ...summarizeSkipped(skipped) });
}

/** Save-panel result -> write grant on the exact, vetted file; a typed error when main cannot vouch for the final name. */
function grantSaveTarget(panelPath: string | undefined, ext: string, isInput: (canonical: string) => boolean): Result<{ path: string | null }> {
  if (!panelPath) return ok({ path: null });
  const target = checkSaveTarget(panelPath, ext, { isInput });
  if (target.ok) return ok({ path: allowWrite(target.path) });
  // unresolvable / extension-mismatch: the location cannot be used as given (same meaning as a permission refusal, retryable: false)
  if (target.reason === 'unresolvable' || target.reason === 'extension-mismatch') return fail('IO_PERMISSION_DENIED', 'The chosen location cannot be used', { reason: target.reason });
  const message = target.reason === 'is-input' ? 'The output file is also an input of this project' : 'A file with that name already exists';
  return fail('EXPORT_OUTPUT_EXISTS', message, { reason: target.reason });
}

export function registerDialogIpc(): void {
  registerHandler('dialog:openMedia', async () => {
    const r = await showOpen({ properties: ['openFile', 'multiSelections'], filters: [{ name: 'Media', extensions: [...MEDIA_EXTENSIONS] }] });
    const vetted = vetMediaPaths(r.canceled ? [] : r.filePaths, allowRead);
    logSkipped('dialog:openMedia', vetted.skipped);
    return ok(vetted);
  });

  registerHandler('dialog:openProject', async () => {
    const r = await showOpen({ properties: ['openFile'], filters: [{ name: 'BETO project', extensions: [...PROJECT_PANEL_FILTER_EXTENSIONS] }] });
    // The panel can only filter `json`, and a link can carry a project name: same canonical vetting as media, so only a
    // regular `.beto.json` file gets the read grant and the renderer gets the canonical path back.
    const vetted = vetPaths(r.canceled ? [] : r.filePaths.slice(0, 1), PROJECT_EXTENSIONS, allowRead);
    logSkipped('dialog:openProject', vetted.skipped);
    return ok({ path: vetted.paths[0] ?? null });
  });

  registerHandler('dialog:openSubtitle', async () => {
    const r = await showOpen({ properties: ['openFile'], filters: [{ name: 'SRT', extensions: [...SUBTITLE_EXTENSIONS] }] });
    // The panel filter is a hint: only a regular file whose canonical target ends in `.srt` gets the read grant (never a write grant).
    const vetted = vetPaths(r.canceled ? [] : r.filePaths.slice(0, 1), SUBTITLE_EXTENSIONS, allowRead);
    logSkipped('dialog:openSubtitle', vetted.skipped);
    return ok({ path: vetted.paths[0] ?? null });
  });

  registerHandler('dialog:saveProject', async ({ suggestedName }) => {
    const defaultPath = ensureExtension(suggestedName, PROJECT_EXTENSIONS[0]);
    const r = await showSave({ defaultPath, filters: [{ name: 'BETO project', extensions: [...PROJECT_PANEL_FILTER_EXTENSIONS] }] });
    // Saving back over the opened project is the normal flow, so read-granted inputs are not rejected here. A link named
    // *.beto.json that leads to an imported media file (or anything else) fails checkSaveTarget's canonical-extension rule.
    return grantSaveTarget(r.canceled ? undefined : r.filePath, PROJECT_EXTENSIONS[0], () => false);
  });

  registerHandler('dialog:saveExport', async ({ suggestedName, ext }) => {
    const r = await showSave({ defaultPath: suggestedName, filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    return grantSaveTarget(r.canceled ? undefined : r.filePath, ext, isReadInput);
  });

  registerHandler('dialog:pickFolder', async () => {
    const r = await showOpen({ properties: ['openDirectory'] });
    const chosen = r.canceled ? undefined : r.filePaths[0];
    return ok({ path: chosen ? allowSearchRoot(chosen) : null });
  });

  // Internal channel (not callable through window.api.invoke): the preload resolves File -> path and sends it here.
  registerHandler('dialog:registerDropped', async ({ paths }) => {
    const vetted = vetMediaPaths(paths, allowRead);
    logSkipped('dialog:registerDropped', vetted.skipped);
    return ok(vetted);
  });
}
