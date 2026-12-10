import type { ToolbarAction, ToolbarGroup } from './toolbar-action-types';

/** Merges the actions exported by every module found by glob, ordered by `order` then `id` (glob order is not stable). */
export function collectToolbarActions(modules: Record<string, { default: ToolbarAction[] }>): ToolbarAction[] {
  const all = Object.values(modules).flatMap((m) => m.default);
  const seen = new Set<string>();
  for (const a of all) {
    if (seen.has(a.id)) throw new Error(`duplicate toolbar action id "${a.id}"`);
    seen.add(a.id);
  }
  return all.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

const GROUP_ORDER: readonly ToolbarGroup[] = ['project', 'edit', 'insert', 'srt', 'export'];

/** The actions of one placement, grouped left to right; a group with no action is dropped. Inside a group the input order is kept. */
export function groupToolbarActions(actions: ToolbarAction[], placement: 'toolbar' | 'timeline'): { group: ToolbarGroup; actions: ToolbarAction[] }[] {
  const here = actions.filter((a) => (a.placement ?? 'toolbar') === placement);
  return GROUP_ORDER.map((group) => ({ group, actions: here.filter((a) => a.group === group) })).filter((g) => g.actions.length > 0);
}
