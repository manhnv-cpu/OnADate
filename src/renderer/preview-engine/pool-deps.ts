// What the engine does when the video pool creates, releases and destroys an element: route its sound, and free its GPU
// texture the moment the element goes to another clip (H1: a recycled element must never show the previous clip's picture).
// Kept apart from preview-engine.ts so a unit test can pin it (R-2 of the re-review).
import type { PoolDeps, PoolElement } from './video-pool';

export interface PoolDepsParts<E extends PoolElement> {
  create(): E;
  audio: { attach(el: E): void; detach(el: E): void; setGain(el: E, linear: number): void };
  gl: { releaseTexture(el: E): void };
  /** Takes the element out of the document. */
  remove(el: E): void;
  seek?(el: E, seconds: number): Promise<boolean>;
}

export function buildPoolDeps<E extends PoolElement>(p: PoolDepsParts<E>): PoolDeps<E> {
  return {
    create: p.create,
    onCreate: (el) => p.audio.attach(el),
    onRelease: (el) => {
      p.audio.setGain(el, 0);
      p.gl.releaseTexture(el);
    },
    onDestroy: (el) => {
      p.audio.detach(el);
      p.remove(el);
    },
    seek: p.seek,
  };
}
