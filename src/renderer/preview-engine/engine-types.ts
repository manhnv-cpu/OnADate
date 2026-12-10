// Public types of the preview engine (phase 07 Interfaces) plus the optional extras of this implementation.
import type { ProjectV1 } from '@shared/project/project-types';
import type { DerivedInfo } from '../state/derived-store';
import type { FetchStill } from './still-frames';

export interface PreviewEngine {
  setProject(p: ProjectV1, derived: Map<string, DerivedInfo>): void;
  play(): void;
  pause(): void;
  seek(us: number): Promise<void>;
  captureFrame(us: number, width: number, height: number): Promise<string>;
  getStats(): { fps: number; presented: number; dropped: number };
  dispose(): void;
}
export interface PreviewEngineOptions {
  /** Playhead while playing (once per project frame) and when playback stops. */
  onTime?(us: number): void;
  onEnded?(): void;
  mediaHost?: HTMLElement;
  /**
   * Phase 09a: decodes one frame of the ORIGINAL media at the size given (main, media:stillFrame). With it a paused position sharpens after
   * a debounce and captureFrame always draws stills (failure = PREVIEW_STILL_FAILED). Without it the preview is proxy-only, as in P07.
   */
  fetchStill?: FetchStill;
}
export interface PreviewDebugInfo {
  projectId: string;
  assetsWithProxy: number;
  poolElements: number;
  poolLive: number;
  maxElements: number;
  audioState: string;
  audioSources: number;
  glErrors: number;
  contextLost: boolean;
  playFailures: number;
  /** Frames the browser's decoder presented (requestVideoFrameCallback) and dropped (getVideoPlaybackQuality), summed over every clip so far. */
  decoderFramesPresented: number;
  decoderFramesDropped: number;
  /** The same two counts per clip id: a stalled track must not be averaged away by a healthy one (AC-015, code review M-2). */
  decoderFramesByClip: Record<string, { presented: number; dropped: number }>;
  positionUs: number;
  /** Frames or captures that threw inside the engine (each also reported once by code). */
  renderErrors: number;
  /** Stills main could not decode (the proxy picture stays on screen). Set by the engine; optional because engine-debug.ts (not part of phase 09a) builds the rest. */
  stillErrors?: number;
}
export type PreviewEngineHandle = PreviewEngine & { getTimeUs(): number; isPlaying(): boolean; debug(): PreviewDebugInfo };
