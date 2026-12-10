import type { ToolbarAction } from '../../app/toolbar-action-types';
import { addTextAtPlayhead } from './text-actions';
import './test-hooks';

// Group 'insert', after "Nhập media" (order 5).
const actions: ToolbarAction[] = [{ id: 'text.add', order: 60, labelKey: 'text.add', group: 'insert', icon: 'text', isEnabled: (s) => s.project !== null, run: () => void addTextAtPlayhead() }];
export default actions;
