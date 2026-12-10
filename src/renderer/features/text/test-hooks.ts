// e2e hooks of the text feature (compiled out unless BETO_TEST_HOOKS=1). Loaded from toolbar-actions.ts (features without a panel have no index.tsx).
import type { ExportPresetId, ProjectV1, TextStyle } from '@shared/project/project-types';
import { collectExportRasters } from '../export/collect-export-rasters';
import { canvasToPng } from '../../text-rasterizer/canvas-to-png';
import { rasterizeText } from '../../text-rasterizer/rasterize-text';
import { registerTestHook } from '../../test-hooks/register-test-hooks';

function base64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** (text, style, frameWidth, frameHeight) -> { width, height, pngBase64 } | null (nothing visible). */
registerTestHook('textRasterize', async (text, style, frameWidth, frameHeight) => {
  const canvas = await rasterizeText({ text: String(text), style: style as TextStyle, frameWidth: Number(frameWidth), frameHeight: Number(frameHeight) });
  if (canvas === null) return null;
  return { width: canvas.width, height: canvas.height, pngBase64: base64(await canvasToPng(canvas)) };
});

/** (project, presetId, burnSubtitles) -> { count, bytes, ms }: the PNGs export:start would carry, and how long they took to draw. */
registerTestHook('collectExportRasters', async (project, presetId, burn) => {
  const started = performance.now();
  const rasters = await collectExportRasters(project as ProjectV1, presetId as ExportPresetId, Boolean(burn));
  return { count: rasters.length, bytes: rasters.reduce((sum, r) => sum + r.png.length, 0), ms: performance.now() - started };
});
