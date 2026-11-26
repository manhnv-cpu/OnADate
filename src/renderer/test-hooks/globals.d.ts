// Replaced by a literal in electron.vite.config.ts: true only for builds made with BETO_TEST_HOOKS=1.
declare const __TEST_HOOKS__: boolean;

interface Window {
  /** Test hooks, present only in test builds (see register-test-hooks.ts). */
  __betoTest?: Record<string, (...args: unknown[]) => unknown>;
}
