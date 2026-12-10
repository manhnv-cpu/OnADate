import { SettingsDialog } from './SettingsDialog';
import { settingsUi, useSettingsOpen } from './settings-ui-store';
import './settings.css';

/** Mounted once by AppShell: shows the dialog the toolbar button opens. (The saved language is applied earlier, in main.tsx.) */
export function SettingsHost() {
  const open = useSettingsOpen();
  return open ? <SettingsDialog onClose={() => settingsUi.setOpen(false)} /> : null;
}
