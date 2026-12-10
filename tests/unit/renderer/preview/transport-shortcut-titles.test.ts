// T-102 (P14b step 6): the transport buttons' tooltip carries the keyboard shortcut. The tooltips are SEPARATE *Title keys; the aria-label
// keys keep their plain text (a screen reader / a test finding a button by name must not hear "(←)"). Key symbols = resolveTransportKey (Space, ArrowLeft, ArrowRight).
import { describe, expect, it } from 'vitest';
import { catalog } from '../../../../src/renderer/i18n/i18n';
import { resolveTransportKey } from '../../../../src/renderer/features/preview/transport-model';

const NO_FOCUS = { editing: false, onButton: false, onRange: false };
const press = (key: string) => resolveTransportKey({ key, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false }, NO_FOCUS);

const TITLES = {
  vi: { playTitle: 'Phát (Space)', pauseTitle: 'Tạm dừng (Space)', stepBackTitle: 'Lùi một khung (←)', stepForwardTitle: 'Tiến một khung (→)' },
  en: { playTitle: 'Play (Space)', pauseTitle: 'Pause (Space)', stepBackTitle: 'Previous frame (←)', stepForwardTitle: 'Next frame (→)' },
} as const;
const ARIA = {
  vi: { play: 'Phát', pause: 'Tạm dừng', stepBack: 'Lùi một khung', stepForward: 'Tiến một khung' },
  en: { play: 'Play', pause: 'Pause', stepBack: 'Previous frame', stepForward: 'Next frame' },
} as const;

describe('transport shortcut titles', () => {
  for (const locale of ['vi', 'en'] as const) {
    it(`test_transportTitles_${locale}_catalog_has_the_shortcut_texts`, () => {
      // Arrange + Act: read the merged catalog
      const got = Object.fromEntries(Object.keys(TITLES[locale]).map((k) => [k, catalog[locale][`preview.${k}`]]));
      // Assert
      expect(got).toEqual(TITLES[locale]);
    });

    it(`test_transportAriaLabels_${locale}_keep_their_plain_text`, () => {
      const got = Object.fromEntries(Object.keys(ARIA[locale]).map((k) => [k, catalog[locale][`preview.${k}`]]));
      expect(got).toEqual(ARIA[locale]);
    });
  }

  it('test_transportKeys_the_hinted_shortcuts_are_the_real_ones', () => {
    // Assert: Space toggles, ArrowLeft/ArrowRight step (the symbols in the titles)
    expect(press(' ')).toBe('toggle');
    expect(press('ArrowLeft')).toBe('stepBack');
    expect(press('ArrowRight')).toBe('stepForward');
  });
});
