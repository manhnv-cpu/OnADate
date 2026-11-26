import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Panel } from '../../app/Panel';
import { useT } from '../../i18n/i18n';
import { useProjectUi } from '../project/project-ui-store';
import { RelinkDialog } from './RelinkDialog';
import './relink.css';

/**
 * Status-bar entry of the relink feature. The dialog opens by itself when a project is opened with missing media (AC-005) and
 * stays closed after "Để sau" until the list of missing assets changes (another project, or a partial relink: a new array, so
 * `dismissed !== missing`); the status-bar button reopens it.
 */
export function RelinkPanel() {
  const t = useT();
  const missing = useProjectUi((s) => s.missingAssetIds);
  const [dismissed, setDismissed] = useState<string[] | null>(null);
  const open = missing.length > 0 && dismissed !== missing;
  return (
    <Panel titleKey="panel.relink" className="relink">
      {missing.length > 0 && !open && (
        <button type="button" onClick={() => setDismissed(null)}>
          {t('relink.reopen', { count: missing.length })}
        </button>
      )}
      {open && createPortal(<RelinkDialog onLater={() => setDismissed(missing)} />, document.body)}
    </Panel>
  );
}
