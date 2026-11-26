// Snapshot for the e2e debug hook (compiled out of release builds together with the hook that calls it).
import type { MediaAsset } from '@shared/project/project-types';
import type { DerivedInfo } from '../state/derived-store';
import type { AudioEngine } from './audio-engine';
import type { PreviewDebugInfo } from './engine-types';
import type { GlCompositor } from './gl-compositor';
import type { VideoPool } from './video-pool';

export function debugSnapshot(p: { projectId: string; assets: MediaAsset[]; derived: ReadonlyMap<string, DerivedInfo>; pool: VideoPool<HTMLVideoElement>; audio: AudioEngine; gl: GlCompositor; maxElements: number; positionUs: number; renderErrors: number }): PreviewDebugInfo {
  const decoder = p.pool.decoderTotals();
  return {
    projectId: p.projectId,
    assetsWithProxy: p.assets.filter((a) => p.derived.get(a.id)?.proxyUrl).length,
    poolElements: p.pool.elementCount(),
    poolLive: p.pool.liveCount(),
    maxElements: p.maxElements,
    audioState: p.audio.state(),
    audioSources: p.audio.sourceCount(),
    glErrors: p.gl.errorCount(),
    contextLost: p.gl.isLost(),
    playFailures: p.pool.playFailures(),
    decoderFramesPresented: decoder.presented,
    decoderFramesDropped: decoder.dropped,
    decoderFramesByClip: p.pool.decoderByClip(),
    positionUs: p.positionUs,
    renderErrors: p.renderErrors,
  };
}
