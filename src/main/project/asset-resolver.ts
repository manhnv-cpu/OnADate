// Finds each asset's file on open: `originalPath`, then `relativePath` (against the folder of the project file, for projects
// that were moved together with their media). Fingerprints and relinking are P06; this only checks "is there a media file".
// Every file that is found gets a read grant through `grant`, and only through the media vetting rule (media extension,
// regular file, canonical path): a crafted project cannot use an asset entry to make the renderer read another file type.
import { dirname, isAbsolute, resolve } from 'node:path';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { vetMediaPaths } from '../dialog/vet-media-paths';

export interface ResolvedAssets {
  assets: MediaAsset[];
  missingAssetIds: string[];
}

/** `projectPath` null = the project was never saved: only `originalPath` can match. */
export function resolveAssets(project: ProjectV1, projectPath: string | null, grant: (canonical: string) => string): ResolvedAssets {
  const folder = projectPath === null ? null : dirname(projectPath);
  const missingAssetIds: string[] = [];
  const assets = project.assets.map((asset) => {
    const direct = vetMediaPaths([asset.originalPath], grant).paths[0];
    if (direct !== undefined) return asset;
    const rel = asset.relativePath;
    const moved = folder !== null && rel !== null && rel !== '' && !isAbsolute(rel) ? vetMediaPaths([resolve(folder, rel)], grant).paths[0] : undefined;
    if (moved === undefined) {
      missingAssetIds.push(asset.id);
      return asset;
    }
    return { ...asset, originalPath: moved };
  });
  return { assets, missingAssetIds };
}
