// The PNGs of text overlays and subtitle cues that export:start carries (S-01 rule 3: the main process never rasterises text itself).
// One picture per item that shows in at least one frame of the export (`requiredRasterIds`, the list main checks against), drawn at the
// PRESET size by the same function as the preview, one at a time so a long subtitle file never holds hundreds of canvases at once.
// A picture that cannot be drawn rejects: the flow reports "could not start" instead of sending a request main would refuse later.
import { EXPORT_PRESETS } from '@shared/export-presets';
import type { ExportRequest } from '@shared/ipc-contract';
import type { ExportPresetId, ProjectV1, TextStyle } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { requiredRasterIds } from '@shared/text-overlay/overlay-spans';
import { canvasToPng } from '../../text-rasterizer/canvas-to-png';
import { DEFAULT_SUBTITLE_STYLE } from '../../text-rasterizer/default-styles';
import { rasterizeText } from '../../text-rasterizer/rasterize-text';

export async function collectExportRasters(project: ProjectV1, presetId: ExportPresetId, burnSubtitles: boolean): Promise<ExportRequest['rasters']> {
  const idx = buildTimelineIndex(project);
  const frame = EXPORT_PRESETS[presetId];
  const rasters: ExportRequest['rasters'] = [];
  for (const refId of requiredRasterIds(project, burnSubtitles)) {
    const overlay = idx.textById.get(refId);
    const cue = idx.cueById.get(refId);
    const text = overlay?.text ?? cue?.text;
    const style: TextStyle | undefined = overlay?.style ?? (cue ? (idx.trackById.get(cue.trackId)?.subtitleStyle ?? DEFAULT_SUBTITLE_STYLE) : undefined);
    if (text === undefined || style === undefined) throw new Error('RASTER_UNKNOWN_ITEM');
    const canvas = await rasterizeText({ text, style, frameWidth: frame.width, frameHeight: frame.height });
    if (canvas === null) throw new Error('RASTER_EMPTY');
    rasters.push({ refId, png: await canvasToPng(canvas), width: canvas.width, height: canvas.height });
  }
  return rasters;
}
