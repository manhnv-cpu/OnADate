import type { ToolbarAction } from '../../app/toolbar-action-types';
import { addTrack, deleteSelected, splitSelectedAtPlayhead } from './timeline-actions';

const hasItem = (kind: string | undefined): boolean => kind === 'clip' || kind === 'textOverlay' || kind === 'subtitleCue';

// Orders 30+: after Undo/Redo (10, 20). Snap, ripple and zoom are labelled controls in the timeline panel (they have a state to show).
const actions: ToolbarAction[] = [
  { id: 'timeline.split', order: 30, labelKey: 'timeline.split', isEnabled: (s) => s.project !== null && s.selection?.kind === 'clip', run: () => void splitSelectedAtPlayhead() },
  { id: 'timeline.delete', order: 40, labelKey: 'timeline.delete', isEnabled: (s) => s.project !== null && hasItem(s.selection?.kind), run: () => void deleteSelected() },
  { id: 'timeline.addTrack.video', order: 50, labelKey: 'timeline.addTrack.video', isEnabled: (s) => s.project !== null, run: () => void addTrack('video') },
  { id: 'timeline.addTrack.audio', order: 51, labelKey: 'timeline.addTrack.audio', isEnabled: (s) => s.project !== null, run: () => void addTrack('audio') },
  { id: 'timeline.addTrack.text', order: 52, labelKey: 'timeline.addTrack.text', isEnabled: (s) => s.project !== null, run: () => void addTrack('text') },
  { id: 'timeline.addTrack.subtitle', order: 53, labelKey: 'timeline.addTrack.subtitle', isEnabled: (s) => s.project !== null, run: () => void addTrack('subtitle') },
];
export default actions;
