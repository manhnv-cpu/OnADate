// e2e / perf hooks of the preview (compiled out unless BETO_TEST_HOOKS=1, so release builds have no captureFrame access).
import { createPreviewEngine } from '../../preview-engine/preview-engine';
import { playbackStore } from '../../state/playback-store';
import { registerTestHook } from '../../test-hooks/register-test-hooks';
import { getMountedEngine } from './engine-registry';

const EMPTY_DEBUG = { projectId: '', assetsWithProxy: 0, poolElements: 0, poolLive: 0, maxElements: 0, audioState: 'none', audioSources: 0, glErrors: 0, contextLost: false, playFailures: 0, decoderFramesPresented: 0, decoderFramesDropped: 0, positionUs: 0, renderErrors: 0 };
const engine = () => {
  const mounted = getMountedEngine();
  if (!mounted) throw new Error('PREVIEW_NO_ENGINE');
  return mounted;
};
const nextFrame = (): Promise<void> => new Promise((resolve) => requestAnimationFrame(() => resolve()));

registerTestHook('capturePreviewFrame', (us, width, height) => engine().engine.captureFrame(Number(us), Number(width), Number(height)));
/** WEBGL_lose_context of the preview canvas: the real driver-side loss/restore path, not a simulation. A lost context hands out no extension, so it is kept from before the loss. */
let loseExt: WEBGL_lose_context | null = null;
registerTestHook('losePreviewContext', () => {
  const gl = document.querySelector<HTMLCanvasElement>('[data-testid="preview-canvas"]')?.getContext('webgl2');
  loseExt = gl?.getExtension('WEBGL_lose_context') ?? null;
  if (!loseExt) throw new Error('PREVIEW_NO_LOSE_CONTEXT');
  loseExt.loseContext();
});
registerTestHook('restorePreviewContext', () => {
  if (!loseExt) throw new Error('PREVIEW_NO_LOSE_CONTEXT');
  loseExt.restoreContext();
});
/** What React StrictMode does in a dev build: dispose the engine, then build a new one on the same canvas. Throws if the new engine cannot get a working GL context. */
registerTestHook('remountPreviewEngine', () => {
  const canvas = document.querySelector<HTMLCanvasElement>('[data-testid="preview-canvas"]');
  if (!canvas) throw new Error('PREVIEW_NO_CANVAS');
  engine().engine.dispose();
  const next = createPreviewEngine(canvas);
  const info = next.debug();
  next.dispose();
  return { contextLost: info.contextLost, glErrors: info.glErrors };
});
registerTestHook('getPreviewStats', () => engine().engine.getStats());
registerTestHook('getPreviewDebug', () => getMountedEngine()?.engine.debug() ?? EMPTY_DEBUG);
/** A user seek (the playhead moves too), measured until the right frame is drawn and one more animation frame has passed. */
registerTestHook('seekAndWait', async (us) => {
  const { engine: e, markSynced } = engine();
  const target = Math.round(Number(us));
  const started = performance.now();
  const done = e.seek(target);
  markSynced(target);
  playbackStore.seek(target);
  await done;
  await nextFrame();
  return performance.now() - started;
});
