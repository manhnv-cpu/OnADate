// A blank project (phase 03): 2 video, 2 audio, 1 text and 1 subtitle track, no media. Schema v1, ids from crypto.randomUUID.
import type { Fps } from '@shared/time';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type { ProjectV1, TextStyle, Track, TrackKind } from '@shared/project/project-types';

export interface NewProjectOptions {
  name: string;
  aspect: '16:9' | '9:16';
  fps: Fps;
}

const SUBTITLE_STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.05, color: '#FFFFFFFF', background: '#00000099', align: 'center', bold: false, outlinePx: 0 };
const TRACK_LAYOUT: { kind: TrackKind; name: string }[] = [
  { kind: 'video', name: 'V1' },
  { kind: 'video', name: 'V2' },
  { kind: 'audio', name: 'A1' },
  { kind: 'audio', name: 'A2' },
  { kind: 'text', name: 'T1' },
  { kind: 'subtitle', name: 'S1' },
];
export const DEFAULT_PROJECT_NAME = 'Untitled';

export function createNewProject(o: NewProjectOptions): ProjectV1 {
  const vertical = o.aspect === '9:16';
  const tracks: Track[] = TRACK_LAYOUT.map((t, order) => ({
    id: crypto.randomUUID(),
    kind: t.kind,
    order,
    name: t.name,
    muted: false,
    locked: false,
    hidden: false,
    gainDb: 0,
    subtitleStyle: t.kind === 'subtitle' ? { ...SUBTITLE_STYLE } : null,
  }));
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: crypto.randomUUID(),
    name: o.name.trim() || DEFAULT_PROJECT_NAME,
    createdAt: now,
    updatedAt: now,
    settings: { aspect: o.aspect, width: vertical ? 1080 : 1920, height: vertical ? 1920 : 1080, fps: o.fps, sampleRate: 48000 },
    assets: [],
    tracks,
    clips: [],
    textOverlays: [],
    subtitleCues: [],
    transitions: [],
    lastExport: null,
  };
}
