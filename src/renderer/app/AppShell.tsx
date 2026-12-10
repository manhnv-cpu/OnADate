import { AboutPanel } from '../features/about';
import { ExportPanel } from '../features/export';
import { InspectorPanel } from '../features/inspector/InspectorPanel';
import { MediaBinPanel } from '../features/media-bin';
import { ErrorToast } from '../features/notifications';
import { PreviewPanel } from '../features/preview';
import { ProjectPanel } from '../features/project';
import { RelinkPanel } from '../features/relink';
import { SettingsHost } from '../features/settings';
import { TimelinePanel } from '../features/timeline';
import { Toolbar } from './Toolbar';

export function AppShell() {
  return (
    <div className="app-shell">
      <Toolbar />
      <main className="workspace">
        <MediaBinPanel />
        <PreviewPanel />
        <InspectorPanel />
        <TimelinePanel />
      </main>
      <footer className="statusbar">
        <ProjectPanel />
        <ExportPanel />
        <RelinkPanel />
        <AboutPanel />
      </footer>
      <SettingsHost />
      <ErrorToast />
    </div>
  );
}
