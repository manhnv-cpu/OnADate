import { useEffect } from 'react';
import { isModalOpen } from '../../lib/modal-open-guard';
import { openProjectFromDialog, saveProject, saveProjectAs, startNewProject } from './project-actions';

/** Cmd+N / Cmd+O / Cmd+S / Cmd+Shift+S (macOS only app: Cmd, not Ctrl). Ignored while a modal dialog is open. */
export function useProjectShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (isModalOpen() || !e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const run = key === 'n' ? startNewProject : key === 'o' ? openProjectFromDialog : key === 's' ? (e.shiftKey ? saveProjectAs : saveProject) : null;
      if (!run) return;
      e.preventDefault();
      void run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
