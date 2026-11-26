import { projectStore } from '../state/project-store';
import type { ToolbarAction } from './toolbar-action-types';

export const builtinToolbarActions: ToolbarAction[] = [
  { id: 'app.undo', order: 10, labelKey: 'toolbar.undo', isEnabled: (s) => s.canUndo, run: () => projectStore.undo() },
  { id: 'app.redo', order: 20, labelKey: 'toolbar.redo', isEnabled: (s) => s.canRedo, run: () => projectStore.redo() },
];
