// Keyboard shortcuts of the timeline, as a pure mapping so it can be unit tested without a DOM (macOS only: Cmd, not Ctrl).
export type TimelineKeyAction = 'undo' | 'redo' | 'split' | 'delete';

export interface KeyInfo {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file', 'image']);

/** True when typing should win over shortcuts: text fields, selects and contenteditable regions (not checkboxes or buttons). */
export function isEditableTarget(el: { tagName?: string; type?: string; isContentEditable?: boolean } | null): boolean {
  if (!el) return false;
  const tag = el.tagName?.toUpperCase();
  if (tag === 'INPUT') return !NON_TEXT_INPUTS.has((el.type ?? 'text').toLowerCase());
  return tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true;
}

export function resolveTimelineKey(e: KeyInfo, editing: boolean): TimelineKeyAction | null {
  if (editing || e.ctrlKey || e.altKey) return null;
  const key = e.key.toLowerCase();
  if (e.metaKey) return key === 'z' ? (e.shiftKey ? 'redo' : 'undo') : null;
  if (e.shiftKey) return null;
  if (key === 's') return 'split';
  if (key === 'delete' || key === 'backspace') return 'delete';
  return null;
}
