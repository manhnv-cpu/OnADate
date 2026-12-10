import { useProjectStore } from '../state/project-store';
import type { ProjectState } from '../state/project-store';
import { useT } from '../i18n/i18n';
import { builtinToolbarActions } from './builtin-toolbar-actions';
import { collectToolbarActions, groupToolbarActions } from './toolbar-registry';
import { Icon } from './icons';
import type { ToolbarAction } from './toolbar-action-types';

// Plug point: a feature adds src/renderer/features/<name>/toolbar-actions.ts (default export: ToolbarAction[]).
const featureActions = import.meta.glob<{ default: ToolbarAction[] }>('../features/*/toolbar-actions.ts', { eager: true });
const actions = collectToolbarActions({ ...featureActions, builtin: { default: builtinToolbarActions } });

const notBusy = (): boolean => false;
// Same look as `button:disabled` (app.css): a busy button is dimmed but not `disabled`.
const BUSY_STYLE = { opacity: 0.45 } as const;

/** "+ Track video" -> "Track video": the visible text drops the leading "+" (the icon is the cue, the accessible name and tooltip keep it). */
const visibleLabel = (label: string): string => label.replace(/^\+\s*/, '');

/**
 * One component per action, so the action's `useBusy` hook is always called in the same order. A busy button stays focusable
 * (aria-disabled, the click does nothing) instead of `disabled`: a disabled button drops keyboard focus to the page (UI review N1).
 * The label is also the aria-label, so the name stays whether the visible text is shown, hidden (narrow window) or absent (iconOnly 'always').
 */
function ToolbarButton({ action, state, label }: { action: ToolbarAction; state: ProjectState; label: string }) {
  const useBusy = action.useBusy ?? notBusy;
  const busy = useBusy();
  const showLabel = action.iconOnly !== 'always';
  const title = action.shortcut ? `${label} (${action.shortcut})` : action.iconOnly ? label : undefined;
  const className = [action.variant === 'primary' ? 'btn-pri' : 'btn-ghost', showLabel ? '' : 'btn-ico'].filter(Boolean).join(' ');
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={title}
      data-icon-only={action.iconOnly}
      disabled={!action.isEnabled(state)}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      style={busy ? BUSY_STYLE : undefined}
      onClick={() => {
        if (!busy) void action.run();
      }}
    >
      <Icon name={action.icon} />
      {showLabel && <span className="btn-label">{visibleLabel(label)}</span>}
    </button>
  );
}

/** The actions of one placement. Toolbar: one "island" `role="group"` per group; timeline: the buttons flat (the caller supplies the group). */
export function ToolbarActionButtons({ placement }: { placement: 'toolbar' | 'timeline' }) {
  const t = useT();
  const state = useProjectStore((s) => s);
  const groups = groupToolbarActions(actions, placement);
  const buttons = (list: ToolbarAction[]) => list.map((a) => <ToolbarButton key={a.id} action={a} state={state} label={t(a.labelKey)} />);
  if (placement === 'timeline') return <>{groups.flatMap((g) => buttons(g.actions))}</>;
  return (
    <>
      {groups.map((g) => (
        <div key={g.group} className="toolbar-group" role="group" aria-label={t(`toolbar.group.${g.group}`)} data-group={g.group}>
          {buttons(g.actions)}
        </div>
      ))}
    </>
  );
}

export function Toolbar() {
  const t = useT();
  return (
    <header className="toolbar" role="toolbar" aria-label={t('app.title')}>
      <strong className="toolbar-title">{t('app.title')}</strong>
      <ToolbarActionButtons placement="toolbar" />
    </header>
  );
}
