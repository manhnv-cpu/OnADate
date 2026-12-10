import type { InspectorSection } from '../inspector/inspector-section-types';
import { SubtitleInspector } from './SubtitleInspector';

// Order 30: after the text section (20). Shows for a subtitle track and for a cue.
const section: InspectorSection = {
  id: 'subtitles',
  order: 30,
  appliesTo: (s, p) => s.kind === 'subtitleCue' || (s.kind === 'track' && p.tracks.some((t) => t.id === s.id && t.kind === 'subtitle')),
  Component: SubtitleInspector,
};
export default section;
