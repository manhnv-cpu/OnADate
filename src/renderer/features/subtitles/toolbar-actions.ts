import type { ToolbarAction } from '../../app/toolbar-action-types';
import { subtitleFlow } from './subtitle-actions';
import { useSubtitleUi } from './subtitle-ui-store';

// One import or export at a time (subtitle-flow drops a second click), so both buttons look busy while either runs.
const useSubtitleBusy = (): boolean => useSubtitleUi((s) => s.busy !== null);

// Group 'srt': icon only below 1280 px.
const actions: ToolbarAction[] = [
  { id: 'subtitles.import', order: 61, labelKey: 'subtitles.import', group: 'srt', icon: 'srt-in', iconOnly: 'narrow', isEnabled: (s) => s.project !== null, useBusy: useSubtitleBusy, run: () => subtitleFlow.importSrt() },
  { id: 'subtitles.export', order: 62, labelKey: 'subtitles.export', group: 'srt', icon: 'srt-out', iconOnly: 'narrow', isEnabled: (s) => s.project !== null, useBusy: useSubtitleBusy, run: () => subtitleFlow.exportSrt() },
];
export default actions;
