// AC-015 numbers. The project frame grid is cut into slots (floor(t * fps)). A slot is PRESENTED when every video layer that
// was wanted in it (a clip id the timeline puts on screen) got new content in it, and DROPPED otherwise: a layer whose element
// is missing, has no data or simply stalled is a drop even while another layer keeps updating, and nothing hides it. A slot in
// which nothing is wanted (a gap) has nothing to drop and counts as presented. A decoded frame is counted in the slot of its
// OWN content time (the mediaTime requestVideoFrameCallback reported, mapped to the timeline), not of the audio-clock reading
// at the animation frame: that clock moves in 5.33 ms steps, so with the clock the video's phase against the slot grid decided
// how many frames "dropped" (up to 25 %, a counter artefact). Several frames of one layer in a slot count once. The slot still
// in progress is not counted either way. A seek restarts the segment (`discontinuity`) so a jump of the playhead is not
// reported as thousands of dropped frames.
import type { Fps } from '@shared/time';

export interface PreviewStats {
  fps: number;
  presented: number;
  dropped: number;
}
/** A video layer (clip id) that got a new decoded frame on this draw, and the timeline time of that frame's content. */
export interface FreshFrame {
  clipId: string;
  contentUs: number;
}
interface Totals {
  presented: number;
  expected: number;
  elapsedUs: number;
}
interface SlotRecord {
  wanted: string[];
  fresh: string[];
  idle: boolean;
  missed: boolean;
}
interface Segment {
  firstSlot: number;
  lastSlot: number;
  startUs: number;
  lastUs: number;
  slots: Map<number, SlotRecord>;
}

/** Content times sit exactly on slot edges (frame k of a 30 fps source is at k/30 s): a float that lands just below the edge must not fall into the previous slot. */
const SLOT_EDGE_BIAS_US = 1_000;

const push = (list: string[], id: string): void => {
  if (!list.includes(id)) list.push(id);
};
function isPresented(rec: SlotRecord | undefined): boolean {
  if (!rec || rec.missed) return false;
  if (rec.wanted.length > 0) return rec.wanted.every((id) => rec.fresh.includes(id));
  return rec.idle || rec.fresh.length > 0;
}

export function createFrameStats(initialFps: Fps) {
  let fps = initialFps;
  let totals: Totals = { presented: 0, expected: 0, elapsedUs: 0 };
  let seg: Segment | null = null;
  const slotOf = (us: number): number => Math.floor((us * fps) / 1_000_000);
  const contentSlotOf = (us: number): number => slotOf(us + SLOT_EDGE_BIAS_US);
  const open = (us: number): Segment => ({ firstSlot: slotOf(us), lastSlot: slotOf(us), startUs: us, lastUs: us, slots: new Map() });
  const recordOf = (s: Segment, slot: number): SlotRecord => {
    let rec = s.slots.get(slot);
    if (!rec) {
      rec = { wanted: [], fresh: [], idle: false, missed: false };
      s.slots.set(slot, rec);
    }
    return rec;
  };
  const close = (s: Segment): Totals => {
    let presented = 0;
    for (let slot = s.firstSlot; slot < s.lastSlot; slot++) if (isPresented(s.slots.get(slot))) presented += 1;
    return { presented, expected: s.lastSlot - s.firstSlot, elapsedUs: s.lastUs - s.startUs };
  };
  const add = (a: Totals, b: Totals): Totals => ({ presented: a.presented + b.presented, expected: a.expected + b.expected, elapsedUs: a.elapsedUs + b.elapsedUs });
  return {
    setFps(next: Fps): void {
      fps = next;
    },
    /** Begin a new measuring window at timeline time `us`. */
    start(us: number): void {
      totals = { presented: 0, expected: 0, elapsedUs: 0 };
      seg = open(us);
    },
    /**
     * One canvas draw. `us` is the playback clock (it bounds the measured range and says which slot the wanted layers belong
     * to); `fresh` are the layers that uploaded a new decoded frame; `wanted` are ALL video clips the timeline puts on screen
     * at `us`, drawable or not. An empty `wanted` is a gap, which has nothing to drop.
     */
    tick(us: number, fresh: readonly FreshFrame[], wanted: readonly string[]): void {
      if (!seg) return;
      seg.lastSlot = slotOf(us);
      seg.lastUs = us;
      const rec = recordOf(seg, seg.lastSlot);
      if (wanted.length === 0) rec.idle = true;
      for (const id of wanted) push(rec.wanted, id);
      for (const f of fresh) push(recordOf(seg, contentSlotOf(f.contentUs)).fresh, f.clipId);
    },
    /** A draw that failed (threw, rejected): its slot is dropped whatever was wanted. */
    miss(us: number): void {
      if (!seg) return;
      seg.lastSlot = slotOf(us);
      seg.lastUs = us;
      recordOf(seg, seg.lastSlot).missed = true;
    },
    discontinuity(us: number): void {
      if (!seg) return;
      totals = add(totals, close(seg));
      seg = open(us);
    },
    stop(): void {
      if (seg) totals = add(totals, close(seg));
      seg = null;
    },
    snapshot(): PreviewStats {
      const t = seg ? add(totals, close(seg)) : totals;
      return { fps: t.elapsedUs > 0 ? t.presented / (t.elapsedUs / 1_000_000) : 0, presented: t.presented, dropped: Math.max(0, t.expected - t.presented) };
    },
  };
}
