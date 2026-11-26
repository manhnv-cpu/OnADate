// The logic behind the project:* channels, free of Electron so it is unit-tested with a private path guard.
// Trust rules (phase 03 Security Considerations):
//  - every file path is resolved through the guard (`resolveAllowed`) and ONLY the returned canonical path is used;
//  - `.beto.json` only (PROJECT_EXTENSIONS); a recent-list path is trusted only because main stored it (RecentLike.has);
//  - project:open grants WRITE on the validated project file (M9: the dialog only gave read) after dropping the grants of
//    the previous project; a file that fails validation gets no write grant and no recent entry;
//  - media found for a project is granted through the media vetting rule (asset-resolver.ts);
//  - the renderer never names a temp file or an autosave path: both are derived here.
import { lstatSync } from 'node:fs';
import { fail, ok } from '@shared/app-error';
import type { IpcChannels, Result } from '@shared/ipc-contract';
import { hasExtension, PROJECT_EXTENSIONS } from '../dialog/allowed-extensions';
import { log } from '../logging/logger';
import { canonicalPath } from '../security/path-guard';
import type { createPathGuard } from '../security/path-guard';
import { discardAutosave, listRecovery, readAutosave, writeAutosave } from './autosave-service';
import { errnoCode } from './io-errors';
import { openProjectFile, saveProjectFile } from './project-file-service';

type Guard = Pick<ReturnType<typeof createPathGuard>, 'allowRead' | 'allowWrite' | 'isReadInput' | 'resolveAllowed' | 'clearGrants'>;
export interface RecentLike {
  add(path: string, name: string): Promise<void>;
  /** True when `canonicalPath` is in the list main persisted itself. */
  has(canonicalPath: string): Promise<boolean>;
}
export interface ProjectCommandDeps {
  guard: Guard;
  autosaveDir: string;
  recent: RecentLike;
  /** Test seam: the function that writes an autosave record (default: autosave-service writeAutosave). */
  autosaveWriter?: typeof writeAutosave;
}
type Res<C extends keyof IpcChannels> = Promise<Result<IpcChannels[C]['res']>>;

const denied = (reason: string): Result<never> => fail('IO_PERMISSION_DENIED', 'The project file cannot be used', { reason });

export function createProjectCommands(deps: ProjectCommandDeps) {
  const { guard, autosaveDir, recent } = deps;
  const writeRecord = deps.autosaveWriter ?? writeAutosave;

  const remember = async (path: string, name: string): Promise<void> => {
    try {
      await recent.add(path, name);
    } catch (err) {
      log.warn('recent list not updated', { reason: errnoCode(err) }); // S-03: errno only, an error message carries the path; never fail an open/save for the convenience list
    }
  };

  /**
   * Canonical read-authorised project path: an exact grant for this file (picked in a dialog, or write-granted), else a project
   * path main itself stored in the recent list. S-01: a grant derived from a picked FOLDER (relink search) is not enough, or a
   * project file the user never chose would gain a write grant and a recent entry.
   */
  async function authorizeRead(path: string): Promise<string | null> {
    const granted = guard.resolveAllowed(path, 'read');
    if (granted !== null && (guard.isReadInput(granted) || guard.resolveAllowed(granted, 'write') !== null)) return granted;
    const canonical = canonicalPath(path);
    if (canonical === null || !hasExtension(canonical, PROJECT_EXTENSIONS)) return null; // L1: vet before any grant
    return (await recent.has(canonical)) ? guard.allowRead(canonical) : null;
  }

  /**
   * Drops the previous project's grants, then grants this project's media. The project file's own grants are the caller's.
   * Policy (H1 route 2, accepted for the MVP): a project file the user owns may name media paths; they are granted only when
   * they pass the media vetting rule (media extension, regular file). A compromised renderer that saves a forged project and
   * reopens it can therefore probe media-extension files; autosave records are stricter (main-stamped `grantedMedia`).
   */
  function switchProject(mediaPaths: string[]): void {
    guard.clearGrants();
    for (const p of mediaPaths) guard.allowRead(p);
  }

  /** Autosave and manual save of one project must not interleave (M2): a stale autosave could reappear after a save. */
  const tails = new Map<string, Promise<unknown>>();
  function serialFor<T>(projectId: string, task: () => Promise<T>): Promise<T> {
    const run = (tails.get(projectId) ?? Promise.resolve()).then(task, task);
    const tail = run.catch(() => undefined);
    tails.set(projectId, tail);
    void tail.then(() => void (tails.get(projectId) === tail && tails.delete(projectId)));
    return run;
  }

  /** L5: every failure leaves one log line with the channel, the code and the errno, never a path or file content. */
  async function traced<T>(channel: string, run: () => Promise<Result<T>>): Promise<Result<T>> {
    const result = await run();
    if (!result.ok) {
      const reason = result.error.details?.reason;
      log.warn('project io failed', { channel, code: result.error.code, ...(typeof reason === 'string' ? { reason } : {}) });
    }
    return result;
  }

  const savedAfter = (path: string, autosavedAt: string): boolean => {
    try {
      return lstatSync(path).mtimeMs > Date.parse(autosavedAt);
    } catch {
      return false;
    }
  };

  return {
    open: ({ path }: IpcChannels['project:open']['req']): Res<'project:open'> =>
      traced('project:open', async () => {
        const canonical = await authorizeRead(path);
        if (canonical === null) return denied('not-granted');
        if (!hasExtension(canonical, PROJECT_EXTENSIONS)) return denied('extension');
        const found: string[] = [];
        const opened = await openProjectFile(canonical, { grant: (c) => (found.push(c), c) });
        if (!opened.ok) return opened;
        switchProject(found);
        guard.allowWrite(canonical); // M9
        await remember(canonical, opened.data.project.name);
        return ok(opened.data);
      }),

    save: ({ path, project }: IpcChannels['project:save']['req']): Res<'project:save'> =>
      traced('project:save', () =>
        serialFor(project.id, async () => {
          const canonical = guard.resolveAllowed(path, 'write');
          if (canonical === null) return denied('not-granted');
          if (!hasExtension(canonical, PROJECT_EXTENSIONS)) return denied('extension');
          const saved = await saveProjectFile(canonical, project);
          if (!saved.ok) return saved;
          await discardAutosave(autosaveDir, project.id).catch((err: unknown) => log.warn('autosave not removed after save', { reason: errnoCode(err) }));
          await remember(canonical, project.name);
          return saved;
        }),
      ),

    autosave: ({ project, originalPath }: IpcChannels['project:autosave']['req']): Res<'project:autosave'> =>
      traced('project:autosave', () =>
        serialFor(project.id, async () => {
          const granted = originalPath === null ? null : guard.resolveAllowed(originalPath, 'write');
          // H1: record which media main has really granted; the asset paths inside `project` are only renderer-supplied text.
          // S-05/R5: only EXACT file grants (isReadInput) are stamped. A path readable merely because the user picked a folder
          // (relink search) is not: it would otherwise be re-granted by recovery with no pick of that file.
          const media = project.assets
            .map((a) => guard.resolveAllowed(a.originalPath, 'read'))
            .filter((p): p is string => p !== null && guard.isReadInput(p));
          return writeRecord(autosaveDir, project, granted, [...new Set(media)]);
        }),
      ),

    async listRecovery(): Res<'project:listRecovery'> {
      return ok({ items: await listRecovery(autosaveDir) });
    },

    recover: ({ projectId }: IpcChannels['project:recover']['req']): Res<'project:recover'> =>
      traced('project:recover', async () => {
        const found: string[] = [];
        const recovered = await readAutosave(autosaveDir, projectId, { grant: (c) => (found.push(c), c) });
        if (!recovered.ok) return recovered;
        switchProject(found);
        // Ctrl+S on a recovered project may overwrite its original file only if main knows that file (recent list) and the
        // file was not saved after this autosave (M2: never replace newer saved work with an older autosave).
        const original = recovered.data.originalPath === null ? null : canonicalPath(recovered.data.originalPath);
        if (original !== null && hasExtension(original, PROJECT_EXTENSIONS) && (await recent.has(original)) && !savedAfter(original, recovered.data.savedAt)) {
          guard.allowWrite(original);
        }
        return ok({ project: recovered.data.project, missingAssetIds: recovered.data.missingAssetIds });
      }),

    discardRecovery: ({ projectId }: IpcChannels['project:discardRecovery']['req']): Res<'project:discardRecovery'> =>
      traced('project:discardRecovery', () =>
        serialFor(projectId, async () => {
          await discardAutosave(autosaveDir, projectId);
          return ok({});
        }),
      ),
  };
}

export type ProjectCommands = ReturnType<typeof createProjectCommands>;
