// beto-cli `validate`: the JSON pointer of the field a ConstraintViolation (project-constraints.ts) is about. The constraint checker names
// the entity only; an agent that fixes a project needs the field, so the mapping lives here (one place, no change to the shared checker).
import type { ConstraintCode, ConstraintViolation } from '@shared/project/project-constraints';
import type { ProjectV1 } from '@shared/project/project-types';

type Collection = 'clips' | 'transitions' | 'textOverlays' | 'subtitleCues';
const COLLECTIONS: Collection[] = ['clips', 'transitions', 'textOverlays', 'subtitleCues'];

// The field that carries the problem, per code (and per collection for ZERO_LENGTH: each entity has its own "length" field).
const FIELD: Record<Exclude<ConstraintCode, 'REF_MISSING' | 'ZERO_LENGTH' | 'TIMELINE_TOO_LONG'>, string> = {
  CLIP_OVERLAP: 'timelineStartUs',
  SOURCE_RANGE_INVALID: 'sourceOutUs',
  FADE_TOO_LONG: 'fadeInUs',
  TRANSITION_TOO_LONG: 'durationUs',
};
const LENGTH_FIELD: Record<Collection, string> = { clips: 'sourceOutUs', transitions: 'durationUs', textOverlays: 'durationUs', subtitleCues: 'endUs' };

function locate(p: ProjectV1, entityId: string): { collection: Collection; index: number } | null {
  for (const collection of COLLECTIONS) {
    const index = p[collection].findIndex((e) => e.id === entityId);
    if (index >= 0) return { collection, index };
  }
  return null;
}

export function constraintFieldPath(v: ConstraintViolation, p: ProjectV1): string {
  if (v.code === 'TIMELINE_TOO_LONG') return '/clips';
  const at = locate(p, v.entityId);
  if (!at) return '/'; // an id the document does not list (cannot happen for a schema-valid project)
  const root = `/${at.collection}/${at.index}`;
  if (v.code === 'REF_MISSING') return root;
  return `${root}/${v.code === 'ZERO_LENGTH' ? LENGTH_FIELD[at.collection] : FIELD[v.code]}`;
}
