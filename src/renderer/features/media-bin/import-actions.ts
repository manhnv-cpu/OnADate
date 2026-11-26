// Wiring of import-flow.ts to the real window.api and stores.
import type { MediaAsset } from '@shared/project/project-types';
import { api } from '../../api';
import { refreshDerived } from '../../state/derived-store';
import { projectStore } from '../../state/project-store';
import { createImportFlow } from './import-flow';
import { pushNotice, setBusy, trackJobs } from './media-bin-store';

const flow = createImportFlow({
  invoke: (channel, req) => api.invoke(channel, req),
  registerDropped: (files) => api.registerDroppedFiles(files),
  getProject: () => projectStore.getState().project,
  getProjectPath: () => projectStore.getState().path,
  addAssets: (assets: MediaAsset[]) =>
    projectStore.apply({
      label: 'Import media',
      run: (draft) => {
        draft.assets.push(...assets);
      },
    }),
  refreshDerived,
  trackJobs,
  notify: pushNotice,
  setBusy,
});

export const { pickAndImport, importPaths, importDropped, ensureDerivedForProject } = flow;

export async function cancelJob(jobId: string): Promise<void> {
  await api.invoke('job:cancel', { jobId });
}
