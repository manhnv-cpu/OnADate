// Styles used when nothing says otherwise. A new text starts with the default font (`be-vietnam-pro`, OQ-007); a subtitle track made
// by the timeline has the same style as DEFAULT_SUBTITLE_STYLE (timeline-commands.ts), and a track without one draws with it too.
// `outlinePx` is pixels at a 1080-high frame (owner decision D2): 3 is 3 px in a 1080p export, 2 px at 720p, scaled the same on screen.
import type { TextStyle } from '@shared/project/project-types';

export const DEFAULT_TEXT_STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.08, color: '#FFFFFFFF', background: null, align: 'center', bold: true, outlinePx: 3 };
export const DEFAULT_SUBTITLE_STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.05, color: '#FFFFFFFF', background: '#00000099', align: 'center', bold: false, outlinePx: 0 };
