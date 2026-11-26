// What the browser's decoder says about the pooled elements, independent of the preview's own frame statistics: how many frames
// requestVideoFrameCallback presented and how many getVideoPlaybackQuality() calls dropped, summed over every clip an element
// ever served, in total and per clip (the browser resets its counters with each new source). The perf spec compares them with the statistics, so a
// counter bug and real frame loss show up separately (AC-015 re-run after fix round 2).
import type { PoolElement, PoolEntry } from './video-pool';

/** Counts the frames the decoder presents for `entry` and remembers the last frame's mediaTime; the loop ends when the entry is released. */
export function watchFrames<E extends PoolElement>(entry: PoolEntry<E>): void {
  const el = entry.el;
  if (!el.requestVideoFrameCallback) return;
  const onFrame = (_now: number, metadata: { mediaTime: number }): void => {
    if (!entry.live) return; // released (and maybe handed to another clip): this loop ends
    entry.frames += 1;
    entry.mediaTimeUs = metadata.mediaTime * 1_000_000;
    el.requestVideoFrameCallback?.(onFrame);
  };
  el.requestVideoFrameCallback(onFrame);
}

export interface DecoderTotals {
  presented: number;
  dropped: number;
}

export function createDecoderCounts<E extends PoolElement>() {
  /** Counts of entries that already lost their element, per clip (a clip can come back, so they add up). */
  const retired = new Map<string, DecoderTotals>();
  const dropped = (el: E): number => el.getVideoPlaybackQuality?.().droppedVideoFrames ?? 0;
  const bank = (into: Map<string, DecoderTotals>, entry: PoolEntry<E>): void => {
    const prev = into.get(entry.clipId) ?? { presented: 0, dropped: 0 };
    into.set(entry.clipId, { presented: prev.presented + entry.frames, dropped: prev.dropped + dropped(entry.el) });
  };
  /** Per clip: the retired counts plus those of the entries that still hold an element. */
  const byClip = (live: Iterable<PoolEntry<E>>): Record<string, DecoderTotals> => {
    const all = new Map(retired);
    for (const entry of live) bank(all, entry);
    return Object.fromEntries(all);
  };
  return {
    /** An entry is about to lose its element: bank its counts. */
    retire: (entry: PoolEntry<E>): void => bank(retired, entry),
    byClip,
    totals(live: Iterable<PoolEntry<E>>): DecoderTotals {
      const total = { presented: 0, dropped: 0 };
      for (const c of Object.values(byClip(live))) {
        total.presented += c.presented;
        total.dropped += c.dropped;
      }
      return total;
    },
  };
}
