// When to autosave. Rules (phase 03 Risk Assessment):
//  - the clock starts at the FIRST unsaved edit and is never pushed back by later edits, so continuous editing cannot starve
//    autosave and an edit is at most `interval` old when it is written (also right after the machine sleeps: the late timer
//    fires once, immediately);
//  - one save at a time; an edit made while a save runs arms the next timer after it;
//  - a failed save is retried at the next interval; clean state (manual save, undo to the saved point) cancels the timer.
// Pure: timers, clock-less, and the save itself are injected so it is unit tested without Electron or a DOM.
export const MIN_INTERVAL_MS = 1_000;
export const MAX_INTERVAL_MS = 30_000; // FR-002

export interface SchedulerDeps {
  intervalMs(): Promise<number>;
  /** True while there are edits that no autosave has captured yet. */
  hasPending(): boolean;
  /** Writes one autosave of the current project; resolves true on success. Must not throw. */
  save(): Promise<boolean>;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export function createAutosaveScheduler(deps: SchedulerDeps) {
  let timer: unknown = null;
  let arming = false; // intervalMs() is being awaited
  let saving = false;
  let disposed = false;

  const clamp = (ms: number): number => Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, Number.isFinite(ms) ? ms : MAX_INTERVAL_MS));

  async function arm(): Promise<void> {
    if (disposed || timer !== null || arming || saving) return;
    arming = true;
    const ms = await deps.intervalMs().then(clamp, () => clamp(20_000));
    arming = false;
    if (disposed || timer !== null || saving || !deps.hasPending()) return;
    timer = deps.setTimer(() => void run(), ms);
  }

  async function run(): Promise<void> {
    timer = null;
    if (disposed || saving || !deps.hasPending()) return;
    saving = true;
    try {
      await deps.save();
    } finally {
      saving = false;
    }
    if (deps.hasPending()) void arm();
  }

  return {
    /** Call after every project-store change. */
    notifyChange(): void {
      if (deps.hasPending()) {
        void arm();
      } else if (timer !== null) {
        deps.clearTimer(timer);
        timer = null;
      }
    },
    dispose(): void {
      disposed = true;
      if (timer !== null) deps.clearTimer(timer);
      timer = null;
    },
  };
}
