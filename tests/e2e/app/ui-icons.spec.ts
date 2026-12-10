// P14b (UI-05): transport buttons and track flags are SVG icons (no characters), the accessible names stay, flags are 24x24 and the
// icon shape follows aria-pressed, and the timecode is the amber "deck" readout.
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openProject(launched.page, makeScene().project);
});
test.afterEach(async () => {
  await dispose(launched);
});

test('test_transport_buttons_show_svg_icon_and_no_text', async () => {
  // Arrange: a project with clips (the transport is enabled)
  const { page } = launched;
  // Act / Assert: each of the three buttons holds one svg[data-icon], no text, and still has an accessible name
  for (const [id, icon] of [['preview-step-back', 'back'], ['preview-play', 'play'], ['preview-step-forward', 'fwd']] as const) {
    const button = page.getByTestId(id);
    await expect(button.locator('svg[data-icon]')).toHaveCount(1);
    await expect(button.locator(`svg[data-icon="${icon}"]`)).toHaveCount(1);
    expect(((await button.textContent()) ?? '').trim()).toBe('');
    expect((await button.getAttribute('aria-label')) ?? '').not.toBe('');
  }
});

test('test_transport_play_icon_switches_to_pause_when_pressed', async () => {
  // Arrange
  const { page } = launched;
  const play = page.getByTestId('preview-play');
  // Act
  await play.click();
  // Assert: pressed state and the pause shape
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(play.locator('svg[data-icon="pause"]')).toHaveCount(1);
});

test('test_trackHeader_flag_is_24px_and_icon_shape_follows_aria_pressed', async () => {
  // Arrange: the first track-muted flag (V1)
  const { page } = launched;
  const flag = page.getByTestId('track-muted').first();
  // Assert before: 24x24 box, speaker icon
  const box = await flag.boundingBox();
  expect(box?.width).toBeCloseTo(24, 0);
  expect(box?.height).toBeCloseTo(24, 0);
  await expect(flag.locator('svg[data-icon="spk"]')).toHaveCount(1);
  // Act
  await flag.click();
  // Assert after: pressed and the crossed-out speaker
  await expect(flag).toHaveAttribute('aria-pressed', 'true');
  await expect(flag.locator('svg[data-icon="spk-off"]')).toHaveCount(1);
});

test('test_transport_timecode_uses_deck_colours_and_tabular_nums', async () => {
  // Arrange: the expected colours are the computed --deck-* tokens, resolved to rgb through a probe element (so a token tweak is not a test edit)
  const { page } = launched;
  const timecode = page.getByTestId('preview-timecode');
  const token = (name: string, prop: 'color' | 'backgroundColor'): Promise<string> =>
    page.evaluate(
      ([n, p]) => {
        const probe = document.createElement('span');
        probe.style.setProperty(p === 'color' ? 'color' : 'background-color', `var(${n})`);
        document.body.appendChild(probe);
        const value = getComputedStyle(probe)[p];
        probe.remove();
        return value;
      },
      [name, prop] as const,
    );
  const [deckTx, deckBg] = [await token('--deck-tx', 'color'), await token('--deck-bg', 'backgroundColor')];
  // Sanity: the probe really resolved the tokens (an unresolved var would give the inherited body colour / transparent)
  expect(deckTx).toMatch(/^rgb\(/);
  expect(deckBg).toMatch(/^rgb\(/);
  expect(deckTx).not.toBe(deckBg);
  // Assert: --deck-tx text on --deck-bg, tabular figures
  await expect(timecode).toHaveCSS('color', deckTx);
  await expect(timecode).toHaveCSS('background-color', deckBg);
  expect(await timecode.evaluate((el) => getComputedStyle(el).fontVariantNumeric)).toContain('tabular-nums');
});
