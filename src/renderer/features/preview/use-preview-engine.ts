// Mounts the preview engine on a canvas and bridges it to the stores: playbackStore (play/pause/seek from the transport, the
// ruler and the keys) drives the engine, and the engine writes the playhead back while it plays.
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { ProjectV1 } from '@shared/project/project-types';
import { createPreviewEngine } from '../../preview-engine/preview-engine';
import type { PreviewEngineHandle } from '../../preview-engine/preview-engine';
import type { FetchStill } from '../../preview-engine/still-frames';
import { api } from '../../api';
import type { DerivedInfo } from '../../state/derived-store';
import { playbackStore } from '../../state/playback-store';
import { setMountedEngine } from './engine-registry';
import { connectPlaybackBridge } from './playback-bridge';

/**
 * Phase 09a: one frame of the ORIGINAL media from main as an ImageBitmap. The RGBA bytes are NOT premultiplied and not colour-converted
 * (`premultiplyAlpha: 'none'`, `colorSpaceConversion: 'none'`): the compositor uploads them as they are, as the export's own pixels.
 * Removing this option from `createPreviewEngine` below turns the feature off (proxy-only preview, as in P07).
 */
export const fetchStill: FetchStill = async (req) => {
  const r = await api.invoke('media:stillFrame', req);
  if (!r.ok) throw new Error(r.error.code); // the code only: the proxy picture stays, the engine counts it
  const { width, height, rgba } = r.data;
  // the reply must be the picture that was asked for: another size would be drawn full-frame as if it were right
  if (width !== req.width || height !== req.height || !(rgba.buffer instanceof ArrayBuffer) || rgba.byteLength !== width * height * 4) throw new Error('PREVIEW_STILL_BAD_PAYLOAD');
  const pixels = new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength), width, height);
  return createImageBitmap(pixels, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
};

export function usePreviewEngine(canvasRef: RefObject<HTMLCanvasElement | null>, project: ProjectV1, derived: ReadonlyMap<string, DerivedInfo>): void {
  const engineRef = useRef<PreviewEngineHandle | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bridge: { current: ReturnType<typeof connectPlaybackBridge> | null } = { current: null };
    const engine = createPreviewEngine(canvas, { onTime: (us) => bridge.current?.onTime(us), onEnded: () => bridge.current?.onEnded(), fetchStill });
    bridge.current = connectPlaybackBridge(engine, playbackStore);
    engineRef.current = engine;
    setMountedEngine({ engine, markSynced: (us) => bridge.current?.markSynced(us) });
    return () => {
      bridge.current?.dispose();
      setMountedEngine(null);
      engineRef.current = null;
      engine.dispose();
    };
  }, [canvasRef]);

  useEffect(() => {
    engineRef.current?.setProject(project, new Map(derived));
  }, [project, derived]);
}
