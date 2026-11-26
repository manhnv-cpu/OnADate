// Pure rules of the transport bar so they can be unit tested without a DOM.
import { frameToUs, usToFrame } from '@shared/time';
import type { Fps } from '@shared/time';

/** MM:SS:FF on the project frame grid. */
export function formatTimecode(us: number, fps: Fps): string {
  const frames = Math.max(0, usToFrame(us, fps));
  const ff = frames % fps;
  const totalSeconds = Math.floor(frames / fps);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(Math.floor(totalSeconds / 60))}:${pad(totalSeconds % 60)}:${pad(ff)}`;
}

/** One frame forward (+1) or back (-1) from the nearest grid frame, kept inside [0, durationUs]. */
export function stepFrameUs(currentUs: number, direction: 1 | -1, fps: Fps, durationUs: number): number {
  const next = frameToUs(usToFrame(currentUs, fps) + direction, fps);
  return Math.min(Math.max(0, durationUs), Math.max(0, next));
}

export type TransportKeyAction = 'toggle' | 'stepBack' | 'stepForward';
interface KeyInfo {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}
interface Focus {
  /** Typing in a text field, select or contenteditable. */
  editing: boolean;
  /** A button has focus: Space activates it natively. */
  onButton: boolean;
  /** A range input has focus: the arrows step it natively. */
  onRange: boolean;
}

export function resolveTransportKey(e: KeyInfo, focus: Focus): TransportKeyAction | null {
  if (focus.editing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return null;
  if (e.key === ' ') return focus.onButton ? null : 'toggle';
  if (focus.onRange) return null;
  if (e.key === 'ArrowLeft') return 'stepBack';
  if (e.key === 'ArrowRight') return 'stepForward';
  return null;
}
