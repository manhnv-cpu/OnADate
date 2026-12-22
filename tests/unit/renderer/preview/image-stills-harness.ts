// Shared by the image-stills unit tests: a fetch whose answers the test controls, picture assets and small timelines.
import { vi } from 'vitest';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import type { MediaAsset, Clip, Track } from '../../../../src/shared/project/project-types';
import { buildTimelineIndex } from '../../../../src/shared/project/timeline-index';
import { FakeBitmap } from '../../../support/fake-bitmap';
import { makeImageAsset } from '../../../support/image-asset';
import { makeClip, makeProject } from '../../../support/project-builder';

export const S = 1_000_000;
export const W = 1080;
export const H = 1920;

export const imageAsset = (name: string): MediaAsset =>
  makeImageAsset({ originalPath: `/media/${name}.jpg`, fingerprint: { sizeBytes: 9, headTailSha256: name.padEnd(64, '0'), durationUs: 3_600_000_000 } });

export const pictureReq = (asset: MediaAsset): StillRequest => ({ asset, sourceUs: 0, fps: 30, width: W, height: H });

/** A fetch that never answers by itself: `answer(i)` resolves the i-th call, `fail(i)` rejects it. Both flush the timers first and after. */
export function fetcher() {
  const made: FakeBitmap[] = [];
  const calls: StillRequest[] = [];
  const settle: { ok(): void; fail(): void }[] = [];
  const fetch = vi.fn((r: StillRequest) => {
    calls.push(r);
    return new Promise<ImageBitmap>((resolve, reject) => {
      const b = new FakeBitmap(r.width, r.height);
      made.push(b);
      settle.push({ ok: () => resolve(b), fail: () => reject(new Error('main said no')) });
    });
  });
  const answer = async (i: number): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0); // let a fetch that is queued behind a promise start
    settle[i]?.ok();
    await vi.advanceTimersByTimeAsync(0);
  };
  const fail = async (i: number): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0);
    settle[i]?.fail();
    await vi.advanceTimersByTimeAsync(0);
  };
  return { fetch, calls, made, answer, fail };
}

/** A project of `tracks` and `clips` (already pointing at `assets`) with its index, at 1080x1920. */
export function projectOf(assets: MediaAsset[], tracks: Track[], clips: Clip[]) {
  const project = makeProject({ assets, tracks, clips, settings: { ...makeProject().settings, width: W, height: H } });
  return { project, idx: buildTimelineIndex(project) };
}
export { makeClip };
