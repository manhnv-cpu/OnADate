// Backing store of the preview canvas: the on-screen size times the pixel ratio, never larger than the project frame, in the
// project's aspect. Assigning width/height clears the canvas, so it is touched only when the size really changes.
import type { ProjectSettings } from '@shared/project/project-types';

export function fitCanvasBacking(canvas: HTMLCanvasElement, settings: ProjectSettings, cssWidth: number, devicePixelRatio: number): boolean {
  const wanted = cssWidth > 0 ? Math.round(cssWidth * devicePixelRatio) : Math.round(settings.width / 2);
  const width = Math.max(2, Math.min(settings.width, wanted));
  const height = Math.max(2, Math.round((width * settings.height) / settings.width));
  if (canvas.width === width && canvas.height === height) return false;
  canvas.width = width;
  canvas.height = height;
  return true;
}
