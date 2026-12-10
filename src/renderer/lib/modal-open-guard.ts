// One answer to "is a modal dialog open?", shared by every global keyboard hook (timeline edit keys, transport keys, project shortcuts).
// A modal blocks the page behind it, so a key press must not delete, split, undo, save or open anything there. It is read from the
// DOM so dialogs need no registration: every dialog of the app (About, Export, Relink, New project, close guard, recovery) is rendered
// with aria-modal="true".
// The start screen also has aria-modal, but it only offers New / Open and Cmd+N / Cmd+O must keep working on it, so it is skipped.
export const MODAL_SELECTOR = '[aria-modal="true"]:not(.project-start)';

export interface ModalRoot {
  querySelector(selector: string): unknown;
}

export function isModalOpen(root: ModalRoot = document): boolean {
  return root.querySelector(MODAL_SELECTOR) !== null;
}
