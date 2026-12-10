// The pure part of the text rasterizer: line breaking at 90% of the frame width and the size of the tight, even picture. The font
// metrics are injected, so this runs without a canvas; the real drawing is covered by tests/e2e/text/rasterizer.spec.ts.
import { describe, expect, it } from 'vitest';
import { layoutText, outlineWidthPx } from '../../../../src/renderer/text-rasterizer/text-layout';
import type { LayoutInput, LineMetrics } from '../../../../src/renderer/text-rasterizer/text-layout';

/** 10 px per character, ascent 30 (40 for a line with "Ặ"), descent 8 (12 for a line with "g"). */
const measure = (s: string): LineMetrics => ({ width: s.length * 10, ascent: s.includes('Ặ') ? 40 : 30, descent: s.includes('g') ? 12 : 8 });
const base: Omit<LayoutInput, 'text'> = { px: 40, frameWidth: 1000, frameHeight: 1000, outlinePx: 0, hasBackground: false, align: 'center' };
const lay = (text: string, over: Partial<typeof base> = {}) => layoutText({ ...base, ...over, text }, measure);
const texts = (text: string, over: Partial<typeof base> = {}) => lay(text, over)?.lines.map((l) => l.text);

describe('textLayout', () => {
  it('test_textLayout_wraps_words_at_90_percent_of_the_frame_width', () => {
    // Arrange: limit = 900 px = 90 characters; two words of 50 characters do not fit on one line (101 > 90)
    const a = 'a'.repeat(50);
    const b = 'b'.repeat(50);
    // Act + Assert
    expect(texts(`${a} ${b}`)).toEqual([a, b]);
    expect(texts(`${'a'.repeat(44)} ${'b'.repeat(45)}`)).toEqual([`${'a'.repeat(44)} ${'b'.repeat(45)}`]); // exactly 90: stays on one line
    expect(texts(`${'a'.repeat(44)} ${'b'.repeat(46)}`)).toHaveLength(2); // 91: breaks
  });

  it('test_textLayout_breaks_a_word_longer_than_the_limit_by_characters', () => {
    // Arrange + Act
    const lines = texts('x'.repeat(200)) ?? [];
    // Assert: 90 + 90 + 20
    expect(lines.map((l) => l.length)).toEqual([90, 90, 20]);
  });

  it('test_textLayout_keeps_explicit_newlines_and_drops_blank_lines_at_both_ends', () => {
    expect(texts('\n\nxin chào\n\nbạn\n')).toEqual(['xin chào', '', 'bạn']);
    expect(texts('a\r\nb')).toEqual(['a', 'b']);
  });

  it('test_textLayout_blank_text_has_no_layout', () => {
    expect(lay('')).toBeNull();
    expect(lay(' \n ​ ')).toBeNull();
  });

  it('test_textLayout_box_is_even_and_tight_to_the_ink_of_the_lines', () => {
    // Arrange: one line of 7 characters = 70 px wide; ink 30 above + 8 below the baseline = 38 high; 1 px margin each side
    const l = lay('abcdefh'); // no 'g': descent 8
    // Assert: 70 + 2 = 72 wide, 38 + 2 = 40 high
    expect([l?.width, l?.height]).toEqual([72, 40]);
    expect(l?.lines[0]?.baseline).toBe(31); // margin + ascent
  });

  it('test_textLayout_an_odd_size_rounds_up_to_the_next_even_number', () => {
    // Arrange: advance 33 + 2 = 35 wide, ink 30 + 7 = 37 + 2 = 39 high
    const l = layoutText({ ...base, text: 'a' }, () => ({ width: 33, ascent: 30, descent: 7 }));
    // Assert
    expect([l?.width, l?.height]).toEqual([36, 40]);
  });

  it('test_textLayout_a_taller_glyph_makes_a_taller_box', () => {
    // Arrange + Act
    const plain = lay('A');
    const tall = lay('Ặ');
    // Assert: ascent 40 vs 30 (the picture is cropped to the ink, so the stacked diacritics count)
    expect((tall?.height ?? 0) - (plain?.height ?? 0)).toBe(10);
  });

  it('test_textLayout_second_line_adds_one_line_pitch_and_both_lines_share_the_box', () => {
    // Arrange + Act: the line pitch is 1.25 x px = 50
    const one = lay('abc');
    const two = lay('abc\nabc');
    // Assert
    expect((two?.height ?? 0) - (one?.height ?? 0)).toBe(50);
    expect(two?.lines.map((l) => l.baseline)).toEqual([31, 81]);
  });

  it('test_textLayout_outline_and_background_widen_the_box_on_every_side', () => {
    // Arrange: outline 3 px outwards; background padding = 0.3 x px = 12 px
    const plain = lay('abcdefg');
    const outlined = lay('abcdefg', { outlinePx: 3 });
    const boxed = lay('abcdefg', { hasBackground: true });
    // Assert: margin 1 -> 3 (outline) and 1 -> 12 (background)
    expect([outlined?.width, outlined?.height]).toEqual([(plain?.width ?? 0) + 4, (plain?.height ?? 0) + 4]);
    expect([boxed?.width, boxed?.height]).toEqual([(plain?.width ?? 0) + 22, (plain?.height ?? 0) + 22]);
  });

  it('test_textLayout_outline_is_px_at_a_1080_high_frame_and_scales_with_the_frame_height', () => {
    // Arrange: outline 6 (px at 1080 high, owner decision D2) on frames 1080, 360 and 2160 high
    const margin = (frameHeight: number) => (lay('abcdefg', { outlinePx: 6, frameHeight })?.width ?? 0) - (lay('abcdefg', { frameHeight })?.width ?? 0);
    // Act + Assert: margin 1 -> 6 at 1080 (+10), 1 -> 2 at 360 (+2), 1 -> 12 at 2160 (+22)
    expect([margin(1080), margin(360), margin(2160)]).toEqual([10, 2, 22]);
    expect([outlineWidthPx(3, 1080), outlineWidthPx(3, 720), outlineWidthPx(3, 360), outlineWidthPx(0, 720)]).toEqual([3, 2, 1, 0]);
    expect(Object.is(outlineWidthPx(2.7, 1080), 2.7)).toBe(true); // a 1080 frame draws exactly what it drew before
  });

  it('test_textLayout_box_width_is_clamped_to_the_frame_when_the_outline_widens_it', () => {
    // Arrange: 9 characters (90 px, the wrap limit of a 100 px frame) with a 1080-relative outline of 10 px on a 1080 high frame
    const l = lay('x'.repeat(9), { frameWidth: 100, frameHeight: 1080, outlinePx: 10 });
    // Assert: 90 + 2 x 10 = 110 would overflow; the picture is the frame's width, never more (main refuses a wider one)
    expect(l?.width).toBe(100);
  });

  it('test_textLayout_alignment_moves_the_shorter_line_inside_the_box', () => {
    // Arrange: "abcdefgh" 80 px and "ab" 20 px, margin 1 -> box 82 wide
    const x = (align: 'left' | 'center' | 'right') => lay('abcdefgh\nab', { align })?.lines.map((l) => l.x);
    // Assert
    expect(x('left')).toEqual([1, 1]);
    expect(x('center')).toEqual([1, 31]);
    expect(x('right')).toEqual([1, 61]);
  });

  it('test_textLayout_box_never_exceeds_the_frame', () => {
    // Arrange: a frame 100 wide (limit 90 px = 9 characters) and 120 high; the text breaks into 11 lines 50 px apart
    const l = lay('x'.repeat(60) + '\n1\n2\n3\n4', { frameWidth: 100, frameHeight: 120 });
    // Assert: even and inside the frame
    expect(l?.width).toBeLessThanOrEqual(100);
    expect(l?.height).toBeLessThanOrEqual(120);
    expect((l?.width ?? 1) % 2).toBe(0);
    expect((l?.height ?? 1) % 2).toBe(0);
  });
});
