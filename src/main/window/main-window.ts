import type { BrowserWindow } from 'electron';

let main: BrowserWindow | null = null;

export const setMainWindow = (win: BrowserWindow | null): void => void (main = win);
export const getMainWindow = (): BrowserWindow | null => main;
