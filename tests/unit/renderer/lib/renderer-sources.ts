// The text of every renderer source file, read with Vite's raw glob so these tests need no Node typings (tests/unit/renderer is
// compiled with browser typings only, see tsconfig.web.json). Keys are paths relative to src/renderer, e.g. 'features/about/AboutDialog.tsx'.
const PREFIX = '../../../../src/renderer/';
const raw = import.meta.glob('../../../../src/renderer/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

export const rendererSources: Record<string, string> = Object.fromEntries(
  Object.entries(raw).map(([path, text]) => [path.slice(PREFIX.length), String(text)]),
);

export function rendererSource(rel: string): string {
  const text = rendererSources[rel];
  if (text === undefined) throw new Error(`no renderer source ${rel}`);
  return text;
}
