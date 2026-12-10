import { useEffect } from 'react';
import { isModalOpen } from '../../lib/modal-open-guard';
import { projectStore } from '../../state/project-store';
import { deleteSelected, splitSelectedAtPlayhead } from './timeline-actions';
import { isEditableTarget, resolveTimelineKey } from './timeline-keymap';

/** Cmd+Z, Cmd+Shift+Z, S (split at playhead), Delete/Backspace. Ignored while focus is in a text field or a modal dialog is open. */
export function useTimelineKeys(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isModalOpen()) return;
      const target = e.target instanceof HTMLElement ? e.target : null;
      const editing = isEditableTarget(target) || isEditableTarget(document.activeElement);
      const action = resolveTimelineKey(e, editing);
      if (!action) return;
      e.preventDefault();
      if (action === 'undo') projectStore.undo();
      else if (action === 'redo') projectStore.redo();
      else if (action === 'split') splitSelectedAtPlayhead();
      else deleteSelected();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
