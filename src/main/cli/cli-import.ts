// beto-cli `import <file...> --project <p.beto.json> [--aspect a] [--fps 30|60]` (FR-001 AC 1). Every file goes through the app's own
// importMediaFile (same grant check, probe, fingerprint), so the asset equals what media:import makes, except its id. The project is saved with
// saveProjectFile (schema + constraints + atomic write). Missing project + --aspect = a new project (name = the project file's stem).
// Reads only the named media files and the project; writes only the project (plus the `.v<N>.bak.json` the app also writes on an old-schema save; the report names it).
import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { PROJECT_ASPECT_LIST } from '@shared/project/project-aspects';
import type { ProjectAspect } from '@shared/project/project-aspects';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { createNewProject } from '../../renderer/features/project/create-new-project';
import { PROJECT_EXTENSIONS, hasExtension, MEDIA_EXTENSIONS } from '../dialog/allowed-extensions';
import { vetMediaPaths } from '../dialog/vet-media-paths';
import { importMediaFile } from '../media/media-import-service';
import { backupPath, saveProjectFile } from '../project/project-file-service';
import { allowRead, allowWrite, canonicalPath } from '../security/path-guard';
import type { CliCommand } from './cli-args';
import { CLI_EXIT, usageResult } from './cli-output';
import type { CliResult } from './cli-output';
import { readProjectForCli } from './cli-validate';

type ImportCommand = Extract<CliCommand, { name: 'import' }>;
export interface ImportDeps {
  allowRead: (canonical: string) => string;
  allowWrite: (canonical: string) => string;
}
export interface ImportReport {
  added: string[];
  failed: { path: string; code: string; reason: string }[];
  /** Only when the project file was an older schema: the version it had. */
  migratedFrom?: number;
  /** The `<stem>.v<N>.bak.json`, named only when it exists and holds THIS file's original bytes. */
  backup?: string;
  /** `earlier`: a backup from an earlier import already sits there with other bytes; saveProjectFile keeps the first one, so this file's original is not backed up. */
  backupKept?: 'earlier';
}

const defaultDeps: ImportDeps = { allowRead, allowWrite };
const fail = (path: string, code: string, reason: string): ImportReport['failed'][number] => ({ path, code, reason });
const stemOf = (projectPath: string): string => basename(projectPath).replace(/\.beto\.json$/i, '');

/** The app's one aspect table (PROJECT_ASPECT_LIST): all of its aspects, typed, no cast. cli-import-aspects.test.ts checks each against createNewProject. */
export function parseAspect(value: string): ProjectAspect | null {
  return PROJECT_ASPECT_LIST.find((a) => a === value) ?? null;
}

/** What to tell the agent about the backup of an old-schema file. `live` = the bytes the project file had before the save (unreadable: no claim). */
function backupFields(bak: string, live: Buffer | null): Pick<ImportReport, 'backup' | 'backupKept'> {
  if (live === null || !existsSync(bak)) return {};
  return readFileSync(bak).equals(live) ? { backup: bak } : { backupKept: 'earlier' };
}

function readOrNull(path: string): Buffer | null {
  try {
    return readFileSync(path);
  } catch {
    return null;
  }
}

async function loadOrCreate(cmd: ImportCommand): Promise<{ project: ProjectV1; created: boolean; migratedFrom?: number } | CliResult> {
  const read = await readProjectForCli(cmd.project);
  if (read.ok && read.project) {
    if (cmd.aspect !== undefined) return usageResult('--aspect only applies when the project file does not exist yet');
    if (cmd.fps !== undefined) return usageResult('--fps only applies when the project file does not exist yet');
    return { project: read.project, created: false, ...(read.migratedFrom === undefined ? {} : { migratedFrom: read.migratedFrom }) };
  }
  const notFound = read.errors[0]?.code === 'PROJECT_FILE_NOT_FOUND';
  if (!notFound) {
    const first = read.errors[0];
    return { exit: read.unreadable ? CLI_EXIT.USAGE : CLI_EXIT.FAILED, out: read.unreadable ? undefined : { ok: false, errors: read.errors }, err: { code: first?.code ?? 'PROJECT_INVALID', message: first?.message ?? 'The project cannot be used' } };
  }
  if (cmd.aspect === undefined) return usageResult('the project file does not exist: pass --aspect <aspect> to create it');
  const aspect = parseAspect(cmd.aspect);
  if (aspect === null) return usageResult(`unknown --aspect ${cmd.aspect}`);
  return { project: createNewProject({ name: stemOf(cmd.project), aspect, fps: cmd.fps ?? 30 }), created: true };
}

export async function runCliImport(cmd: ImportCommand, deps: ImportDeps = defaultDeps): Promise<CliResult> {
  if (!hasExtension(cmd.project, PROJECT_EXTENSIONS)) return usageResult('the project file name must end in .beto.json');
  if (canonicalPath(cmd.project) === null) return usageResult('the project path cannot be resolved'); // the grant below would throw
  const loaded = await loadOrCreate(cmd);
  if ('exit' in loaded) return loaded;
  const target = deps.allowWrite(cmd.project); // the one file this command may write
  const report: ImportReport = { added: [], failed: [] };
  const assets: MediaAsset[] = [];
  const seen = new Set<string>(); // the same file named twice is imported once (like vetPaths does for a multi-select)
  for (const file of cmd.files) {
    const granted = vetMediaPaths([file], deps.allowRead).paths[0]; // the app's rule: regular file, allowed extension, then a read grant
    if (granted === undefined) {
      report.failed.push(hasExtension(file, MEDIA_EXTENSIONS) ? fail(file, 'MEDIA_NOT_FOUND', 'no-such-file') : fail(file, 'MEDIA_UNSUPPORTED', 'extension'));
      continue;
    }
    if (seen.has(granted)) continue;
    seen.add(granted);
    const r = await importMediaFile(granted, target);
    if (r.ok) assets.push(r.data);
    else report.failed.push(fail(file, r.error.code, typeof r.error.details?.reason === 'string' ? r.error.details.reason : r.error.message));
  }
  report.added = assets.map((a) => a.id);
  const exit = report.failed.length > 0 ? CLI_EXIT.FAILED : CLI_EXIT.OK;
  if (assets.length === 0) return { exit: CLI_EXIT.FAILED, out: report }; // nothing to save: an existing project stays byte for byte, a new one is not created
  const live = loaded.migratedFrom === undefined ? null : readOrNull(target); // the original bytes, before the save replaces them
  const saved = await saveProjectFile(target, { ...loaded.project, assets: [...loaded.project.assets, ...assets], updatedAt: new Date().toISOString() });
  if (loaded.migratedFrom !== undefined) {
    // saveProjectFile writes the backup before the atomic write and keeps an existing first backup, so report it after the save, whether or not the save worked
    Object.assign(report, { migratedFrom: loaded.migratedFrom }, backupFields(backupPath(target, loaded.migratedFrom), live));
  }
  if (!saved.ok) return { exit: CLI_EXIT.FAILED, out: report, err: { code: saved.error.code, message: saved.error.message } };
  return { exit, out: report };
}
