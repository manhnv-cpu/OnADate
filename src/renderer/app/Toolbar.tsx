import { useProjectStore } from '../state/project-store';
import { useT } from '../i18n/i18n';
import { builtinToolbarActions } from './builtin-toolbar-actions';
import { collectToolbarActions } from './toolbar-registry';
import type { ToolbarAction } from './toolbar-action-types';

// Plug point: a feature adds src/renderer/features/<name>/toolbar-actions.ts (default export: ToolbarAction[]).
const featureActions = import.meta.glob<{ default: ToolbarAction[] }>('../features/*/toolbar-actions.ts', { eager: true });
const actions = collectToolbarActions({ ...featureActions, builtin: { default: builtinToolbarActions } });

export function Toolbar() {
  const t = useT();
  const state = useProjectStore((s) => s);
  return (
    <header className="toolbar" role="toolbar" aria-label={t('app.title')}>
      <strong className="toolbar-title">{t('app.title')}</strong>
      {actions.map((a) => (
        <button key={a.id} type="button" disabled={!a.isEnabled(state)} onClick={() => void a.run()}>
          {t(a.labelKey)}
        </button>
      ))}
    </header>
  );
}
