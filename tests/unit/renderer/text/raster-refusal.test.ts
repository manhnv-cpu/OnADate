// Readable messages for the `raster-*` refusals of export:start (owner addition A). The reasons are the closed list of export-raster-check.ts.
import { describe, expect, it } from 'vitest';
import { catalog } from '../../../../src/renderer/i18n/i18n';
import { rasterRefusalKey } from '../../../../src/renderer/features/text/raster-refusal';

const REASONS = ['raster-unknown-ref', 'raster-duplicate', 'raster-missing', 'raster-not-png', 'raster-size-mismatch', 'raster-too-large'];

describe('rasterRefusal', () => {
  it('test_rasterRefusal_every_reason_main_can_give_has_a_message_in_both_languages', () => {
    // Arrange + Act
    const keys = REASONS.map(rasterRefusalKey);
    // Assert: a key for each, and the key exists in vi and en
    expect(keys.every((k) => k !== null)).toBe(true);
    expect(keys.filter((k): k is string => k !== null).filter((k) => !(k in catalog.vi) || !(k in catalog.en))).toEqual([]);
  });

  it('test_rasterRefusal_groups_the_reasons_by_what_the_user_can_do', () => {
    // Arrange + Act
    const table = Object.fromEntries(REASONS.map((r) => [r, rasterRefusalKey(r)]));
    // Assert: renderer and main disagree on the list (a bug) · the picture is unusable · too large
    expect(table).toEqual({
      'raster-unknown-ref': 'text.raster.refused.mismatch',
      'raster-duplicate': 'text.raster.refused.mismatch',
      'raster-missing': 'text.raster.refused.mismatch',
      'raster-not-png': 'text.raster.refused.invalid',
      'raster-size-mismatch': 'text.raster.refused.invalid',
      'raster-too-large': 'text.raster.refused.tooLarge',
    });
  });

  it('test_rasterRefusal_other_reasons_and_no_reason_are_not_text_picture_refusals', () => {
    expect(rasterRefusalKey('exists')).toBeNull();
    expect(rasterRefusalKey('too-many-inputs')).toBeNull();
    expect(rasterRefusalKey(null)).toBeNull();
    expect(rasterRefusalKey('constructor')).toBeNull(); // not looked up on the prototype
  });
});
