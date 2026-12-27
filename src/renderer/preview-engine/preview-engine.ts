// Preview engine (P07). Playback: the audio clock gives timeline time; each animation frame the renderer resolves the clips
// at that time, the pool seeks/plays/prerolls `<video>` elements, sound goes through Web Audio and WebGL2 draws the layers.
// Paused: seek() parks the elements on the exact frame, waits until it is presented, then draws once.
// The visible API is PreviewEngine (engine-types.ts); `getTimeUs`, `isPlaying` and `debug` are extras for the panel and test hooks.
import type { ProjectV1 } from '@shared/project/project-types';
import { buildTimelineIndex, timelineDurationUs } from '@shared/project/timeline-index';
import type { TimelineIndex } from '@shared/project/timeline-index';
import type { Fps } from '@shared/time';
import type { DerivedInfo } from '../state/derived-store';
import { createAudioEngine } from './audio-engine';
import { fitCanvasBacking } from './canvas-size';
import { createPlaybackClock } from './clock';
import { debugSnapshot } from './engine-debug';
import type { PreviewEngineHandle, PreviewEngineOptions } from './engine-types';
import { maxPoolElements } from './frame-plan';
import { seekAndWaitForFrame } from './frame-ready';
import { createFrameRenderer } from './frame-renderer';
import { createFrameStats } from './frame-stats';
import { createGlCompositor } from './gl-compositor';
import { createPlaybackController } from './playback-controller';
import { createCodeReporter } from './report-code';
import { createMediaHost, createVideoElement } from './media-host';
import { buildPoolDeps } from './pool-deps';
import { createPreviewStills } from './image-stills';
import { createVideoPool } from './video-pool';

export type { PreviewDebugInfo, PreviewEngine, PreviewEngineHandle, PreviewEngineOptions } from './engine-types';

export function createPreviewEngine(canvas: HTMLCanvasElement, opts: PreviewEngineOptions = {}): PreviewEngineHandle {
  const host = createMediaHost(opts.mediaHost ?? canvas.parentElement ?? document.body);
  const audio = createAudioEngine();
  const clock = createPlaybackClock(() => audio.timeSeconds());
  const stats = createFrameStats(30);
  let project: ProjectV1 | null = null;
  let idx: TimelineIndex | null = null;
  let derived: ReadonlyMap<string, DerivedInfo> = new Map();
  let fps: Fps = 30;
  let maxElements = 0;

  const pool = createVideoPool<HTMLVideoElement>(
    buildPoolDeps<HTMLVideoElement>({
      create: () => createVideoElement(host),
      audio,
      gl: { releaseTexture: (el) => gl.releaseTexture(el) }, // gl is created right below; the pool calls this later
      remove: (el) => el.remove(),
      seek: (el, seconds) => seekAndWaitForFrame(el, seconds, 0.5 / fps),
    }),
  );
  const report = createCodeReporter();
  const gl = createGlCompositor(canvas, {
    onLost: () => report('PREVIEW_GL_CONTEXT_LOST'), // the compositor stops drawing until the context is restored
    onRestored: () => controller.refresh(), // textures and program were rebuilt: draw the current frame again
    onRestoreFailed: () => report('PREVIEW_GL_RESTORE_FAILED'),
  });
  // main runs one still decode at a time and cancels it for a newer request: video stills and pictures take turns (image-stills.ts)
  const caches = opts.fetchStill ? createPreviewStills(opts.fetchStill) : undefined;
  const stills = caches?.stills;
  const images = caches?.images;
  // a still arrived for the paused position on screen: draw it (refresh re-seeks the same position, and the redraw finds the still in the cache)
  const renderer = createFrameRenderer({ canvas, pool, audio, gl, stills, images, onStillReady: () => (clock.isRunning() ? undefined : controller.refresh()) });

  const cssWidth = (): number => canvas.getBoundingClientRect().width;
  const controller = createPlaybackController({
    clock,
    stats,
    audio,
    renderer,
    raf: { request: (cb) => requestAnimationFrame(cb), cancel: (id) => cancelAnimationFrame(id) },
    report,
    onTime: opts.onTime,
    onEnded: opts.onEnded,
  });
  const seek = (us: number): Promise<void> => controller.seek(us);

  const observer = new ResizeObserver(() => {
    if (project && fitCanvasBacking(canvas, project.settings, cssWidth(), window.devicePixelRatio || 1) && !clock.isRunning()) controller.refresh();
  });
  observer.observe(canvas);

  return {
    setProject(p, d) {
      derived = d;
      if (p !== project) {
        project = p;
        idx = buildTimelineIndex(p);
        fps = p.settings.fps;
        stats.setFps(fps);
        maxElements = maxPoolElements(p);
        controller.configure({ hasProject: true, durationUs: timelineDurationUs(p), fps });
        fitCanvasBacking(canvas, p.settings, cssWidth(), window.devicePixelRatio || 1);
      }
      if (project && idx) renderer.setScene({ project, idx, derived, fps, maxElements });
      controller.refresh();
    },
    play: controller.play,
    pause: controller.pause,
    seek,
    captureFrame: controller.captureFrame,
    getStats: () => stats.snapshot(),
    getTimeUs: controller.getTimeUs,
    isPlaying: controller.isPlaying,
    debug: () => ({ ...debugSnapshot({ projectId: project?.id ?? '', assets: project?.assets ?? [], derived, pool, audio, gl, maxElements, positionUs: controller.getTimeUs(), renderErrors: controller.renderErrors() }), stillErrors: stills?.errors() ?? 0 }),
    dispose() {
      controller.dispose();
      observer.disconnect();
      clock.stop();
      caches?.dispose();
      pool.dispose();
      gl.dispose();
      audio.dispose();
      host.remove();
    },
  };
}
