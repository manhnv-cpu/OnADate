// M3 + L-b: every refusal the store can give has a message in both languages, unknown codes fall back to a generic one,
// and the track-header glyphs are translated.
import { describe, expect, it } from 'vitest';
import { catalog } from '../../../../src/renderer/i18n/i18n';
import { rejectNoticeKey } from '../../../../src/renderer/features/timeline/timeline-actions';
import type { ConstraintCode } from '../../../../src/shared/project/project-constraints';

const CODES: ConstraintCode[] = ['REF_MISSING', 'CLIP_OVERLAP', 'SOURCE_RANGE_INVALID', 'TRANSITION_TOO_LONG', 'FADE_TOO_LONG', 'TIMELINE_TOO_LONG', 'ZERO_LENGTH'];

describe('timeline notices and labels', () => {
  it('test_notice_every_constraint_code_has_vi_and_en_message', () => {
    for (const code of CODES) {
      for (const locale of ['vi', 'en'] as const) expect(catalog[locale][`timeline.notice.rejected.${code}`], `${locale} ${code}`).toBeTruthy();
    }
  });

  it('test_notice_unknown_or_missing_code_falls_back_to_generic_key', () => {
    expect(rejectNoticeKey({ violations: [{ code: 'SOMETHING_NEW' }] })).toBe('timeline.notice.rejected');
    expect(rejectNoticeKey({ violations: [] })).toBe('timeline.notice.rejected');
    expect(rejectNoticeKey(undefined)).toBe('timeline.notice.rejected');
    expect(rejectNoticeKey({ violations: [{ code: 'CLIP_OVERLAP' }] })).toBe('timeline.notice.rejected.CLIP_OVERLAP');
  });

  it('test_trackHeader_glyphs_are_localised_short_labels_in_both_languages', () => {
    for (const flag of ['muted', 'locked', 'hidden']) {
      const vi = catalog.vi[`timeline.track.glyph.${flag}`];
      const en = catalog.en[`timeline.track.glyph.${flag}`];
      expect(vi && en).toBeTruthy();
      expect(vi?.length).toBeLessThanOrEqual(3);
      expect(en?.length).toBeLessThanOrEqual(3);
    }
    expect(catalog.vi['timeline.track.glyph.locked']).not.toBe(catalog.en['timeline.track.glyph.locked']);
  });
});
