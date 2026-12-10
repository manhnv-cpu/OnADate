import type { InspectorSection } from '../inspector/inspector-section-types';
import { TextInspector } from './TextInspector';

// Order 20: after the clip sections (10), before the subtitle section (30).
const section: InspectorSection = { id: 'text', order: 20, appliesTo: (s) => s.kind === 'textOverlay', Component: TextInspector };
export default section;
