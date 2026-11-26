// Wiring of export-flow.ts to the real window.api and stores.
import { api } from '../../api';
import { projectStore } from '../../state/project-store';
import { collectExportRasters } from './collect-export-rasters';
import { createExportFlow } from './export-flow';
import { exportUi } from './export-ui-store';

export const exportFlow = createExportFlow({
  invoke: (channel, req) => api.invoke(channel, req),
  getProject: () => projectStore.getState().project,
  apply: (cmd) => projectStore.apply(cmd),
  collectRasters: collectExportRasters,
  ui: exportUi,
});

/** Subscribes the flow to job events. Returns the unsubscribe function (React effect cleanup). */
export function startExportListener(): () => void {
  const offs = [
    api.on('job:progress', (payload) => exportFlow.onEvent({ name: 'job:progress', payload })),
    api.on('job:done', (payload) => exportFlow.onEvent({ name: 'job:done', payload })),
    api.on('job:failed', (payload) => exportFlow.onEvent({ name: 'job:failed', payload })),
  ];
  return () => offs.forEach((off) => off());
}
