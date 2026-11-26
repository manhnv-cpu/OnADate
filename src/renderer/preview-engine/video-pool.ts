// Pool of `<video>` elements that play the proxies. One element per wanted clip (active now, or prerolled paused on its
// first frame); elements are recycled, never more than `maxElements` exist, so nothing leaks. The pool decides when to
// seek and when to play; it knows nothing about WebGL or Web Audio (the engine hooks those in through `onCreate`).
import { createDecoderCounts, watchFrames } from './decoder-counts';
import type { Fps } from '@shared/time';
import { videoResyncDecision } from './clock';
import { sourceTimeUs } from './frame-plan';
import type { WantedClip } from './frame-plan';

/** The part of HTMLVideoElement the pool uses (a fake in unit tests). */
export interface PoolElement {
  src: string;
  currentTime: number;
  readonly paused: boolean;
  readonly seeking: boolean;
  readonly readyState: number;
  play(): Promise<void> | void;
  pause(): void;
  removeAttribute(name: string): void;
  load(): void;
  requestVideoFrameCallback?(cb: (now: number, metadata: { mediaTime: number }) => void): number;
  getVideoPlaybackQuality?(): { droppedVideoFrames: number; totalVideoFrames: number };
}

export interface PoolEntry<E> {
  readonly clipId: string;
  readonly el: E;
  /** Frames the decoder presented since the clip got this element (requestVideoFrameCallback count). */
  frames: number;
  /** mediaTime (microseconds into the proxy) of the frame the last callback reported; -1 before the first one. */
  mediaTimeUs: number;
  live: boolean;
  url: string;
  lastSeekMs: number;
  /** The seek still waiting for its frame, so a later sync can wait for it too instead of drawing too early. */
  inflight: Promise<boolean> | null;
}

export interface PoolDeps<E extends PoolElement> {
  create(): E;
  /** Once per new element, before it is ever played (the audio engine routes it into the graph here). */
  onCreate?(el: E): void;
  /** When an element goes back to the free list (the audio engine silences it). */
  onRelease?(el: E): void;
  /** Once per element when the pool is disposed. */
  onDestroy?(el: E): void;
  /** Seeks `el` to `seconds`; resolves true when the frame is ready. Default: assign currentTime, resolve true. */
  seek?(el: E, seconds: number): Promise<boolean>;
  nowMs?(): number;
}
export interface SyncContext {
  tUs: number;
  playing: boolean;
  fps: Fps;
  maxElements: number;
}
export interface SyncResult<E> {
  /** Entries of the clips that are on screen or audible now. */
  active: Map<string, PoolEntry<E>>;
  /** One promise per seek issued for an active clip in this call (true = frame ready). */
  pending: Promise<boolean>[];
}

/** A paused seek lands this far into the frame, not on its edge, so rounding cannot pick the previous frame (P00 spike). */
export const SEEK_BIAS_US = 1_000;
const SEEK_EPSILON_US = 500;
/** Minimum time between two drift corrections of one element; a hard seek decodes from a keyframe, so repeating it stutters. */
export const RESYNC_COOLDOWN_MS = 300;

export function createVideoPool<E extends PoolElement>(deps: PoolDeps<E>) {
  const now = deps.nowMs ?? ((): number => performance.now());
  const entries = new Map<string, PoolEntry<E>>();
  const free: E[] = [];
  const all: E[] = [];
  let playFailures = 0;
  const counts = createDecoderCounts<E>();

  const release = (entry: PoolEntry<E>): void => {
    counts.retire(entry); // before load(): the browser resets its own counters with the source
    entry.live = false;
    entries.delete(entry.clipId);
    entry.el.pause();
    entry.el.removeAttribute('src');
    entry.el.load();
    deps.onRelease?.(entry.el);
    free.push(entry.el);
  };

  function acquire(w: WantedClip, maxElements: number): PoolEntry<E> | null {
    let el = free.pop();
    if (!el) {
      if (all.length >= maxElements) return null;
      el = deps.create();
      all.push(el);
      deps.onCreate?.(el);
    }
    const entry: PoolEntry<E> = { clipId: w.clip.id, el, frames: 0, mediaTimeUs: -1, live: true, url: w.url, lastSeekMs: -Infinity, inflight: null };
    el.src = w.url;
    entries.set(entry.clipId, entry);
    watchFrames(entry);
    return entry;
  }

  /** `visual`: a picture will be drawn from this element, so wait for its frame. Audio-only and hidden-track clips never present one. */
  const seek = (entry: PoolEntry<E>, us: number, visual: boolean): Promise<boolean> => {
    entry.lastSeekMs = now();
    const seconds = us / 1_000_000;
    if (!visual || !deps.seek) {
      entry.el.currentTime = seconds;
      return Promise.resolve(true);
    }
    const result = deps.seek(entry.el, seconds);
    entry.inflight = result;
    void result.then(() => {
      if (entry.inflight === result) entry.inflight = null;
    });
    return result;
  };

  function drive(entry: PoolEntry<E>, w: WantedClip, ctx: SyncContext, pending: Promise<boolean>[]): void {
    const el = entry.el;
    if (w.state === 'upcoming') {
      if (!el.paused) el.pause();
      const parked = w.clip.sourceInUs + SEEK_BIAS_US;
      if (Math.abs(el.currentTime * 1_000_000 - parked) > SEEK_EPSILON_US) void seek(entry, parked, w.visual);
      return;
    }
    const target = sourceTimeUs(w.clip, ctx.tUs);
    if (!ctx.playing) {
      if (!el.paused) el.pause();
      const biased = target + SEEK_BIAS_US;
      if (Math.abs(el.currentTime * 1_000_000 - biased) > SEEK_EPSILON_US) {
        const done = seek(entry, biased, w.visual);
        if (w.visual) pending.push(done);
      } else if (w.visual && entry.inflight) pending.push(entry.inflight);
      return;
    }
    if (el.paused) {
      // Resuming from a seek that already parked the element on this frame (within the bias) must not seek again.
      if (Math.abs(el.currentTime * 1_000_000 - target) > SEEK_EPSILON_US + SEEK_BIAS_US) void seek(entry, target, w.visual);
      // A rejected play() (decoder error, element reused under it) is counted and retried by the next sync: paused stays true.
      void Promise.resolve(el.play()).catch(() => {
        playFailures += 1;
      });
      return;
    }
    if (el.seeking) return;
    const drifted = videoResyncDecision(el.currentTime * 1_000_000, target, ctx.fps) === 'resync';
    if (drifted && now() - entry.lastSeekMs >= RESYNC_COOLDOWN_MS) void seek(entry, target, w.visual);
  }

  return {
    sync(wanted: WantedClip[], ctx: SyncContext): SyncResult<E> {
      const ids = new Set(wanted.map((w) => w.clip.id));
      for (const entry of [...entries.values()]) if (!ids.has(entry.clipId)) release(entry);
      const upcoming = wanted.filter((w) => w.state === 'upcoming').sort((a, b) => a.clip.timelineStartUs - b.clip.timelineStartUs);
      const ordered = [...wanted.filter((w) => w.state === 'active'), ...upcoming];
      const active = new Map<string, PoolEntry<E>>();
      const pending: Promise<boolean>[] = [];
      for (const w of ordered) {
        let entry = entries.get(w.clip.id);
        if (entry && entry.url !== w.url) {
          release(entry);
          entry = undefined;
        }
        entry ??= acquire(w, ctx.maxElements) ?? undefined;
        if (!entry) continue; // over the cap: the clip simply is not prerolled / drawn
        drive(entry, w, ctx, pending);
        if (w.state === 'active') active.set(entry.clipId, entry);
      }
      return { active, pending };
    },
    liveCount: (): number => entries.size,
    elementCount: (): number => all.length,
    playFailures: (): number => playFailures,
    decoderTotals: () => counts.totals(entries.values()),
    decoderByClip: () => counts.byClip(entries.values()),
    dispose(): void {
      for (const entry of [...entries.values()]) release(entry);
      for (const el of all) deps.onDestroy?.(el);
      all.length = 0;
      free.length = 0;
    },
  };
}

export type VideoPool<E extends PoolElement> = ReturnType<typeof createVideoPool<E>>;
