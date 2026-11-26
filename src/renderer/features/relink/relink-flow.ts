// What the relink dialog's buttons do. Dependencies are injected (like media-bin/import-flow.ts) so the flow is tested with a fake
// window.api and the real project store; relink-actions.ts wires the real ones. Nothing here relinks without the user's click:
// a file whose fingerprint differs waits in `ui.mismatch` until acceptMismatchedFile (the second confirmation, AC-006).
import type { ErrorCode, WindowApi, Result } from '@shared/ipc-contract';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';
import { relativePathFrom, relinkAssetsCommand } from './relink-commands';
import type { RelinkUpdate } from './relink-commands';
import type { RelinkUi } from './relink-ui-store';

export interface RelinkFlowDeps {
  invoke: WindowApi['invoke'];
  getProject(): ProjectV1 | null;
  getProjectPath(): string | null;
  /** Ids the last project:open reported as missing and that are not relinked yet. */
  getMissingIds(): string[];
  apply(cmd: EditCommand): Result<void>;
  markFound(ids: string[]): void;
  /** media:ensureDerived for the relinked assets (+ progress tracking). Must not throw. */
  afterRelink(assets: MediaAsset[]): Promise<void>;
  ui: Pick<RelinkUi, 'get' | 'set'>;
}

export function createRelinkFlow(d: RelinkFlowDeps) {
  const { ui } = d;
  const fail = (code: ErrorCode): void => ui.set({ notice: { kind: 'error', code } });
  const withoutMismatch = (ids: Set<string>): Record<string, string> => Object.fromEntries(Object.entries(ui.get().mismatch).filter(([k]) => !ids.has(k)));

  async function applyRelinks(updates: RelinkUpdate[]): Promise<boolean> {
    const applied = d.apply(relinkAssetsCommand(updates));
    if (!applied.ok) return fail(applied.error.code), false;
    const ids = new Set(updates.map((u) => u.assetId));
    d.markFound([...ids]);
    ui.set({ mismatch: withoutMismatch(ids) });
    await d.afterRelink((d.getProject()?.assets ?? []).filter((a) => ids.has(a.id)));
    return true;
  }

  /** "Tìm trong thư mục": the user picks a folder, main matches every missing asset by fingerprint, matches are relinked at once. */
  async function pickFolderAndSearch(): Promise<void> {
    const project = d.getProject();
    const missingIds = new Set(d.getMissingIds());
    const missing = (project?.assets ?? []).filter((a) => missingIds.has(a.id));
    if (!project || missing.length === 0) return;
    const picked = await d.invoke('dialog:pickFolder', {});
    if (!picked.ok) return fail(picked.error.code);
    if (picked.data.path === null) return;
    ui.set({ busy: true, notice: null, unresolved: [] });
    try {
      const found = await d.invoke('media:relinkSearch', { folder: picked.data.path, assets: missing });
      if (!found.ok) return fail(found.error.code);
      const projectPath = d.getProjectPath();
      const updates: RelinkUpdate[] = [];
      for (const m of found.data.matches) {
        const asset = missing.find((a) => a.id === m.assetId);
        if (asset) updates.push({ assetId: asset.id, originalPath: m.path, relativePath: relativePathFrom(projectPath, m.path), fingerprint: asset.fingerprint, probe: asset.probe });
      }
      if (updates.length > 0 && !(await applyRelinks(updates))) return;
      ui.set({ unresolved: found.data.unresolved, notice: { kind: 'folder-result', found: updates.length, unresolved: found.data.unresolved.length } });
    } finally {
      ui.set({ busy: false });
    }
  }

  /** "Chọn file": a matching file relinks; a different one is only remembered and warned about. */
  async function pickFileFor(assetId: string): Promise<void> {
    const picked = await d.invoke('dialog:openMedia', { multi: true });
    if (!picked.ok) return fail(picked.error.code);
    const candidatePath = picked.data.paths[0];
    const asset = d.getProject()?.assets.find((a) => a.id === assetId);
    if (candidatePath === undefined || !asset) return;
    ui.set({ busy: true, notice: null });
    try {
      const checked = await d.invoke('media:relinkCheck', { asset, candidatePath });
      if (checked.ok) {
        await applyRelinks([{ assetId, originalPath: candidatePath, relativePath: relativePathFrom(d.getProjectPath(), candidatePath), fingerprint: checked.data.candidateFingerprint, probe: asset.probe }]);
      } else if (checked.error.code === 'FINGERPRINT_MISMATCH') {
        ui.set({ mismatch: { ...ui.get().mismatch, [assetId]: candidatePath } });
      } else {
        fail(checked.error.code);
      }
    } finally {
      ui.set({ busy: false });
    }
  }

  /** "Vẫn dùng file này" (the second confirmation): main measures the file (media:import), the asset takes its identity, keeping its id. */
  async function acceptMismatchedFile(assetId: string): Promise<void> {
    const candidatePath = ui.get().mismatch[assetId];
    const project = d.getProject();
    if (candidatePath === undefined || !project) return;
    ui.set({ busy: true, notice: null });
    try {
      const projectPath = d.getProjectPath();
      const imported = await d.invoke('media:import', { paths: [candidatePath], projectFps: project.settings.fps, ...(projectPath ? { projectPath } : {}) });
      if (!imported.ok) return fail(imported.error.code);
      const measured = imported.data.assets[0];
      if (!measured) return fail(imported.data.failed[0]?.error.code ?? 'MEDIA_NOT_FOUND');
      await applyRelinks([{ assetId, originalPath: measured.originalPath, relativePath: measured.relativePath, fingerprint: measured.fingerprint, probe: measured.probe }]);
    } finally {
      ui.set({ busy: false });
    }
  }

  /** "Huỷ" on a mismatch warning: forget the picked file. */
  function dismissMismatch(assetId: string): void {
    ui.set({ mismatch: withoutMismatch(new Set([assetId])) });
  }

  return { pickFolderAndSearch, pickFileFor, acceptMismatchedFile, dismissMismatch };
}
