import type { WindowApi } from '@shared/ipc-contract';

type TestHooks = Record<string, (...args: unknown[]) => unknown>;

// Types for page.evaluate / app.evaluate callbacks (the renderer's own declaration of window.api lives in src/renderer/api.ts).
declare global {
  interface Window {
    api: WindowApi;
    __betoTest?: TestHooks;
  }
  // main-process test hooks (src/main/test-hooks/main-test-hooks.ts), read inside app.evaluate
  var __betoMainTest: TestHooks | undefined;
  // options passed to a stubbed dialog method, filled by recordDialog in the project-dialog e2e spec
  var __betoDialogCalls: Record<string, unknown[]> | undefined;
  namespace Electron {
    interface WebContents {
      /** Real but missing from Electron's typings. */
      getLastWebPreferences(): WebPreferences;
    }
  }
}
