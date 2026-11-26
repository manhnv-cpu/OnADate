import type { ToolbarAction } from '../../app/toolbar-action-types';
import { exportFlow } from './export-actions';

// Order 6: after "Nhập media" (5), before Undo/Redo (10, 20).
const actions: ToolbarAction[] = [{ id: 'export.open', order: 6, labelKey: 'export.open', isEnabled: (s) => s.project !== null, run: () => exportFlow.open() }];
export default actions;
