import { useLayoutEffect, useRef } from 'react';
import { Icon } from '../../app/icons';
import { useT } from '../../i18n/i18n';
import { errorMessage } from './error-messages';
import { dismissToast, holdToast, releaseToast, useToasts } from './notify-store';
import './notifications.css';
import './test-hooks';

const TOOLBAR_BUTTON = '[role="toolbar"] button:not(:disabled)';

/** Focus goes back to the element that had it before the toast took it, or else to the first toolbar button; never to <body>. */
function restoreFocus(previous: HTMLElement | null): void {
  const target = previous?.isConnected && !previous.matches(':disabled') ? previous : document.querySelector<HTMLElement>(TOOLBAR_BUTTON);
  target?.focus({ preventScroll: true });
}

/**
 * The stack of error toasts, bottom right above the status bar. Not modal: the work behind stays usable. The stack is a labelled region and each toast is a
 * `role="alert"` so a screen reader reads it when it appears; the close button is a real button with a name.
 * A toast waits (notify-store `holdToast`) while the pointer is over it or focus is inside it. When a toast that held the focus goes away (timeout is
 * held off, so: its close button, or the store dropping it), focus is handed back (T-089, WCAG 2.2.1 / 2.4.3). A window blur (another app in front) leaves the
 * focused element where it is, so it does not end the hold.
 */
export function ErrorToast() {
  const t = useT();
  const toasts = useToasts();
  const stack = useRef<HTMLDivElement>(null);
  const before = useRef<HTMLElement | null>(null); // who had the focus when it entered the stack
  const focused = useRef<number | null>(null); // the toast that has the focus now
  const shown = useRef<number[]>([]);

  useLayoutEffect(() => {
    const ids = toasts.map((x) => x.id);
    const gone = shown.current.filter((id) => !ids.includes(id));
    shown.current = ids;
    if (focused.current === null || !gone.includes(focused.current)) return;
    focused.current = null;
    if (document.activeElement && document.activeElement !== document.body) return; // focus already moved somewhere real
    restoreFocus(before.current);
    before.current = null; // the next toast that takes the focus records its own previous element
  }, [toasts]);

  if (toasts.length === 0) return null;
  return (
    <div ref={stack} className="toast-stack" role="region" aria-label={t('notify.region')}>
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className="toast"
          role="alert"
          data-testid="error-toast"
          data-code={toast.code}
          onPointerEnter={() => holdToast(toast.id, 'hover')}
          onPointerLeave={() => releaseToast(toast.id, 'hover')}
          onFocus={(e) => {
            const windowCameBack = focused.current === toast.id; // a window blur kept the hold (below): this is the same element getting its focus back, not a new arrival
            focused.current = toast.id;
            holdToast(toast.id, 'focus');
            if (windowCameBack) return; // relatedTarget is null here; do not overwrite the element to give focus back to
            const from = e.relatedTarget;
            if (!(from instanceof Node && stack.current?.contains(from))) before.current = from instanceof HTMLElement ? from : null; // no previous element (a click from nothing): do not reuse an older one
          }}
          onBlur={(e) => {
            if (e.currentTarget.contains(e.relatedTarget)) return;
            if (e.currentTarget.contains(document.activeElement)) return; // the whole window lost focus (switching apps): focus is still in the toast, so the hold stays (T-133)
            releaseToast(toast.id, 'focus');
            // focus left for an element (or into the page): it is not the toast's to give back. A node that is already detached lost it by removal.
            if (e.target.isConnected && focused.current === toast.id) focused.current = null;
          }}
        >
          <Icon name="warn" />
          <span className="toast-text">{errorMessage(toast.code)}</span>
          <button type="button" className="btn-ghost btn-ico" aria-label={t('notify.dismiss')} title={t('notify.dismiss')} onClick={() => dismissToast(toast.id)}>
            <Icon name="x" />
          </button>
        </div>
      ))}
    </div>
  );
}
