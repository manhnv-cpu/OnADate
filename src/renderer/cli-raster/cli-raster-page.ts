// The hidden page of `beto-cli render` (T-109, ADR-005): draws the text overlays and subtitle cues of one project with the app's own
// rasterizer (collectExportRasters, the function the export dialog uses) and hands the PNGs back through the one-call preload bridge.
// A failure goes back as a status word, never as a message (the text of the project is user content).
import { collectExportRasters } from '../features/export/collect-export-rasters';
import type { CliRasterBridge } from './cli-raster-contract';

declare global {
  interface Window {
    betoCliRaster?: CliRasterBridge;
  }
}

const STATUS_WORD = /^RASTER_[A-Z_]+$/;

async function run(bridge: CliRasterBridge): Promise<void> {
  try {
    const job = await bridge.getJob();
    const rasters = await collectExportRasters(job.project, job.presetId, job.burn);
    await bridge.submit({ ok: true, rasters });
  } catch (err) {
    await bridge.submit({ ok: false, reason: err instanceof Error && STATUS_WORD.test(err.message) ? err.message : 'RASTER_FAILED' });
  }
}

if (window.betoCliRaster) void run(window.betoCliRaster); // without the bridge nobody is listening: the host's timeout reports it
