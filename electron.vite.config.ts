import { resolve } from 'node:path';
import { defineConfig } from 'electron-vite';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';

// Test hooks (window.__betoTest / globalThis.__betoMainTest) exist only in builds made with BETO_TEST_HOOKS=1.
// `define` replaces the flag with a literal so the guarded code is dropped from production bundles.
const testHooks = process.env.BETO_TEST_HOOKS === '1';
const define = { __TEST_HOOKS__: JSON.stringify(testHooks) };
const alias = { '@shared': resolve('src/shared') };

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
    define,
    resolve: { alias },
    build: { rollupOptions: { input: { index: resolve('src/main/index.ts') } } },
  },
  preload: {
    define,
    resolve: { alias },
    build: { rollupOptions: { input: { index: resolve('src/preload/index.ts') } } },
  },
  renderer: {
    root: resolve('src/renderer'),
    define,
    resolve: { alias: { ...alias, '@renderer': resolve('src/renderer') } },
    plugins: [react(), relaxCspForDevServer],
    build: { rollupOptions: { input: { index: resolve('src/renderer/index.html') } } },
  },
});
