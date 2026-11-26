// The wall-clock limit (S-04) and the no-progress watchdog of ONE ffmpeg/ffprobe process, and the clock they run on.
// Pure timer logic, no I/O. The clock is injectable so tests can model a host sleep without waiting for it.
//
// Host sleep (T-038/T-041): on macOS Node's monotonic time counts the sleep, so on wake every overdue timer fires at once,
// in expiry order, and a healthy process would end 'stalled' (or 'timeout'). A 1 s heartbeat has the earliest expiry, so it
// runs first on wake. A gap above SUSPEND_GAP_MS between two beats is a suspend: the heartbeat re-arms the watchdog to a
// full period and pushes the wall-clock deadline later by the gap. Cancelling the overdue timers inside that callback
// stops them from firing (a cancelled timer is not run, also when it is already due; asserted in the tests).
// An event loop blocked for more than 5 s looks the same and gets the same, harmless, extension.
export const HEARTBEAT_MS = 1_000;
export const SUSPEND_GAP_MS = 5_000;

export interface ClockHandle {
  cancel(): void;
}
/** `now` must be a monotonic clock that counts host sleep, like the timers do (performance.now on macOS). */
export interface SuspendClock {
  now(): number;
  setTimeout(fn: () => void, ms: number): ClockHandle;
}

/** Real clock. Looks the global timer functions up per call, so vitest fake timers still apply. */
export const realClock: SuspendClock = {
  now: () => performance.now(),
  setTimeout: (fn, ms) => {
    const t = setTimeout(fn, ms);
    return { cancel: () => clearTimeout(t) };
  },
};

export interface LimitTimersOptions {
  clock?: SuspendClock;
  /** Already clamped to the setTimeout range by the caller. */
  wallClockMs: number;
  /** Omitted for processes that report no progress (ffprobe): only the wall clock applies. */
  watchdogMs?: number;
  onWallClock(): void;
  onStalled(): void;
  /** Tests only. */
  heartbeatMs?: number;
  suspendGapMs?: number;
}
export interface LimitTimers {
  /** Progress was seen: the watchdog starts over. No-op without `watchdogMs`. */
  armWatchdog(): void;
  /** Cancels every timer. Idempotent. */
  dispose(): void;
}

export function startLimitTimers(o: LimitTimersOptions): LimitTimers {
  const clock = o.clock ?? realClock;
  const heartbeatMs = o.heartbeatMs ?? HEARTBEAT_MS;
  const suspendGapMs = o.suspendGapMs ?? SUSPEND_GAP_MS;
  let wallDeadline = clock.now() + o.wallClockMs;
  let lastBeat = clock.now();
  let wall: ClockHandle;
  let watchdog: ClockHandle | undefined;
  let heartbeat: ClockHandle;
  let disposed = false;
  const armWall = (): void => {
    wall = clock.setTimeout(o.onWallClock, Math.max(0, wallDeadline - clock.now()));
  };
  const armWatchdog = (): void => {
    if (o.watchdogMs === undefined || disposed) return; // a late progress update after the process ended must not leak a timer
    watchdog?.cancel();
    watchdog = clock.setTimeout(o.onStalled, o.watchdogMs);
  };
  const beat = (): void => {
    const now = clock.now();
    const gap = now - lastBeat;
    lastBeat = now;
    // Ruling (PM, T-041 review M2), no cap on the total extension: if the loop is late by more than suspendGapMs on EVERY
    // beat (a main process that is starved or coalesced to a period above 5 s), each beat re-arms the watchdog and moves the
    // wall-clock deadline forward by the time that passed, so both limits stop firing. That is accepted. An overnight sleep
    // is legitimate and a cap would kill the job on wake (the bug T-041 fixes); the user can still cancel. Isolated blocks
    // are harmless: they extend the limits by their own length and never shorten them.
    if (gap > suspendGapMs) {
      wallDeadline += gap;
      wall.cancel();
      armWall();
      armWatchdog();
    }
    heartbeat = clock.setTimeout(beat, heartbeatMs);
  };
  armWall();
  armWatchdog();
  heartbeat = clock.setTimeout(beat, heartbeatMs);
  return {
    armWatchdog,
    dispose: () => {
      disposed = true;
      heartbeat.cancel();
      wall.cancel();
      watchdog?.cancel();
    },
  };
}
