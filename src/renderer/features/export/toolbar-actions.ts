import type { ToolbarAction } from '../../app/toolbar-action-types';
import { exportFlow } from './export-actions';
import { useExportUi } from './export-ui-store';

// Owner Q2: busy only while export:start is pending. A running export keeps the button clickable: it reopens the progress dialog (Cancel).
const useExportStarting = (): boolean => useExportUi((s) => s.starting);

// Group 'export': the one primary button, at the right end of the toolbar.
const actions: ToolbarAction[] = [{ id: 'export.open', order: 6, labelKey: 'export.open', group: 'export', icon: 'export', variant: 'primary', isEnabled: (s) => s.project !== null, useBusy: useExportStarting, run: () => exportFlow.open() }];
export default actions;
