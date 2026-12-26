// What the hidden page of `beto-cli render` and the CLI's main process say to each other (T-109). Two invoke channels outside the app's IPC
// router (IPC_CONTRACT is unchanged): the page asks for its job once, then hands back the pictures or a reason. Types and names only, so the
// preload, the page and cli-raster-host.ts share one definition.
import type { ExportRequest } from '@shared/ipc-contract';
import type { ExportPresetId, ProjectV1 } from '@shared/project/project-types';

export const CLI_RASTER_CHANNEL = { job: 'cli-raster:job', result: 'cli-raster:result' } as const;
/** The page the hidden window loads (path under app://beto). */
export const CLI_RASTER_PAGE_PATH = '/cli-raster/cli-raster.html';

export interface CliRasterJob {
  project: ProjectV1;
  presetId: ExportPresetId;
  burn: boolean;
}
export type CliRasterResult = { ok: true; rasters: ExportRequest['rasters'] } | { ok: false; reason: string };

/** `window.betoCliRaster`, exposed by src/preload/cli-raster-preload.ts. */
export interface CliRasterBridge {
  getJob(): Promise<CliRasterJob>;
  submit(result: CliRasterResult): Promise<void>;
}
