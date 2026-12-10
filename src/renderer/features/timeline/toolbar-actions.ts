import type { ToolbarAction } from '../../app/toolbar-action-types';
import { addTrack, deleteSelected, splitSelectedAtPlayhead } from './timeline-actions';

const hasItem = (kind: string | undefined): boolean => kind === 'clip' || kind === 'textOverlay' || kind === 'subtitleCue';

// The add-track buttons show only their icon below 1280 px (like the toolbar's narrow groups) so the bar stays on one row (T-089); one icon per track kind (film, music, text, cc) tells the four apart without the label.
// Placed on the timeline's control bar (TimelineControls), not the toolbar. Snap, ripple and zoom are controls there too (they have a state to show).
const actions: ToolbarAction[] = [
  { id: 'timeline.split', order: 30, labelKey: 'timeline.split', group: 'edit', icon: 'split', placement: 'timeline', shortcut: 'S', isEnabled: (s) => s.project !== null && s.selection?.kind === 'clip', run: () => void splitSelectedAtPlayhead() },
  { id: 'timeline.delete', order: 40, labelKey: 'timeline.delete', group: 'edit', icon: 'trash', placement: 'timeline', shortcut: 'Delete', isEnabled: (s) => s.project !== null && hasItem(s.selection?.kind), run: () => void deleteSelected() },
  { id: 'timeline.addTrack.video', order: 50, labelKey: 'timeline.addTrack.video', group: 'insert', icon: 'film', placement: 'timeline', iconOnly: 'narrow', isEnabled: (s) => s.project !== null, run: () => void addTrack('video') },
  { id: 'timeline.addTrack.audio', order: 51, labelKey: 'timeline.addTrack.audio', group: 'insert', icon: 'music', placement: 'timeline', iconOnly: 'narrow', isEnabled: (s) => s.project !== null, run: () => void addTrack('audio') },
  { id: 'timeline.addTrack.text', order: 52, labelKey: 'timeline.addTrack.text', group: 'insert', icon: 'text', placement: 'timeline', iconOnly: 'narrow', isEnabled: (s) => s.project !== null, run: () => void addTrack('text') },
  { id: 'timeline.addTrack.subtitle', order: 53, labelKey: 'timeline.addTrack.subtitle', group: 'insert', icon: 'cc', placement: 'timeline', iconOnly: 'narrow', isEnabled: (s) => s.project !== null, run: () => void addTrack('subtitle') },
];
export default actions;
