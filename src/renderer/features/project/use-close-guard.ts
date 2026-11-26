import { useEffect } from 'react';
import { projectStore } from '../../state/project-store';
import { commitDiscard, dropPendingDiscard, guardUnsaved } from './project-actions';
import { needsSave } from './needs-save';

/**
 * Closing the window with unsaved edits: `beforeunload` cancels the close (Electron keeps the window open when the page
 * returns a value) and the Lưu / Bỏ / Huỷ modal asks instead. Save or Discard sets `leaving` and closes again.
 * Cmd+Q goes through the same path because quitting closes the window first.
 */
export function useCloseGuard(): void {
  useEffect(() => {
    let leaving = false;
    const onBeforeUnload = (event: BeforeUnloadEvent): void => {
      if (leaving || !needsSave(projectStore.getState())) return;
      event.preventDefault();
      event.returnValue = ''; // some engines only honour the legacy property
      void guardUnsaved().then(async (mayLeave) => {
        if (!mayLeave) return dropPendingDiscard();
        await commitDiscard(); // closing is the replacing action: the discarded edits must not come back as a recovery offer
        leaving = true;
        window.close();
      });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);
}
