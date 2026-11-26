// The PNGs of text overlays and subtitle cues that export:start carries (S-01 rule 3: the main process never rasterises text itself).
// P10 owns the drawing; until then a project has no text to burn in, so there is nothing to send.
import type { ExportRequest } from '@shared/ipc-contract';
import type { ExportPresetId, ProjectV1 } from '@shared/project/project-types';

export function collectExportRasters(project: ProjectV1, presetId: ExportPresetId, burnSubtitles: boolean): Promise<ExportRequest['rasters']> {
  void project;
  void presetId;
  void burnSubtitles;
  return Promise.resolve([]);
}
