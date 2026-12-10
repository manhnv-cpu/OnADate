// P14b (UI-05): the UI icon set. Every IconName has drawing content, and none carries a colour literal: the colour is currentColor,
// so a button's text colour (and its aria-pressed accent) tints the icon. <Icon> renders a decorative inline SVG tagged with its name.
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { ICON_PATHS, Icon } from '../../../../src/renderer/app/icons';
import type { IconName } from '../../../../src/renderer/app/icons';

const NAMES: IconName[] = [
  'new', 'open', 'save', 'saveas', 'import', 'undo', 'redo', 'split', 'trash', 'text', 'srt-in', 'srt-out', 'export', 'play', 'pause', 'back', 'fwd',
  'spk', 'spk-off', 'lock', 'unlock', 'eye', 'eye-off', 'magnet', 'ripple', 'zin', 'zout', 'plus', 'x', 'warn', 'reset', 'detach', 'film', 'cc', 'music', 'settings',
];
const SHAPE = /<(path|line|rect|circle|polyline)\b/;

describe('ui icon set', () => {
  it('test_icons_every_IconName_has_non_empty_path', () => {
    // Arrange: the 36 names of the phase contract (35 of P14b + 'settings' of P14h); Act: look each one up
    const keys = Object.keys(ICON_PATHS).sort();
    // Assert: same set, each with a drawn shape
    expect(keys).toEqual([...NAMES].sort());
    for (const name of NAMES) expect(ICON_PATHS[name], name).toMatch(SHAPE);
  });

  it('test_icons_paths_have_no_fill_colour_literal', () => {
    for (const name of NAMES) {
      const body = ICON_PATHS[name];
      expect(body, name).not.toContain('#');
      expect(body, name).not.toMatch(/rgba?\(/);
      expect(body, name).not.toMatch(/\b(fill|stroke)=/);
    }
  });

  it('test_icons_Icon_renders_decorative_svg_with_data_icon_and_size', () => {
    // Arrange / Act
    const html = renderToStaticMarkup(createElement(Icon, { name: 'play', size: 20 }));
    // Assert: hidden from assistive tech (the button carries the name), tagged for tests, 16-grid viewBox scaled to the size
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('data-icon="play"');
    expect(html).toContain('viewBox="0 0 16 16"');
    expect(html).toContain('width="20"');
  });

  it('test_icons_transport_shapes_are_filled_and_line_icons_are_stroked', () => {
    // Arrange: the four solid transport shapes (demo `svg.i.fill`) and a sample of line drawings
    const filledNames: IconName[] = ['play', 'pause', 'back', 'fwd'];
    const strokedNames: IconName[] = ['spk', 'spk-off', 'lock', 'unlock', 'eye', 'eye-off', 'export', 'x'];
    // Act / Assert: dropping any of the four from FILLED turns it into a hollow outline and fails here
    for (const name of filledNames) {
      const html = renderToStaticMarkup(createElement(Icon, { name }));
      expect(html, name).toContain('fill="currentColor"');
      expect(html, name).toContain('stroke="none"');
    }
    for (const name of strokedNames) {
      const html = renderToStaticMarkup(createElement(Icon, { name }));
      expect(html, name).toContain('fill="none"');
      expect(html, name).toContain('stroke="currentColor"');
      expect(html, name).toContain('stroke-width="1.5"');
    }
  });
});
