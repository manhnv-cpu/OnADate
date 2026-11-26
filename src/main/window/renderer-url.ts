// The electron-vite dev server URL. Only honoured when the app is NOT packaged: a packaged BETO launched with the variable
// set must not load (or trust over IPC) an arbitrary URL. Electron-free so unit tests can import it; see renderer-dev-url.ts.
export function resolveRendererDevUrl(isPackaged: boolean, env: Record<string, string | undefined>): string | undefined {
  if (isPackaged) return undefined;
  const url = env.ELECTRON_RENDERER_URL;
  return url ? url : undefined;
}
