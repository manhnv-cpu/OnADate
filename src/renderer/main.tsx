import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { ProjectV1 } from '@shared/project/project-types';
import { api } from './api';
import { AppShell } from './app/AppShell';
import './app/tokens.css';
import './app/app.css';
import { loadSavedLocale } from './features/settings/saved-locale';
import { getLocale, setLocale } from './i18n/i18n';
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
// Which language the first render used (e2e reads it: "no Vietnamese frame for an English user").
let firstRenderLocale: string | null = null;
registerTestHook('firstRenderLocale', () => firstRenderLocale);

/** The saved language is set before React renders anything, so the first frame is already in it. */
async function start(rootElement: HTMLElement): Promise<void> {
  setLocale(await loadSavedLocale(() => api.invoke('settings:get', {})));
  firstRenderLocale = getLocale();
  createRoot(rootElement).render(
    <StrictMode>
      <AppShell />
    </StrictMode>,
  );
}
void start(root);
