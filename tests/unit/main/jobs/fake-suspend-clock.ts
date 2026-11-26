// A fake monotonic clock that can model a host (Mac) sleep for the ffmpeg limit timers (T-041).
// Node's timers count the sleep, so after wake every overdue timer fires at once, in expiry order; `sleep()` does that.
import type { ClockHandle, SuspendClock } from '../../../../src/main/ffmpeg/suspend-aware-timers';

interface Entry {
  at: number;
  fn: () => void;
}

export class FakeClock implements SuspendClock {
  private t = 0;
  private seq = 0;
  private timers = new Map<number, Entry>();
  now(): number {
    return this.t;
  }
  setTimeout(fn: () => void, ms: number): ClockHandle {
    const id = ++this.seq;
    this.timers.set(id, { at: this.t + ms, fn });
    return { cancel: () => void this.timers.delete(id) };
  }
  /** Timers armed and neither run nor cancelled. */
  pending = (): number => this.timers.size;
  /** Awake: time passes and each timer fires at its own expiry. */
  advance(ms: number): void {
    const end = this.t + ms;
    for (let next = this.earliest(); next && next.at <= end; next = this.earliest()) {
      this.t = Math.max(this.t, next.at);
      this.fire(next.id);
    }
    this.t = end;
  }
  /** Host asleep: time jumps at once, then every overdue timer runs in expiry order; a callback can still cancel a timer that has not run. */
  sleep(ms: number): void {
    this.t += ms;
    for (let next = this.earliest(); next && next.at <= this.t; next = this.earliest()) this.fire(next.id);
  }
  private earliest(): { id: number; at: number } | undefined {
    let best: { id: number; at: number } | undefined;
    for (const [id, e] of this.timers) if (!best || e.at < best.at || (e.at === best.at && id < best.id)) best = { id, at: e.at };
    return best;
  }
  private fire(id: number): void {
    const e = this.timers.get(id);
    this.timers.delete(id);
    e?.fn();
  }
}
