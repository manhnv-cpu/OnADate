// Relink as an undoable edit (FR-003): the asset keeps its id (clips keep pointing at it), only where the file is and, when the
// user accepted a different file, what main measured about it, change. Pure functions on the draft, like the timeline commands.
import type { Draft } from 'immer';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';

export type RelinkTarget = Pick<MediaAsset, 'originalPath' | 'relativePath' | 'fingerprint' | 'probe'>;
export type RelinkUpdate = RelinkTarget & { assetId: string };

/** Several assets in ONE history step (a folder search relinks them together; one Undo takes them all back). */
export function relinkAssetsCommand(updates: RelinkUpdate[]): EditCommand {
  return {
    label: updates.length === 1 ? 'relink media' : `relink ${updates.length} media`,
    run(d: Draft<ProjectV1>): void {
      for (const u of updates) {
        const asset = d.assets.find((a) => a.id === u.assetId);
        if (!asset) throw new Error('asset not found');
        asset.originalPath = u.originalPath;
        asset.relativePath = u.relativePath;
        asset.fingerprint = u.fingerprint;
        asset.probe = u.probe;
      }
    },
  };
}

export function relinkAssetCommand(assetId: string, newAsset: RelinkTarget): EditCommand {
  return relinkAssetsCommand([{ assetId, ...newAsset }]);
}

/** Posix path of `file` relative to the folder of `projectPath` (what main stores as `relativePath`); null for an unsaved project. */
export function relativePathFrom(projectPath: string | null, file: string): string | null {
  if (projectPath === null) return null;
  const from = projectPath.split('/').filter(Boolean).slice(0, -1);
  const to = file.split('/').filter(Boolean);
  let common = 0;
  while (common < from.length && common < to.length - 1 && from[common] === to[common]) common += 1;
  return [...Array<string>(from.length - common).fill('..'), ...to.slice(common)].join('/');
}
