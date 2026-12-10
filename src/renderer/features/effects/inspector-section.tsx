import type { InspectorSection } from '../inspector/inspector-section-types';
import { EffectsInspector } from './EffectsInspector';

// Order 5: first, before the audio section (10): the picture comes before the sound for a video clip (P14e). Shows for a clip on a video track (colour adjust, FR-023; transitions, FR-024/025).
const section: InspectorSection = {
  id: 'effects',
  order: 5,
  appliesTo: (s, p) => s.kind === 'clip' && p.tracks.some((t) => t.kind === 'video' && p.clips.some((c) => c.id === s.id && c.trackId === t.id)),
  Component: EffectsInspector,
};
export default section;
