// Shared fixtures of the still-frames cache and scheduling tests: a still-frames store over a fetch whose answers the test controls.
import { vi } from 'vitest';
import { createStillFrames } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { makeAsset } from '../../../support/project-builder';

export const S = 1_000_000;
export const asset = makeAsset();
export const req = (sourceUs: number, o: Partial<StillRequest> = {}): StillRequest => ({ asset, sourceUs, fps: 30, width: 1920, height: 1080, ...o });
export type Fake = ImageBitmap & { close: ReturnType<typeof vi.fn> };

export function setup(cap = 4) {
  const made: Fake[] = [];
  const pending: { req: StillRequest; resolve(): void; reject(): void }[] = [];
  const fetch = vi.fn(
    (r: StillRequest) =>
      new Promise<ImageBitmap>((resolve, reject) => {
        const b = { width: r.width, height: r.height, close: vi.fn() } as Fake;
        made.push(b);
        pending.push({ req: r, resolve: () => resolve(b), reject: () => reject(new Error('main said no')) });
      }),
  );
  const stills = createStillFrames({ fetch, debounceMs: 200, cap });
  const settle = async (): Promise<void> => {
    await vi.advanceTimersByTimeAsync(0);
  };
  /** Resolves the oldest unanswered fetch. */
  const answer = async (i: number): Promise<void> => {
    pending[i]?.resolve();
    await settle();
  };
  return { stills, fetch, made, pending, settle, answer };
}
