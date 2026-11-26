// A/V offset of an exported beepflash clip, in frames (AC-036/037; P11 uses it too). The fixture paints a white flash frame and plays a
// 100 ms beep every 10 s, both starting at t=0, so the i-th beep belongs to the i-th flash: offset = beep time - flash time.
// Built on the P04 measuring helpers (tests/integration/media/av-sync-measure.ts); counts that differ are reported as an infinite offset.
// Node-based (ffmpeg via child_process): tsconfig.web.json excludes this file, tsconfig.node.json compiles it.
import { beepTimesSeconds, flashTimesSeconds } from '../integration/media/av-sync-measure';

export interface AvOffset {
  maxAbsOffsetFrames: number;
  events: number;
}

export async function measureAvOffsetFrames(file: string, fps: 30 | 60): Promise<AvOffset> {
  const flashes = flashTimesSeconds(file, fps);
  const beeps = beepTimesSeconds(file);
  const events = Math.min(flashes.length, beeps.length);
  if (flashes.length !== beeps.length) return { maxAbsOffsetFrames: Number.POSITIVE_INFINITY, events };
  let max = 0;
  flashes.forEach((flash, i) => {
    max = Math.max(max, Math.abs(((beeps[i] ?? 0) - flash) * fps));
  });
  return { maxAbsOffsetFrames: max, events };
}
