// One frame of playback: put the pool and audio on the clock's time and draw. Outcomes are reported through hooks so the
// controller owns the failure policy. A lost GL context is a failure too (R-5): draw() then answers false instead of
// rejecting, and playback must not run for ever over a black canvas.
import type { Active, DrawOutcome } from './frame-renderer';

export interface PlayFrameRenderer {
  isLost(): boolean;
  sync(t: number, playing: boolean): { active: Active; pending: Promise<boolean>[] };
  draw(t: number, active: Active): Promise<DrawOutcome>;
}
export interface PlayFrameHooks {
  drawn(outcome: DrawOutcome): void;
  failed(code: 'PREVIEW_FRAME_FAILED' | 'PREVIEW_GL_LOST'): void;
}

export function renderPlayFrame(renderer: PlayFrameRenderer, now: number, hooks: PlayFrameHooks): void {
  try {
    const lost = renderer.isLost();
    const res = renderer.sync(now, true); // pool and audio keep following the clock even without a picture
    if (lost) return hooks.failed('PREVIEW_GL_LOST');
    renderer.draw(now, res.active).then(hooks.drawn, () => hooks.failed('PREVIEW_FRAME_FAILED'));
  } catch {
    hooks.failed('PREVIEW_FRAME_FAILED');
  }
}
