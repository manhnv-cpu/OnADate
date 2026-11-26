// Fakes for the playback controller: a clock you set by hand, a manual animation-frame queue, a gated audio resume, and a
// renderer that records what it was asked to do.
import { createFrameStats } from '../../../../src/renderer/preview-engine/frame-stats';
import type { PlaybackClock } from '../../../../src/renderer/preview-engine/clock';
import { createPlaybackController } from '../../../../src/renderer/preview-engine/playback-controller';
import type { Active } from '../../../../src/renderer/preview-engine/frame-renderer';

export function createFakeClock(): PlaybackClock & { setNow(us: number): void } {
  let running = false;
  let pos = 0;
  return {
    start(at) {
      pos = at;
      running = true;
    },
    stop() {
      running = false;
      return pos;
    },
    seek(us) {
      pos = us;
    },
    nowUs: () => pos,
    isRunning: () => running,
    setNow(us) {
      pos = us;
    },
  };
}

export interface Deferred {
  promise: Promise<void>;
  resolve(): void;
}
export function deferred(): Deferred {
  let resolve = (): void => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

export const settleMicrotasks = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export interface Harness {
  controller: ReturnType<typeof createPlaybackController>;
  stats: ReturnType<typeof createFrameStats>;
  clock: ReturnType<typeof createFakeClock>;
  resumeGate: Deferred;
  syncCalls: number[];
  reports: string[];
  ended: number[];
  times: number[];
  /** Runs the queued animation-frame callbacks once. */
  frame(): void;
  pendingFrames(): number;
  behave: { syncThrows: boolean; drawRejects: boolean; lost: boolean; contentUs: number[]; wanted: string[]; pending: () => Promise<boolean>[]; resumeNow: boolean };
}

export function createHarness(opts: { durationUs?: number } = {}): Harness {
  const clock = createFakeClock();
  const resumeGate = deferred();
  const syncCalls: number[] = [];
  const reports: string[] = [];
  const ended: number[] = [];
  const times: number[] = [];
  const queue = new Map<number, () => void>();
  let nextId = 1;
  const behave = { syncThrows: false, drawRejects: false, lost: false, contentUs: [] as number[], wanted: ['clip'], pending: (): Promise<boolean>[] => [], resumeNow: false };
  const empty: Active = new Map();
  const stats = createFrameStats(30);
  const controller = createPlaybackController({
    clock,
    stats,
    audio: { resume: () => (behave.resumeNow ? Promise.resolve() : resumeGate.promise) },
    renderer: {
      sync(t) {
        syncCalls.push(t);
        if (behave.syncThrows) throw new Error('boom');
        return { active: empty, pending: behave.pending() };
      },
      isLost: () => behave.lost,
      draw: () => (behave.drawRejects && !behave.lost ? Promise.reject(new Error('draw boom')) : Promise.resolve({ fresh: behave.lost ? [] : behave.contentUs.map((contentUs) => ({ clipId: 'clip', contentUs })), wanted: behave.wanted })),
      capture: () => Promise.resolve('data:image/png;base64,AA=='),
    },
    raf: {
      request(cb) {
        const id = nextId++;
        queue.set(id, cb);
        return id;
      },
      cancel: (id) => void queue.delete(id),
    },
    report: (code) => void reports.push(code),
    onTime: (us) => void times.push(us),
    onEnded: () => void ended.push(1),
  });
  controller.configure({ hasProject: true, durationUs: opts.durationUs ?? 10_000_000, fps: 30 });
  return {
    controller,
    stats,
    clock,
    resumeGate,
    syncCalls,
    reports,
    ended,
    times,
    behave,
    frame() {
      for (const [id, cb] of [...queue]) {
        queue.delete(id);
        cb();
      }
    },
    pendingFrames: () => queue.size,
  };
}
