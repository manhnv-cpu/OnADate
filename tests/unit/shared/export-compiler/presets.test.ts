import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS, QUALITY_MAP, presetMatchesAspect } from '@shared/export-presets';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';

describe('export presets', () => {
  it('test_presets_vertical1080_on_16x9_not_allowed', () => {
    // Arrange + Act + Assert
    expect(presetMatchesAspect('vertical1080', '16:9')).toBe(false);
    expect(presetMatchesAspect('vertical1080', '9:16')).toBe(true);
    expect(presetMatchesAspect('1080p', '9:16')).toBe(false);
    expect(presetMatchesAspect('720p', '16:9')).toBe(true);
  });

  it('test_presets_sizes_are_even_and_ratio_matches_their_aspect', () => {
    // Arrange + Act
    const presets = Object.values(EXPORT_PRESETS);
    // Assert: every preset has the exact ratio of its aspect (replaces the old `width > height` rule)
    for (const p of presets) {
      expect(p.width % 2).toBe(0);
      expect(p.height % 2).toBe(0);
      const [rw, rh] = p.aspect.split(':').map(Number);
      expect(p.width * (rh ?? 0)).toBe(p.height * (rw ?? 0));
    }
    expect(EXPORT_PRESETS['720p']).toMatchObject({ width: 1280, height: 720 });
    expect(EXPORT_PRESETS.vertical1080).toMatchObject({ width: 1080, height: 1920 });
    // the 1080 preset of each aspect is the project size of that aspect
    expect(EXPORT_PRESETS['1080p']).toMatchObject(PROJECT_ASPECTS['16:9']);
    expect(EXPORT_PRESETS['1080p-4x3']).toMatchObject(PROJECT_ASPECTS['4:3']);
    expect(EXPORT_PRESETS['1080p-1x1']).toMatchObject(PROJECT_ASPECTS['1:1']);
    expect(EXPORT_PRESETS['1080p-4x5']).toMatchObject(PROJECT_ASPECTS['4:5']);
  });

  it('test_presets_4x3_ids_sizes', () => {
    // Arrange + Act + Assert
    expect(EXPORT_PRESETS['720p-4x3']).toEqual({ id: '720p-4x3', width: 960, height: 720, aspect: '4:3' });
    expect(EXPORT_PRESETS['1080p-4x3']).toEqual({ id: '1080p-4x3', width: 1440, height: 1080, aspect: '4:3' });
    expect(presetMatchesAspect('720p-4x3', '4:3')).toBe(true);
    expect(presetMatchesAspect('720p-4x3', '16:9')).toBe(false);
    expect(Object.keys(QUALITY_MAP).sort()).toEqual(Object.keys(EXPORT_PRESETS).sort());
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
