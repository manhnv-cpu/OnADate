import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { ProjectV1 } from '@shared/project/project-types';
import { AppShell } from './app/AppShell';
import './app/app.css';
import { startDerivedListener } from './state/derived-store';
import { playbackStore } from './state/playback-store';
import { projectStore } from './state/project-store';
import { registerTestHook } from './test-hooks/register-test-hooks';

registerTestHook('getProjectState', () => projectStore.getState());
registerTestHook('loadProject', (project, path) => projectStore.load(project as ProjectV1, typeof path === 'string' ? path : null));
registerTestHook('getPlaybackState', () => playbackStore.getState());
startDerivedListener();

const root = document.getElementById('root');
if (!root) throw new Error('#root missing in index.html');
createRoot(root).render(
  <StrictMode>
    <AppShell />
  </StrictMode>,
);
