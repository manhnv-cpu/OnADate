// Edits the effects inspector triggers. Each one is a single store command; a refused one leaves the project untouched and shows a
// short notice in the timeline's notice area (where every feature's refusals show, as in text-actions.ts). Logic only.
import { projectStore } from '../../state/project-store';
import type { EditCommand } from '../../state/project-store';
import { timelineUi } from '../timeline/timeline-ui-store';

export function applyEffectEdit(cmd: EditCommand): boolean {
  const result = projectStore.apply(cmd);
  if (!result.ok) {
    timelineUi.set({ notice: { key: 'effects.notice.rejected' } });
    return false;
  }
  if (timelineUi.get().notice) timelineUi.set({ notice: null });
  return true;
}
