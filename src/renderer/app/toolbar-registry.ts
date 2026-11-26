import type { ToolbarAction } from './toolbar-action-types';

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
