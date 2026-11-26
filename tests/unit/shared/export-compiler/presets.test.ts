import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS, QUALITY_MAP, presetMatchesAspect } from '@shared/export-presets';

describe('export presets', () => {
  it('test_presets_vertical1080_on_16x9_not_allowed', () => {
    // Arrange + Act + Assert
    expect(presetMatchesAspect('vertical1080', '16:9')).toBe(false);
    expect(presetMatchesAspect('vertical1080', '9:16')).toBe(true);
    expect(presetMatchesAspect('1080p', '9:16')).toBe(false);
    expect(presetMatchesAspect('720p', '16:9')).toBe(true);
  });

  it('test_presets_sizes_are_even_and_match_their_aspect', () => {
    // Arrange + Act
    const presets = Object.values(EXPORT_PRESETS);
    // Assert
    for (const p of presets) {
      expect(p.width % 2).toBe(0);
      expect(p.height % 2).toBe(0);
      expect(p.width > p.height).toBe(p.aspect === '16:9');
    }
    expect(EXPORT_PRESETS['720p']).toMatchObject({ width: 1280, height: 720 });
    expect(EXPORT_PRESETS.vertical1080).toMatchObject({ width: 1080, height: 1920 });
  });

  it('test_qualityMap_high_args_differ_from_low', () => {
    // Arrange + Act
    const [low, mid, high] = QUALITY_MAP['1080p'];
    // Assert: h264_videotoolbox with a growing -q:v
    expect(low).not.toEqual(high);
    expect(mid).not.toEqual(high);
    for (const args of [low, mid, high]) expect(args.slice(0, 2)).toEqual(['-c:v', 'h264_videotoolbox']);
    const q = (a: string[]): number => Number(a[a.indexOf('-q:v') + 1]);
    expect([q(low), q(mid), q(high)]).toEqual([45, 60, 70]);
  });
});
