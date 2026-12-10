// P14a fix round 1 (H1, M1, Q1): the control states are checked on computed style, because the stylesheet has rules of different
// specificity (a text grep on app.css was green while reduced motion did nothing). Each test puts a probe element into the page, reads
// its computed style, and removes it, so the state does not depend on which dialog the app happens to show.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose, makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

type Probe = { tag: string; attrs: Record<string, string>; props: string[] };

/** Computed value of each CSS property on a throw-away element appended to <body>. */
function readStyle(page: Page, probe: Probe): Promise<Record<string, string>> {
  return page.evaluate(({ tag, attrs, props }) => {
    const el = document.createElement(tag);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    document.body.append(el);
    const cs = getComputedStyle(el);
    const out = Object.fromEntries(props.map((p) => [p, cs.getPropertyValue(p)]));
    el.remove();
    return out;
  }, probe);
}

test('test_reducedMotion_reduce_turns_off_button_dialog_and_progress_motion', async () => {
  // Arrange: the three motion sources with the most specific rules: field/button transition, dialog pop-in, bin progress width
  const { page } = launched;
  const button: Probe = { tag: 'button', attrs: {}, props: ['transition-duration'] };
  const dialog: Probe = { tag: 'section', attrs: { role: 'dialog', 'aria-modal': 'true' }, props: ['animation-name'] };
  const fill: Probe = { tag: 'span', attrs: { class: 'media-bin-progress-fill' }, props: ['transition-duration'] };
  // Act 1: motion allowed
  const before = [await readStyle(page, button), await readStyle(page, dialog), await readStyle(page, fill)];
  // Assert 1: the probes see the tokens' motion (so the reduced-motion check below cannot pass for lack of a rule)
  expect(before[0]?.['transition-duration']).toContain('0.12s');
  expect(before[1]?.['animation-name']).toBe('dialog-in');
  expect(before[2]?.['transition-duration']).toBe('0.18s');
  // Act 2: the user asks for reduced motion
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const after = [await readStyle(page, button), await readStyle(page, dialog), await readStyle(page, fill)];
  // Assert 2: no transition time, no animation
  expect(after[0]?.['transition-duration']).toBe('0s');
  expect(after[1]?.['animation-name']).toBe('none');
  expect(after[2]?.['transition-duration']).toBe('0s');
});

test('test_field_aria_invalid_text_input_without_tx_field_wrapper_gets_danger_border', async () => {
  // Arrange: an invalid text input outside .tx-field (text.css has its own rule inside it), as a later inspector field would be
  const { page } = launched;
  // Act
  const style = await readStyle(page, { tag: 'input', attrs: { type: 'text', 'aria-invalid': 'true' }, props: ['border-top-color'] });
  // Assert: --danger (#FFA294), not --line-strong
  expect(style['border-top-color']).toBe('rgb(255, 162, 148)');
});

test('test_dialog_alertdialog_with_aria_modal_pops_in_like_dialog', async () => {
  // Arrange / Act: the recovery prompt and the close guard are role="alertdialog"
  const style = await readStyle(launched.page, { tag: 'section', attrs: { role: 'alertdialog', 'aria-modal': 'true' }, props: ['animation-name'] });
  // Assert
  expect(style['animation-name']).toBe('dialog-in');
});

test('test_pressedToggle_hover_keeps_accent_fill_on_snap_and_track_flag', async () => {
  // Arrange: Snap is on by default; mute V1 so a 14b track flag is pressed too. The unpressed Ripple toggle is the control: it must still get the hover fill.
  const { page } = launched;
  await openProject(page, makeScene().project);
  const snap = page.getByTestId('timeline-snap');
  const ripple = page.getByTestId('timeline-ripple');
  const flag = page.getByTestId('track-header').first().getByTestId('track-muted');
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no 120 ms colour transition: the first computed read already is the final colour
  await flag.click();
  await expect(flag).toHaveAttribute('aria-pressed', 'true');
  await expect(snap).toHaveAttribute('aria-pressed', 'true');
  // Act / Assert: hovered, a pressed toggle keeps --accent-soft (rgba .14) and --accent-tx, the unpressed one gets --s3 
  await ripple.hover();
  await expect(ripple).toHaveCSS('background-color', 'rgb(47, 44, 41)');
  for (const toggle of [snap, flag]) {
    await toggle.hover();
    await expect(toggle).toHaveCSS('background-color', 'rgba(242, 181, 68, 0.14)');
    await expect(toggle).toHaveCSS('color', 'rgb(242, 181, 68)');
  }
});
