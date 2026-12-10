import type { ToolbarAction } from '../../app/toolbar-action-types';
import { pickAndImport } from './import-actions';

// Group 'insert'.
const actions: ToolbarAction[] = [{ id: 'media.import', order: 5, labelKey: 'mediaBin.import', group: 'insert', icon: 'import', isEnabled: (s) => s.project !== null, run: pickAndImport }];
export default actions;
