// UI-only state of the settings feature: is the dialog open. The settings themselves live in main (settings.json, settings:get/set).
import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

export const settingsUi = {
  isOpen: (): boolean => open,
  setOpen(next: boolean): void {
    if (next === open) return;
    open = next;
    listeners.forEach((l) => l());
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};

export const useSettingsOpen = (): boolean => useSyncExternalStore(settingsUi.subscribe, settingsUi.isOpen);
