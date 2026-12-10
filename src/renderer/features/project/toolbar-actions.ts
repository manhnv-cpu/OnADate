import type { ToolbarAction } from '../../app/toolbar-action-types';
import { openProjectFromDialog, saveProject, saveProjectAs, startNewProject } from './project-actions';

// Group 'project': icon only below 1280 px (iconOnly 'narrow'); the shortcuts are handled by use-project-shortcuts.ts.
const actions: ToolbarAction[] = [
  { id: 'project.new', order: 1, labelKey: 'project.toolbar.new', group: 'project', icon: 'new', iconOnly: 'narrow', shortcut: '⌘N', isEnabled: () => true, run: startNewProject },
  { id: 'project.open', order: 2, labelKey: 'project.toolbar.open', group: 'project', icon: 'open', iconOnly: 'narrow', shortcut: '⌘O', isEnabled: () => true, run: openProjectFromDialog },
  { id: 'project.save', order: 3, labelKey: 'project.toolbar.save', group: 'project', icon: 'save', iconOnly: 'narrow', shortcut: '⌘S', isEnabled: (s) => s.project !== null, run: () => void saveProject() },
  { id: 'project.saveAs', order: 4, labelKey: 'project.toolbar.saveAs', group: 'project', icon: 'saveas', iconOnly: 'narrow', shortcut: '⇧⌘S', isEnabled: (s) => s.project !== null, run: () => void saveProjectAs() },
];
export default actions;
