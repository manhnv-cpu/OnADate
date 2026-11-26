// P10 replaces the body: text overlays and burned subtitles drawn on `baseLabel` for the frames of window `w` (PNG inputs trimmed to
// the window, `enable` times local to the segment). Until then nothing is drawn and the base picture passes through.
import type { ExportCompileInput } from '../export-compiler-types';
import type { GraphBuilder } from '../export-compiler-types';
import type { SegmentWindow } from '../segment-plan';

export function addTextOverlays(_g: GraphBuilder, baseLabel: string, _i: ExportCompileInput, _w: SegmentWindow): string {
  return baseLabel;
}
