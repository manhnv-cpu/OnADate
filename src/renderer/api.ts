import type { WindowApi } from '@shared/ipc-contract';

declare global {
  interface Window {
    /** Exposed by src/preload/index.ts. */
    api: WindowApi;
  }
}

export const api: WindowApi = window.api;
