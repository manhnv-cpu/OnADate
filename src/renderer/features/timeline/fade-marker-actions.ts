// What the crossfade X marker does (P14f): select the clip BEFORE the crossfade and put the focus in its "crossfade with the next clip" field.
import { projectStore } from '../../state/project-store';

const FIELD = '[data-testid="effects-crossfade"]';
const MAX_FRAMES = 20;

let cancelPoll: (() => void) | null = null;

/**
 * The inspector renders the field after the selection reaches it, so look for it on the next frames (20 at most).
 * The poll ends when it finds the field, runs out of frames, another call starts, or the user clicks or focuses something else meanwhile
 * (a late mount must not pull the focus back from where the user went).
 */
export function focusCrossfadeOf(fromClipId: string): void {
  cancelPoll?.();
  projectStore.select({ kind: 'clip', id: fromClipId });
  let frames = 0;
  let frame = 0;
  const stop = (): void => {
    cancelAnimationFrame(frame);
    document.removeEventListener('pointerdown', stop, true);
    document.removeEventListener('focusin', stop, true);
    if (cancelPoll === stop) cancelPoll = null;
  };
  const tryFocus = (): void => {
    const field = document.querySelector<HTMLInputElement>(FIELD);
    if (field) {
      stop();
      field.focus();
    } else if (++frames < MAX_FRAMES) frame = requestAnimationFrame(tryFocus);
    else stop();
  };
  cancelPoll = stop;
  document.addEventListener('pointerdown', stop, true);
  document.addEventListener('focusin', stop, true);
  frame = requestAnimationFrame(tryFocus);
}
