import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

// Test hooks (window.__betoTest / globalThis.__betoMainTest) exist only in builds made with BETO_TEST_HOOKS=1.
// `define` replaces the flag with a literal so the guarded code is dropped from production bundles.
const testHooks = process.env.BETO_TEST_HOOKS === '1';
const define = { __TEST_HOOKS__: JSON.stringify(testHooks) };
const alias = { '@shared': resolve('src/shared') };
// beto-cli (src/main/cli) cannot ask Electron for BETO's version when started as `electron out/main/cli.js`, so package.json's is baked in.
const { version } = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as { version: string };

// Dev server needs inline scripts (react-refresh preamble) and a websocket; production keeps the strict CSP from index.html.
const relaxCspForDevServer: Plugin = {
  name: 'beto-dev-csp',
  apply: 'serve',
  transformIndexHtml: (html) =>
    html
      .replace("script-src 'self'", "script-src 'self' 'unsafe-inline'")
      .replace("connect-src 'self'", "connect-src 'self' ws:"),
};

export default defineConfig({
  main: {
    define: { ...define, __BETO_VERSION__: JSON.stringify(version) },
    resolve: { alias },
    // Two entries share modules, so rollup makes shared chunks. Chunks beside the entries (not in out/main/chunks/) keep `__dirname` of app-protocol.ts and
    // create-main-window.ts = out/main, which is where `../renderer` and `../preload` are counted from.
    build: { rollupOptions: { input: { index: resolve('src/main/index.ts'), cli: resolve('src/main/cli/cli-main.ts') }, output: { chunkFileNames: '[name]-[hash].js' } } },
  },
  preload: {
    define,
    resolve: { alias },
    build: { rollupOptions: { input: { index: resolve('src/preload/index.ts'), 'cli-raster': resolve('src/preload/cli-raster-preload.ts') } } },
  },
  renderer: {
    root: resolve('src/renderer'),
    define,
    resolve: { alias: { ...alias, '@renderer': resolve('src/renderer') } },
    plugins: [react(), relaxCspForDevServer],
    build: { rollupOptions: { input: { index: resolve('src/renderer/index.html'), 'cli-raster': resolve('src/renderer/cli-raster/cli-raster.html') } } },
  },
});
