import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import { exportFlow, startExportListener } from './export-actions';
import { ExportDialog } from './ExportDialog';
import { ExportProgress } from './ExportProgress';
import { useExportUi } from './export-ui-store';
import './export.css';

/** Status-bar entry of the export feature: listens to job events for the whole session, shows a running export when the dialog is closed. */
export function ExportPanel() {
  const t = useT();
  const open = useExportUi((s) => s.open);
  const running = useExportUi((s) => s.run.phase === 'running');
  useEffect(() => startExportListener(), []);
  return (
    <Panel titleKey="panel.export" className="export">
      {!open && running && (
        <>
          <ExportProgress />
          <button type="button" onClick={() => exportFlow.open()}>
            {t('export.reopen')}
          </button>
        </>
      )}
      {open && createPortal(<ExportDialog />, document.body)}
    </Panel>
  );
}
