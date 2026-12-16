// T-110 F3: the new-project dialog and the export dialog have a vi and en label for every aspect and every export preset.
import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS } from '../../../src/shared/export-presets';
import { PROJECT_ASPECTS } from '../../../src/shared/project/project-aspects';
import { aspectLabelKey } from '../../../src/renderer/features/project/aspect-label-keys';
import { catalog } from '../../../src/renderer/i18n/i18n';

describe('aspect and preset labels', () => {
  it('test_i18n_every_aspect_has_a_label_in_vi_and_en', () => {
    for (const aspect of Object.keys(PROJECT_ASPECTS) as (keyof typeof PROJECT_ASPECTS)[]) {
      // Arrange
      const key = aspectLabelKey(aspect);
      // Act + Assert: the label names the ratio, in both languages
      expect(catalog.vi[key], `${key} vi`).toContain(aspect);
      expect(catalog.en[key], `${key} en`).toContain(aspect);
    }
    expect(catalog.vi[aspectLabelKey('4:3')]).toBe('4:3 (ngang)');
    expect(catalog.vi[aspectLabelKey('1:1')]).toBe('1:1 (vuông)');
    expect(catalog.vi[aspectLabelKey('4:5')]).toBe('4:5 (dọc)');
    expect(catalog.vi[aspectLabelKey('16:9')]).toBe('16:9 (ngang)'); // existing keys keep their text
    expect(catalog.vi[aspectLabelKey('9:16')]).toBe('9:16 (dọc)');
  });

  it('test_i18n_every_export_preset_has_a_label_in_vi_and_en', () => {
    for (const id of Object.keys(EXPORT_PRESETS)) {
      expect(catalog.vi[`export.preset.${id}`], `${id} vi`).toContain('{size}');
      expect(catalog.en[`export.preset.${id}`], `${id} en`).toContain('{size}');
    }
  });
});
