// T-071: a modal dialog keeps Tab / Shift+Tab inside itself and, when it goes away, hands focus back to the element that was
// focused when it opened (the button that opened it). Used as `const ref = useModalFocus<HTMLDivElement>()` + `ref={ref}` on the
// element that carries role="dialog" aria-modal="true", so the T-070 source scan (modal-dialogs-declare-aria-modal) still sees both.
// A dialog component that returns null while closed (NewProject, recovery, close guard, start screen) calls the hook before that
// early return: the hook follows the element in `ref`, so one "session" starts when it appears and ends when it disappears.
import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';

export const FOCUSABLE_SELECTOR = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Which of `count` focusable elements gets focus after a Tab (or Shift+Tab when `backwards`) pressed on `current`.
 * `current` is -1 when focus is on none of them. Returns -1 when there is nothing to focus.
 */
export function nextFocusIndex(count: number, current: number, backwards: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  if (backwards) return current === 0 ? count - 1 : current - 1;
  return current === count - 1 ? 0 : current + 1;
}

/** A tab stop only if it can really take focus: not disabled (a `<fieldset disabled>` counts) and laid out (not `hidden` / display:none). */
function canTakeFocus(el: HTMLElement): boolean {
  return !el.matches(':disabled') && el.getClientRects().length > 0;
}

function focusables(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(canTakeFocus);
}

/** The element whose controls make up the ring: a nested prompt (export overwrite) while it shows, otherwise the dialog itself. */
function ringRoot(dialog: HTMLElement): HTMLElement {
  return dialog.querySelector<HTMLElement>('[role="alertdialog"]') ?? dialog;
}

// Who had focus before the latest focus change. An autoFocus element inside a dialog takes focus at commit, before any effect runs,
// so by then document.activeElement is no longer the button that opened the dialog; this remembers the one before it.
let focusedNow: Element | null = null;
let focusedBefore: Element | null = null;
if (typeof document !== 'undefined') {
  document.addEventListener(
    'focusin',
    (e) => {
      if (e.target === focusedNow || !(e.target instanceof Element)) return;
      focusedBefore = focusedNow;
      focusedNow = e.target;
    },
    true,
  );
}

function openerOf(el: HTMLElement): Element | null {
  return el.contains(document.activeElement) ? focusedBefore : document.activeElement;
}

interface Session {
  el: HTMLElement;
  opener: Element | null;
  /** z-index of the overlay that holds the dialog: the highest one is the dialog the user sees on top. */
  level: number;
}

// Dialogs can be open together (recovery prompt over the start screen, new-project dialog over the start screen). One document
// listener serves the topmost of them, so Tab also stays inside after focus was lost (a click on the backdrop leaves it on <body>).
const sessions: Session[] = [];

function stackLevel(el: HTMLElement): number {
  for (let node: HTMLElement | null = el; node !== null; node = node.parentElement) {
    const z = Number.parseInt(getComputedStyle(node).zIndex, 10);
    if (!Number.isNaN(z)) return z;
  }
  return 0;
}

/** Highest level wins; among equals the one that opened last. */
function topmost(): Session | undefined {
  return sessions.reduce<Session | undefined>((best, s) => (best === undefined || s.level >= best.level ? s : best), undefined);
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key !== 'Tab' || e.altKey || e.ctrlKey || e.metaKey) return;
  const top = topmost();
  if (top === undefined) return;
  // Recomputed on every Tab: controls get disabled while an export runs and a nested prompt (export overwrite) takes over the ring.
  const items = focusables(ringRoot(top.el));
  const active = document.activeElement;
  const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const atEdge = current < 0 || (e.shiftKey ? current === 0 : current === items.length - 1);
  if (!atEdge) return; // inside the ring the browser's own order (radio groups included) is right
  e.preventDefault();
  items[nextFocusIndex(items.length, current, e.shiftKey)]?.focus();
}

function startSession(el: HTMLElement, opener: Element | null): Session {
  const session: Session = { el, opener, level: stackLevel(el) };
  sessions.push(session);
  if (sessions.length === 1) document.addEventListener('keydown', onKeyDown);
  // An autoFocus element inside wins; otherwise the first focusable one. A dialog that opens underneath another one stays out of its way.
  if (topmost() === session && !el.contains(document.activeElement)) focusables(ringRoot(el))[0]?.focus();
  return session;
}

function endSession(session: Session): void {
  const at = sessions.indexOf(session);
  if (at >= 0) sessions.splice(at, 1);
  if (sessions.length === 0) document.removeEventListener('keydown', onKeyDown);
  // Hand focus back unless something else (a dialog that is still open) already took it.
  const active = document.activeElement;
  const lost = active === null || active === document.body || session.el.contains(active);
  const { opener } = session;
  if (lost && opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus();
}

export function useModalFocus<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  const session = useRef<Session | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el !== null && session.current === null) session.current = startSession(el, openerOf(el));
    if (el === null && session.current !== null) {
      endSession(session.current);
      session.current = null;
    }
  });
  useLayoutEffect(
    () => () => {
      if (session.current !== null) endSession(session.current);
      session.current = null;
    },
    [],
  );
  return ref;
}
