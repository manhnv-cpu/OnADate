// Error toasts (P14h): what is on screen right now. A toast holds an ErrorCode, not text, so a language switch re-renders it in the
// new language (error-messages.ts). The same code twice shows one toast and restarts its timer; at most MAX_TOASTS at once.
// A toast the pointer is over or that holds the keyboard focus is "held": its timer stops and, once every hold is released, runs on
// for the time it had left (T-089, WCAG 2.2.1). Same useSyncExternalStore pattern as the other UI stores.
import { useSyncExternalStore } from 'react';
import type { ErrorCode } from '@shared/ipc-contract';

export interface Toast {
  id: number;
  code: ErrorCode;
}

export const MAX_TOASTS = 3;
/** Long enough to read a sentence; the close button is there for those who are done sooner. */
export const TOAST_MS = 8000;

export type HoldReason = 'hover' | 'focus';

let toasts: Toast[] = [];
let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();
/** Per toast: when its running timer started and how long it had to run then (what a hold has to give back). */
const clocks = new Map<number, { startedAt: number; leftMs: number }>();
const holds = new Map<number, Set<HoldReason>>();
const listeners = new Set<() => void>();
const emit = (): void => listeners.forEach((l) => l());

function disarm(id: number): void {
  clearTimeout(timers.get(id));
  timers.delete(id);
}

function forget(id: number): void {
  disarm(id);
  clocks.delete(id);
  holds.delete(id);
}

/** Runs the toast's timer for `leftMs`; a held toast only records the time it will have when the last hold goes. */
function arm(id: number, leftMs: number = TOAST_MS): void {
  disarm(id);
  clocks.set(id, { startedAt: Date.now(), leftMs });
  if (holds.get(id)?.size) return;
  timers.set(id, setTimeout(() => dismissToast(id), leftMs));
}

/** The pointer is over the toast, or focus is inside it: its clock stops. Unknown ids are ignored. */
export function holdToast(id: number, reason: HoldReason): void {
  if (!toasts.some((t) => t.id === id)) return;
  const set = holds.get(id) ?? new Set<HoldReason>();
  const wasRunning = set.size === 0;
  holds.set(id, set.add(reason));
  const clock = clocks.get(id);
  if (!wasRunning || !clock) return;
  disarm(id);
  clocks.set(id, { startedAt: Date.now(), leftMs: Math.max(0, clock.leftMs - (Date.now() - clock.startedAt)) });
}

/** One reason to hold ended; with none left the toast runs on for what it had left. */
export function releaseToast(id: number, reason: HoldReason): void {
  const set = holds.get(id);
  if (!set?.delete(reason) || set.size > 0) return;
  holds.delete(id);
  arm(id, clocks.get(id)?.leftMs ?? TOAST_MS);
}

export function dismissToast(id: number): void {
  forget(id);
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

/** Shows the sentence of `code`. Safe to call from any flow; never throws. */
export function pushError(code: ErrorCode): void {
  const same = toasts.find((t) => t.code === code);
  if (same) return arm(same.id);
  const toast: Toast = { id: nextId++, code };
  const next = [...toasts, toast];
  for (const old of next.slice(0, Math.max(0, next.length - MAX_TOASTS))) forget(old.id);
  toasts = next.slice(-MAX_TOASTS);
  arm(toast.id);
  emit();
}

export const getToasts = (): Toast[] => toasts;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(subscribe, getToasts);
}
