// An ImageBitmap for unit tests: only what the preview caches touch (size and close), with `close` as a spy. A class that `implements`
// the DOM interface keeps the shape checked, with no cast.
import { vi } from 'vitest';

export class FakeBitmap implements ImageBitmap {
  readonly close = vi.fn();
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}
