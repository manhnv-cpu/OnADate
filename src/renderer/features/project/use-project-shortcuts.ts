import { useEffect } from 'react';
import { openProjectFromDialog, saveProject, saveProjectAs, startNewProject } from './project-actions';

/** Cmd+N / Cmd+O / Cmd+S / Cmd+Shift+S (macOS only app: Cmd, not Ctrl). */
export function useProjectShortcuts(): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (!e.metaKey || e.ctrlKey || e.altKey) return;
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
