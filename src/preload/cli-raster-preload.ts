// Preload of the hidden page of `beto-cli render` (T-109): exposes two calls and nothing else (no ipcRenderer, no process, no window.api).
// The app's own preload (index.ts) is not loaded in that window, so the page cannot reach the app's IPC router.
import { contextBridge, ipcRenderer } from 'electron';
import { CLI_RASTER_CHANNEL } from '../renderer/cli-raster/cli-raster-contract';
import type { CliRasterBridge, CliRasterJob, CliRasterResult } from '../renderer/cli-raster/cli-raster-contract';

const bridge: CliRasterBridge = {
  getJob: (): Promise<CliRasterJob> => ipcRenderer.invoke(CLI_RASTER_CHANNEL.job) as Promise<CliRasterJob>,
  submit: async (result: CliRasterResult): Promise<void> => void (await ipcRenderer.invoke(CLI_RASTER_CHANNEL.result, result)),
};

contextBridge.exposeInMainWorld('betoCliRaster', bridge);
