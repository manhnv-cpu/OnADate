import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS } from '@shared/export-presets';
import { STILL_MAX_PIXELS } from '@shared/export-compiler/still-frame-pass';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import type { ProjectAspect } from '@shared/project/project-aspects';

const ratioOf = (a: ProjectAspect): number => {
  const [w, h] = a.split(':').map(Number);
  return (w ?? 0) / (h ?? 1);
};

describe('project aspects', () => {
  it('test_projectAspects_sizes_are_even_and_match_ratio', () => {
    // Arrange
    const entries = Object.entries(PROJECT_ASPECTS) as [ProjectAspect, { width: number; height: number }][];
    // Act + Assert
    expect(entries.map(([a]) => a).sort()).toEqual(['16:9', '1:1', '4:3', '4:5', '9:16']);
    for (const [aspect, { width, height }] of entries) {
      expect(width % 2).toBe(0);
      expect(height % 2).toBe(0);
      const [rw, rh] = aspect.split(':').map(Number);
      expect(width * (rh ?? 0)).toBe(height * (rw ?? 0)); // exact ratio, no rounding
      expect(width / height).toBeCloseTo(ratioOf(aspect), 10);
    }
    expect(PROJECT_ASPECTS['4:3']).toEqual({ width: 1440, height: 1080 });
    expect(PROJECT_ASPECTS['1:1']).toEqual({ width: 1080, height: 1080 });
    expect(PROJECT_ASPECTS['4:5']).toEqual({ width: 1080, height: 1350 });
  });

  it('test_projectAspects_every_aspect_has_a_1080_preset', () => {
    // Arrange
    const presets = Object.values(EXPORT_PRESETS);
    // Act + Assert
    for (const aspect of Object.keys(PROJECT_ASPECTS) as ProjectAspect[]) {
      const has1080 = presets.some((p) => p.aspect === aspect && (p.height === 1080 || p.width === 1080));
      expect(has1080, aspect).toBe(true);
    }
  });

  it('test_projectAspects_every_size_fits_the_still_frame_pixel_cap', () => {
    // Arrange + Act + Assert: preview stills (media:stillFrame) refuse width*height above STILL_MAX_PIXELS; a bigger aspect must raise the cap first
    for (const [aspect, { width, height }] of Object.entries(PROJECT_ASPECTS)) expect(width * height, aspect).toBeLessThanOrEqual(STILL_MAX_PIXELS);
    for (const preset of Object.values(EXPORT_PRESETS)) expect(preset.width * preset.height, preset.id).toBeLessThanOrEqual(STILL_MAX_PIXELS);
  });
});
