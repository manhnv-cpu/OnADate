import { app } from 'electron';
import { resolveRendererDevUrl } from './renderer-url';

/** The one place that reads ELECTRON_RENDERER_URL: used by the window loader and by the trusted-origin check. */
export function rendererDevUrl(): string | undefined {
  return resolveRendererDevUrl(app.isPackaged, process.env);
}
