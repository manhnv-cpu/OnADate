// Wiring of relink-flow.ts to the real window.api and stores.
import type { MediaAsset } from '@shared/project/project-types';
import { api } from '../../api';
import { refreshDerived } from '../../state/derived-store';
import { projectStore } from '../../state/project-store';
import { trackJobs } from '../media-bin/media-bin-store';
import { markAssetsFound, projectUi } from '../project/project-ui-store';
import { createRelinkFlow } from './relink-flow';
import { relinkUi } from './relink-ui-store';

/** The relinked files get their proxy / thumbnails / waveform (cached ones cost nothing; media:ensureDerived checks the bytes). */
async function ensureDerivedFor(assets: MediaAsset[]): Promise<void> {
  const project = projectStore.getState().project;
  if (!project || assets.length === 0) return;
  const r = await api.invoke('media:ensureDerived', { assets, projectFps: project.settings.fps });
  if (r.ok) trackJobs(r.data.jobs);
  await refreshDerived(assets);
}

export const { pickFolderAndSearch, pickFileFor, acceptMismatchedFile, dismissMismatch } = createRelinkFlow({
  invoke: (channel, req) => api.invoke(channel, req),
  getProject: () => projectStore.getState().project,
  getProjectPath: () => projectStore.getState().path,
  getMissingIds: () => projectUi.get().missingAssetIds,
  apply: (cmd) => projectStore.apply(cmd),
  markFound: markAssetsFound,
  afterRelink: ensureDerivedFor,
  ui: relinkUi,
});
