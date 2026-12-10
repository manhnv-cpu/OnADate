// The preview cache key (tester gap OP10-OP18): a change of ANY style field draws the text again. Without it the preview would keep
// showing the old colour/font/size after the user changed it, with every other test green.
import { describe, expect, it, vi } from 'vitest';
import type { ProjectV1, TextStyle } from '@shared/project/project-types';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { overlayBitmapsAt } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';
import { FRAME, S, useFakeBitmaps, withText } from './overlay-pass-harness';

vi.mock('../../../../src/renderer/text-rasterizer/rasterize-text', () => ({
  rasterizeText: vi.fn(async (i: { text: string }) => ({ width: 100 + i.text.length, height: 20 })),
}));

useFakeBitmaps();

const BASE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.08, color: '#FFFFFFFF', background: null, align: 'center', bold: false, outlinePx: 3 };
const CHANGES: [keyof TextStyle, Partial<TextStyle>][] = [
  ['fontId', { fontId: 'noto-serif' }],
  ['sizeRel', { sizeRel: 0.09 }],
  ['color', { color: '#FF0000FF' }],
  ['background', { background: '#00000099' }],
  ['align', { align: 'left' }],
  ['outlinePx', { outlinePx: 4 }],
  ['bold', { bold: true }],
];
const styled = (p: ProjectV1, style: TextStyle): ProjectV1 => ({ ...p, textOverlays: p.textOverlays.map((o) => ({ ...o, style })) });

describe('overlayPass cache key', () => {
  it.each(CHANGES)('test_overlayPass_changing_%s_rasterizes_again', async (_field, change) => {
    // Arrange: the text drawn once with the base style
    const { project } = withText([['abc', 0, 2 * S]]);
    const before = styled(project, BASE);
    await overlayBitmapsAt(before, buildTimelineIndex(before), 0, FRAME);
    // Act: the same text with one style field changed
    const after = styled(project, { ...BASE, ...change });
    await overlayBitmapsAt(after, buildTimelineIndex(after), 0, FRAME);
    // Assert: a second drawing, with the new style
    expect(rasterizeText).toHaveBeenCalledTimes(2);
    expect(vi.mocked(rasterizeText).mock.calls[1]?.[0].style).toEqual({ ...BASE, ...change });
  });
});
