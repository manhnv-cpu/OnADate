// End-of-drag rules of the timeline drag, kept free of the DOM so they can be unit tested: what Esc, pointercancel and
// pointerup do, which pointer may end a drag, and the guard that lets only one drag be active at a time.

export type DragTarget = { type: 'move'; trackId: string; startUs: number } | { type: 'trim'; edge: 'start' | 'end'; edgeUs: number };

export interface DragSessionDeps {
  pointerId: number;
  removeListeners(): void;
  /** Puts the dragged element's preview style back. */
  restore(): void;
  releaseCapture(): void;
  commit(target: DragTarget): void;
}

export function createDragSession(deps: DragSessionDeps) {
  let target: DragTarget | null = null;
  let done = false;
  /** Idempotent: listeners removed and style restored once; the command is committed only for `commit` with a moved target. */
  const finish = (commit: boolean): void => {
    if (done) return;
    done = true;
    deps.removeListeners();
    deps.restore();
    deps.releaseCapture();
    if (commit && target) deps.commit(target);
  };
  return {
    setTarget(t: DragTarget): void {
      target = t;
    },
    hasTarget: (): boolean => target !== null,
    isDone: (): boolean => done,
    finish,
    up(pointerId: number): void {
      if (pointerId === deps.pointerId) finish(true);
    },
    cancel(pointerId: number): void {
      if (pointerId === deps.pointerId) finish(false);
    },
    /** Returns true when the key was Escape (the drag is cancelled). */
    key(key: string): boolean {
      if (key !== 'Escape') return false;
      finish(false);
      return true;
    },
  };
}

export interface StyledItem {
  style: { left: string; width: string; transform: string };
  removeAttribute(name: string): void;
}
export interface StyleSnapshot {
  left: string;
  width: string;
  transform: string;
}
export const snapshotItemStyle = (el: StyledItem): StyleSnapshot => ({ left: el.style.left, width: el.style.width, transform: el.style.transform });
export function restoreItemStyle(el: StyledItem, snap: StyleSnapshot): void {
  el.style.left = snap.left;
  el.style.width = snap.width;
  el.style.transform = snap.transform;
  el.removeAttribute('data-invalid');
}

/**
 * Only one drag at a time. A second pointer cannot start while one is active. The SAME pointer pressing again means the
 * active drag lost its pointerup (a pointer cannot go down twice): that stale drag is cancelled and the new one starts.
 */
export function createDragGuard() {
  let active: { pointerId: number; cancel(): void } | null = null;
  return {
    isActive: (): boolean => active !== null,
    /** Returns a `release` function, or null when another pointer's drag is active. `release` frees only its own drag. */
    tryStart(pointerId: number, cancel: () => void): (() => void) | null {
      if (active) {
        if (active.pointerId !== pointerId) return null;
        active.cancel();
      }
      const mine = { pointerId, cancel };
      active = mine;
      return () => {
        if (active === mine) active = null;
      };
    },
  };
}

export const dragGuard = createDragGuard();
