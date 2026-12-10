import type { InspectorSection } from '../inspector/inspector-section-types';
import { audioSectionApplies } from './audio-actions';
import { AudioInspector } from './AudioInspector';

// Order 10: the first clip section (text is 20, subtitles 30). Another clip section (effects) must use its own id and order.
const section: InspectorSection = { id: 'audio', order: 10, appliesTo: audioSectionApplies, Component: AudioInspector };
export default section;
