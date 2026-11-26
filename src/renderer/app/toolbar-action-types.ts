import type { ProjectState } from '../state/project-store';

/** A button contributed to the toolbar by a feature: `src/renderer/features/<name>/toolbar-actions.ts` default-exports ToolbarAction[]. */
export interface ToolbarAction {
  id: string;
  order: number;
  labelKey: string;
  isEnabled(s: ProjectState): boolean;
  run(): void | Promise<void>;
}
