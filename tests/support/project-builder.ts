// Deterministic builders for project data in tests. Ids are sequential uuid-shaped strings (unique per process).
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type {
  Clip,
  MediaAsset,
  ProjectV1,
  SubtitleCue,
  TextOverlay,
  TextStyle,
  Track,
  TrackKind,
  Transition,
} from '@shared/project/project-types';

let counter = 0;
export function nextId(): string {
  counter += 1;
  return `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`;
}

export const DEFAULT_STYLE: TextStyle = {
  fontId: 'be-vietnam-pro',
  sizeRel: 0.06,
  color: '#FFFFFFFF',
  background: null,
  align: 'center',
  bold: false,
  outlinePx: 2,
};

export function makeProject(o: Partial<ProjectV1> = {}): ProjectV1 {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: nextId(),
    name: 'Test project',
    createdAt: '2026-11-13T00:00:00.000Z',
    updatedAt: '2026-11-13T00:00:00.000Z',
    settings: { aspect: '16:9', width: 1920, height: 1080, fps: 30, sampleRate: 48000 },
    assets: [],
    tracks: [],
    clips: [],
    textOverlays: [],
    subtitleCues: [],
    transitions: [],
    lastExport: null,
    ...o,
  };
}

export function makeAsset(o: Partial<MediaAsset> = {}): MediaAsset {
  const durationUs = 10_000_000;
  const id = o.id ?? nextId();
  return {
    id,
    kind: 'video',
    originalPath: `/media/${id}.mp4`,
    relativePath: null,
    fingerprint: { sizeBytes: 1_000_000, headTailSha256: 'a'.repeat(64), durationUs },
    probe: { durationUs, width: 1920, height: 1080, fpsNum: 30, fpsDen: 1, isVfr: false, rotation: 0, videoCodec: 'h264', audioCodec: 'aac', hasAudio: true, sampleRate: 48000, channels: 2 },
    ...o,
  };
}

export function makeTrack(kind: TrackKind, o: Partial<Track> = {}): Track {
  return { id: nextId(), kind, order: 0, name: `${kind} track`, muted: false, locked: false, hidden: false, gainDb: 0, subtitleStyle: kind === 'subtitle' ? DEFAULT_STYLE : null, ...o };
}

export function makeClip(o: Pick<Clip, 'trackId' | 'assetId'> & Partial<Clip>): Clip {
  return {
    id: nextId(),
    timelineStartUs: 0,
    sourceInUs: 0,
    sourceOutUs: 4_000_000,
    gainDb: 0,
    audioEnabled: true,
    detachedFromClipId: null,
    fadeInUs: 0,
    fadeOutUs: 0,
    effects: [],
    ...o,
  };
}

export function makeTextOverlay(o: Pick<TextOverlay, 'trackId'> & Partial<TextOverlay>): TextOverlay {
  return { id: nextId(), timelineStartUs: 0, durationUs: 2_000_000, text: 'Xin chào', style: DEFAULT_STYLE, position: { x: 0.5, y: 0.5, anchor: 'center' }, ...o };
}

export function makeCue(o: Pick<SubtitleCue, 'trackId'> & Partial<SubtitleCue>): SubtitleCue {
  return { id: nextId(), startUs: 0, endUs: 2_000_000, text: 'Phụ đề', ...o };
}

export function makeTransition(o: Pick<Transition, 'trackId'> & Partial<Transition>): Transition {
  return { id: nextId(), kind: 'crossfade', fromClipId: null, toClipId: null, durationUs: 500_000, ...o };
}
