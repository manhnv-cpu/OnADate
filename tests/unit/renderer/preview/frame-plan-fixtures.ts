// Shared builders of the preview unit tests: a project index plus a "derived" map and a fake media element.
import type { Clip, ProjectV1, Track } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import type { TimelineIndex } from '@shared/project/timeline-index';
import type { PoolElement } from '../../../../src/renderer/preview-engine/video-pool';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

export const urlOf = (assetId: string): string => `beto-media://local/proxies/${assetId}.mp4`;

export interface Built {
  project: ProjectV1;
  idx: TimelineIndex;
  derived: Map<string, { proxyUrl?: string }>;
  tracks: Track[];
  clips: Clip[];
  assetId: string;
}

/** One asset, the given tracks, and clips described as [trackIndex, startUs, sourceInUs, durationUs]. */
export function build(trackKinds: ('video' | 'audio')[], clipSpecs: [number, number, number, number][], projectOver: Partial<ProjectV1> = {}): Built {
  const asset = makeAsset();
  const tracks = trackKinds.map((kind, i) => makeTrack(kind, { order: i, name: `${kind}${i}` }));
  const clips = clipSpecs.map(([ti, start, srcIn, dur]) => makeClip({ trackId: tracks[ti]?.id ?? '', assetId: asset.id, timelineStartUs: start, sourceInUs: srcIn, sourceOutUs: srcIn + dur }));
  const project = makeProject({ assets: [asset], tracks, clips, ...projectOver });
  return { project, idx: buildTimelineIndex(project), derived: new Map([[asset.id, { proxyUrl: urlOf(asset.id) }]]), tracks, clips, assetId: asset.id };
}

export class FakeEl implements PoolElement {
  src = '';
  private position = 0;
  paused = true;
  seeking = false;
  readyState = 4;
  playCalls = 0;
  /** Every value assigned to currentTime (a seek), in order. */
  seeks: number[] = [];
  get currentTime(): number {
    return this.position;
  }
  set currentTime(v: number) {
    this.position = v;
    this.seeks.push(v);
  }
  /** The media clock moving by itself while playing: not a seek. */
  advanceTo(seconds: number): void {
    this.position = seconds;
  }
  play(): Promise<void> {
    this.playCalls += 1;
    this.paused = false;
    return Promise.resolve();
  }
  pause(): void {
    this.paused = true;
  }
  removeAttribute(name: string): void {
    if (name === 'src') this.src = '';
  }
  /** What the browser reports for the current source; load() starts a new source, so it resets. */
  droppedByDecoder = 0;
  load(): void {
    this.droppedByDecoder = 0;
  }
  getVideoPlaybackQuality(): { droppedVideoFrames: number; totalVideoFrames: number } {
    return { droppedVideoFrames: this.droppedByDecoder, totalVideoFrames: 0 };
  }
  private frameCallbacks: ((now: number, metadata: { mediaTime: number }) => void)[] = [];
  requestVideoFrameCallback(cb: (now: number, metadata: { mediaTime: number }) => void): number {
    this.frameCallbacks.push(cb);
    return this.frameCallbacks.length;
  }
  /** The decoder presented a frame whose timestamp is `mediaTime` seconds. */
  presentFrame(mediaTime: number): void {
    for (const cb of this.frameCallbacks.splice(0)) cb(0, { mediaTime });
  }
}
