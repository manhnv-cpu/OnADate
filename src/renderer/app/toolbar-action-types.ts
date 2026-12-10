import type { ProjectState } from '../state/project-store';
import type { IconName } from './icons';

/** The toolbar's groups, left to right (the order `groupToolbarActions` returns). */
export type ToolbarGroup = 'project' | 'edit' | 'insert' | 'srt' | 'export';

/**
 * A button contributed by a feature: `src/renderer/features/<name>/toolbar-actions.ts` default-exports ToolbarAction[].
 * `placement: 'timeline'` puts it on the timeline's control bar instead of the toolbar.
 */
export interface ToolbarAction {
  id: string;
  order: number;
  labelKey: string;
  group: ToolbarGroup;
  icon: IconName;
  /** 'primary' = the one accent button (`.btn-pri`); default 'ghost'. */
  variant?: 'ghost' | 'primary';
  /** Default 'toolbar'. */
  placement?: 'toolbar' | 'timeline';
  /** 'always' = icon only; 'narrow' = icon only below 1280 px (the label is hidden by CSS, the accessible name stays). */
  iconOnly?: 'always' | 'narrow';
  /** Keyboard shortcut shown in the tooltip, e.g. "⌘S". Display only: the key itself is handled elsewhere. */
  shortcut?: string;
  isEnabled(s: ProjectState): boolean;
  /** React hook: true while the feature's own flow runs; the button is then disabled with aria-busy. Called on every render. */
  useBusy?: () => boolean;
  run(): void | Promise<void>;
}
