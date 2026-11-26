import type { ToolbarAction } from '../../app/toolbar-action-types';
import { openProjectFromDialog, saveProject, saveProjectAs, startNewProject } from './project-actions';

// Orders 1-4 put the project buttons before Undo/Redo (10, 20).
const actions: ToolbarAction[] = [
  { id: 'project.new', order: 1, labelKey: 'project.toolbar.new', isEnabled: () => true, run: startNewProject },
  { id: 'project.open', order: 2, labelKey: 'project.toolbar.open', isEnabled: () => true, run: openProjectFromDialog },
  { id: 'project.save', order: 3, labelKey: 'project.toolbar.save', isEnabled: (s) => s.project !== null, run: () => void saveProject() },
  { id: 'project.saveAs', order: 4, labelKey: 'project.toolbar.saveAs', isEnabled: (s) => s.project !== null, run: () => void saveProjectAs() },
];
export default actions;
