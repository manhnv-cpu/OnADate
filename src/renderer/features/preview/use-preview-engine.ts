// Mounts the preview engine on a canvas and bridges it to the stores: playbackStore (play/pause/seek from the transport, the
// ruler and the keys) drives the engine, and the engine writes the playhead back while it plays.
import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { ProjectV1 } from '@shared/project/project-types';
import { createPreviewEngine } from '../../preview-engine/preview-engine';
import type { PreviewEngineHandle } from '../../preview-engine/preview-engine';
import type { DerivedInfo } from '../../state/derived-store';
import { playbackStore } from '../../state/playback-store';
import { setMountedEngine } from './engine-registry';
import { connectPlaybackBridge } from './playback-bridge';

export function usePreviewEngine(canvasRef: RefObject<HTMLCanvasElement | null>, project: ProjectV1, derived: ReadonlyMap<string, DerivedInfo>): void {
  const engineRef = useRef<PreviewEngineHandle | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const bridge: { current: ReturnType<typeof connectPlaybackBridge> | null } = { current: null };
    const engine = createPreviewEngine(canvas, { onTime: (us) => bridge.current?.onTime(us), onEnded: () => bridge.current?.onEnded() });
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
