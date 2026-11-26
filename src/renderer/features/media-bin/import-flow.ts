// What the Import button, a Finder drop and "project opened" do. Dependencies are injected so the flow is unit tested
// without a window; import-actions.ts wires the real api and stores.
import type { ErrorCode, IpcChannels, Result, WindowApi } from '@shared/ipc-contract';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { baseName } from './media-bin-model';
import type { Notice } from './media-bin-model';

export type { Notice };
type JobRefs = IpcChannels['media:import']['res']['jobs'];
export interface FlowDeps {
  invoke: WindowApi['invoke'];
  registerDropped: WindowApi['registerDroppedFiles'];
  getProject(): ProjectV1 | null;
  getProjectPath(): string | null;
  addAssets(assets: MediaAsset[]): Result<void>;
  refreshDerived(assets: MediaAsset[]): Promise<void>;
  trackJobs(jobs: JobRefs): void;
  notify(n: Notice): void;
  setBusy(busy: boolean): void;
}

export function createImportFlow(d: FlowDeps) {
  const errorNotice = (code: ErrorCode): Notice => ({ kind: 'error', code });

  async function importPaths(paths: string[]): Promise<void> {
    const project = d.getProject();
    if (!project) return d.notify({ kind: 'no-project' });
    if (paths.length === 0) return;
    d.setBusy(true);
    try {
      const projectPath = d.getProjectPath();
      const r = await d.invoke('media:import', { paths, projectFps: project.settings.fps, ...(projectPath ? { projectPath } : {}) });
      if (!r.ok) return d.notify(errorNotice(r.error.code));
      for (const f of r.data.failed) {
        const reason = f.error.details?.reason;
        d.notify({ kind: 'import-failed', name: baseName(f.path), code: f.error.code, ...(typeof reason === 'string' ? { reason } : {}) });
      }
      if (r.data.assets.length === 0) return;
      const added = d.addAssets(r.data.assets);
      if (!added.ok) return d.notify(errorNotice(added.error.code));
      d.trackJobs(r.data.jobs);
      await d.refreshDerived(r.data.assets);
    } finally {
      d.setBusy(false);
    }
  }

  async function pickAndImport(): Promise<void> {
    if (!d.getProject()) return d.notify({ kind: 'no-project' });
    const picked = await d.invoke('dialog:openMedia', { multi: true });
    if (!picked.ok) return d.notify(errorNotice(picked.error.code));
    if (picked.data.skipped.length > 0) d.notify({ kind: 'skipped', count: picked.data.skipped.length });
    await importPaths(picked.data.paths);
  }

  async function importDropped(files: File[]): Promise<void> {
    if (!d.getProject()) return d.notify({ kind: 'no-project' });
    const registered = await d.registerDropped(files);
    if (!registered.ok) return d.notify(errorNotice(registered.error.code));
    if (registered.data.skipped.length > 0) d.notify({ kind: 'skipped', count: registered.data.skipped.length });
    await importPaths(registered.data.paths);
  }

  /** On project open (and after a cache clear): cached files cost nothing, missing ones get jobs (AC-010). */
  async function ensureDerivedForProject(): Promise<void> {
    const project = d.getProject();
    if (!project || project.assets.length === 0) return;
    const r = await d.invoke('media:ensureDerived', { assets: project.assets, projectFps: project.settings.fps });
    if (r.ok) d.trackJobs(r.data.jobs);
    await d.refreshDerived(project.assets);
  }

  return { pickAndImport, importPaths, importDropped, ensureDerivedForProject };
}
