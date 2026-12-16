// A blank project (phase 03): 2 video, 2 audio, 1 text and 1 subtitle track, no media. Current schema, ids from crypto.randomUUID.
import type { Fps } from '@shared/time';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import type { ProjectAspect } from '@shared/project/project-aspects';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import type { ProjectV1, Track, TrackKind } from '@shared/project/project-types';
import { DEFAULT_SUBTITLE_STYLE } from '../../text-rasterizer/default-styles';

export interface NewProjectOptions {
  name: string;
  aspect: ProjectAspect;
  fps: Fps;
}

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
  const { width, height } = PROJECT_ASPECTS[o.aspect];
  const tracks: Track[] = TRACK_LAYOUT.map((t, order) => ({
    id: crypto.randomUUID(),
    kind: t.kind,
    order,
    name: t.name,
    muted: false,
    locked: false,
    hidden: false,
    gainDb: 0,
    subtitleStyle: t.kind === 'subtitle' ? { ...DEFAULT_SUBTITLE_STYLE } : null,
  }));
  const now = new Date().toISOString();
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    id: crypto.randomUUID(),
    name: o.name.trim() || DEFAULT_PROJECT_NAME,
    createdAt: now,
    updatedAt: now,
    settings: { aspect: o.aspect, width, height, fps: o.fps, sampleRate: 48000 },
    assets: [],
    tracks,
    clips: [],
    textOverlays: [],
    subtitleCues: [],
    transitions: [],
    lastExport: null,
  };
}
