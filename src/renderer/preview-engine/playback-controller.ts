// Transport state machine of the preview engine: position, play/pause, seek supersession, the animation-frame loop and
// capture. It owns no DOM or GPU object (clock, renderer, audio, animation frames are injected), so unit tests use fakes.
import type { Fps } from '@shared/time';
import type { PlaybackClock } from './clock';
import { captureWithRetry } from './capture-retry';
import { createFrameFailures } from './frame-failures';
import { renderPlayFrame } from './play-frame';
import type { PlayFrameRenderer } from './play-frame';
import type { createFrameStats } from './frame-stats';

export interface ControllerDeps {
  clock: PlaybackClock;
  stats: ReturnType<typeof createFrameStats>;
  audio: { resume(): Promise<unknown> };
  renderer: PlayFrameRenderer & {
    capture(t: number, width: number, height: number): Promise<string>;
  };
  raf: { request(cb: () => void): number; cancel(id: number): void };
  /** Error CODE only (never a message or data); the engine decides where it goes. */
  report(code: string): void;
  onTime?(us: number): void;
  onEnded?(): void;
}

export function createPlaybackController(deps: ControllerDeps) {
  const { clock, stats, audio, renderer, raf } = deps;
  let hasProject = false;
  let fps: Fps = 30;
  let durationUs = 0;
  let posUs = 0;
  let playing = false;
  let seekSeq = 0; // every seek / play / pause bumps it; an older async step that finds a newer number gives up
  let rafId = 0;
  let emittedSlot = -1;
  let disposed = false;
  const failures = createFrameFailures(deps.report);

  const clampUs = (us: number): number => Math.min(durationUs, Math.max(0, Math.round(us)));
  const renderUs = (us: number): number => Math.min(us, Math.max(0, durationUs - 1)); // at the very end: the last frame of the final clip

  /** Park everything on `us` (paused), wait for the frames, draw. False when superseded, disposed, failed or a frame did not arrive in time. Never rejects. */
  async function settle(us: number, seq: number): Promise<boolean> {
    if (disposed) return false;
    try {
      const t = renderUs(us);
      const res = renderer.sync(t, false);
      const ready = await Promise.all(res.pending);
      if (seq !== seekSeq || disposed) return false;
      await renderer.draw(t, res.active);
      return ready.every(Boolean);
    } catch {
      failures.settleFailed();
      return false;
    }
  }

  function schedule(): void {
    if (rafId === 0 && !disposed) rafId = raf.request(tick);
  }
  /** One frame failed: it was counted and reported; when it keeps failing, stop cleanly and tell the UI. */
  function frameFailed(code: 'PREVIEW_FRAME_FAILED' | 'PREVIEW_GL_LOST'): void {
    if (!failures.frameFailed(code) || !playing) return;
    playing = false;
    seekSeq += 1;
    posUs = clock.stop();
    stats.stop();
    deps.onEnded?.(); // the UI flips to paused; the playhead stays where the frames stopped
    deps.onTime?.(posUs);
  }

  function tick(): void {
    rafId = 0;
    if (disposed || !clock.isRunning()) return;
    const now = clock.nowUs();
    if (now >= durationUs) return endPlayback();
    posUs = now;
    const slot = Math.floor((now * fps) / 1_000_000);
    if (slot !== emittedSlot) {
      emittedSlot = slot;
      deps.onTime?.(now);
    }
    renderPlayFrame(renderer, now, {
      drawn: (outcome) => {
        failures.frameDrawn();
        stats.tick(now, outcome.fresh, outcome.wanted);
      },
      failed: (code) => {
        stats.miss(now);
        frameFailed(code);
      },
    });
    if (playing) schedule(); // the loop survives a failing frame; frameFailed() cleared `playing` when it gave up
  }
  function endPlayback(): void {
    playing = false;
    clock.stop();
    stats.stop();
    posUs = durationUs;
    deps.onEnded?.(); // before the time write: a store still saying "playing" would be answered with play()
    deps.onTime?.(posUs);
    void settle(posUs, ++seekSeq);
  }

  async function seek(us: number): Promise<void> {
    if (disposed) return;
    const seq = ++seekSeq;
    posUs = clampUs(us);
    if (!hasProject) return;
    const wasRunning = clock.isRunning();
    if (wasRunning) clock.stop();
    await settle(posUs, seq);
    // `playing`, not `wasRunning`: a seek during play()'s audio resume supersedes play()'s own start, so this seek must start the clock (M1).
    if (seq === seekSeq && playing && !disposed) {
      clock.start(posUs);
      if (wasRunning) stats.discontinuity(posUs);
      else stats.start(posUs);
      emittedSlot = -1;
      schedule();
    }
  }

  function pause(): void {
    if (!playing) return;
    playing = false;
    const seq = ++seekSeq;
    if (clock.isRunning()) posUs = clock.stop();
    stats.stop();
    deps.onTime?.(posUs);
    void settle(posUs, seq);
  }

  function play(): void {
    if (disposed || playing || !hasProject || durationUs <= 0) return;
    playing = true;
    if (posUs >= durationUs) {
      posUs = 0;
      deps.onTime?.(0);
    }
    const seq = ++seekSeq;
    void audio
      .resume()
      .then(() => settle(posUs, seq))
      .then(() => {
        if (seq !== seekSeq || !playing || disposed) return;
        clock.start(posUs);
        stats.start(posUs);
        emittedSlot = -1;
        schedule();
      });
  }

  async function captureFrame(us: number, width: number, height: number): Promise<string> {
    if (disposed) throw new Error('PREVIEW_DISPOSED');
    if (!hasProject) throw new Error('PREVIEW_NO_PROJECT');
    pause();
    return captureWithRetry({
      isDisposed: () => disposed,
      begin: () => {
        posUs = clampUs(us);
        return ++seekSeq;
      },
      isCurrent: (seq) => seq === seekSeq,
      settle: (seq) => settle(posUs, seq),
      capture: () => renderer.capture(renderUs(posUs), width, height),
    });
  }

  return {
    configure(next: { hasProject: boolean; durationUs: number; fps: Fps }): void {
      hasProject = next.hasProject;
      durationUs = next.durationUs;
      fps = next.fps;
    },
    refresh(): void {
      if (disposed) return;
      posUs = clampUs(posUs);
      if (!clock.isRunning()) void seek(posUs);
    },
    seek,
    play,
    pause,
    captureFrame,
    getTimeUs: () => posUs,
    isPlaying: () => playing,
    renderErrors: failures.total,
    dispose(): void {
      disposed = true;
      seekSeq += 1;
      if (rafId !== 0) raf.cancel(rafId);
    },
  };
}
