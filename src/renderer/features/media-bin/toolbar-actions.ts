import type { ToolbarAction } from '../../app/toolbar-action-types';
import { pickAndImport } from './import-actions';

// Order 5: after the project buttons (1-4), before Undo/Redo (10, 20).
const actions: ToolbarAction[] = [{ id: 'media.import', order: 5, labelKey: 'mediaBin.import', isEnabled: (s) => s.project !== null, run: pickAndImport }];
export default actions;
