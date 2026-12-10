import type { ToolbarAction } from '../../app/toolbar-action-types';
import { settingsUi } from './settings-ui-store';

// Group 'project', after Save as. Icon only (a gear needs no label); the name stays in aria-label and the tooltip.
const actions: ToolbarAction[] = [{ id: 'settings.open', order: 5, labelKey: 'settings.open', group: 'project', icon: 'settings', iconOnly: 'always', isEnabled: () => true, run: () => settingsUi.setOpen(true) }];
export default actions;
