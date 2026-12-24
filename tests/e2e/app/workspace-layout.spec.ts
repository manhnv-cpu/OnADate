// P14d (UI-06): the preview gets at least half of the window at 1440x900, the panels float on the frame (8 px gap, 12 px radius), the
// status bar shows data only (no panel heading, at most 28 px), a clip that is selected AND focused shows both rings, and the trim
// handles stay invisible until the clip is selected or hovered. Fix round 1 (M2): an audio clip (with its waveform) shows the selected and
// the invalid state too; the audio colour rule is :has(.timeline-wave), so only a clip that has the waveform proves the state rules win over it.
import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { ProjectV1 } from '../../../src/shared/project/project-types';
import { dropAssetOnTrack } from '../integration/integration-helpers';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath, importFixtures } from '../support/media-import';
import { dispose, hook, itemLocator, makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
const scene = makeScene();
test.beforeEach(async () => {
  launched = await launchApp();
  await openProject(launched.page, scene.project);
});
test.afterEach(async () => {
  await dispose(launched);
});

/** Sets the content size and waits for the width; the OS may cap the height at the display's work area (805 px on a 900 px laptop screen), which UI-06 (a width rule) does not need. */
async function resize(width: number, height: number): Promise<void> {
  const { app, page } = launched;
  await app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0]?.setContentSize(w ?? 0, h ?? 0), [width, height]);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width);
}
const css = (page: Page, selector: string, props: string[]): Promise<Record<string, string>> =>
  page.locator(selector).first().evaluate((el, names) => Object.fromEntries(names.map((n) => [n, getComputedStyle(el).getPropertyValue(n)])), props);

test('test_workspace_at_1440_wide_preview_panel_width_ge_half_window', async () => {
  // Arrange: the height asked for (900) is clamped by the display's work area (about 805 px on a 900 px laptop screen), so only the width is asserted
  const { page } = launched;
  await resize(1440, 900);
  // Act
  const box = await page.locator('.panel.preview').boundingBox();
  // Assert: 817.6 px by the plan's budget; at least half of 1440
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(720);
});

test('test_workspace_panels_float_with_8px_gap_and_12px_radius', async () => {
  // Arrange
  const { page } = launched;
  await resize(1440, 900);
  // Act
  const grid = await css(page, '.workspace', ['column-gap', 'row-gap', 'padding-left', 'padding-right', 'padding-bottom']);
  const radii = await page.locator('.workspace > .panel').evaluateAll((els) => els.map((el) => getComputedStyle(el).borderTopLeftRadius));
  // Assert: gutter between panels and to the window edge, every panel rounded
  expect(grid).toEqual({ 'column-gap': '8px', 'row-gap': '8px', 'padding-left': '8px', 'padding-right': '8px', 'padding-bottom': '8px' });
  expect(radii).toHaveLength(4);
  expect(radii.every((r) => r === '12px')).toBe(true);
});

test('test_workspace_at_1100x700_has_no_horizontal_overflow', async () => {
  // Arrange
  const { page } = launched;
  // Act
  await resize(1100, 700);
  // Assert: three columns plus gutters fit the minimum window
  const { scrollWidth, innerWidth } = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
  expect(scrollWidth).toBeLessThanOrEqual(innerWidth);
});

test('test_statusbar_shows_no_panel_heading', async () => {
  // Arrange
  const { page } = launched;
  await resize(1440, 900);
  // Act
  const headings = await page.locator('.statusbar h2').evaluateAll((els) => els.map((el) => getComputedStyle(el).display));
  const height = (await page.locator('.statusbar').boundingBox())?.height ?? 0;
  // Assert: the region names stay as aria-label on the sections, the h2 are not drawn
  expect(headings.length).toBeGreaterThan(0);
  expect(headings.every((d) => d === 'none')).toBe(true);
  expect(height).toBeLessThanOrEqual(28);
  await expect(page.locator('.statusbar section[aria-label]')).toHaveCount(4);
});

test('test_timeline_clip_selected_and_focused_shows_select_border_and_focus_outline', async () => {
  // Arrange
  const { page } = launched;
  const clip = itemLocator(page, scene.clipA.id);
  // Act: keyboard select (focus + Enter) leaves the clip selected and focus-visible
  await clip.focus();
  await page.keyboard.press('Enter');
  // Assert: amber border (selected) and blue outline (focus) at the same time
  await expect(clip).toHaveAttribute('aria-pressed', 'true');
  const style = await clip.evaluate((el) => {
    const s = getComputedStyle(el);
    return { border: s.borderTopColor, outline: s.outlineColor, outlineWidth: s.outlineWidth, outlineStyle: s.outlineStyle, shadow: s.boxShadow };
  });
  expect(style.border).toBe('rgb(242, 181, 68)');
  expect(style.outline).toBe('rgb(138, 180, 255)');
  expect(style.outlineWidth).toBe('2px');
  expect(style.outlineStyle).toBe('solid');
  expect(style.shadow).toContain('rgb(242, 181, 68)');
});

test('test_timeline_trim_handles_hidden_until_selected', async () => {
  // Arrange: the pointer rests at the window corner, no clip is hovered
  const { page } = launched;
  const clip = itemLocator(page, scene.clipA.id);
  const handle = clip.getByTestId('trim-start');
  await page.mouse.move(0, 0);
  // Act / Assert: invisible while the clip is not selected, then visible once it is
  await expect(handle).toHaveCSS('opacity', '0');
  await clip.focus();
  await page.keyboard.press('Enter');
  await expect(handle).toHaveCSS('opacity', '1');
});

test('test_timeline_trim_handle_still_receives_pointer_events_while_transparent', async () => {
  // Arrange: clip B is not selected and the pointer rests at the window corner (a real cursor over B would hover it), so its handle is at opacity 0
  const { page } = launched;
  const handle = itemLocator(page, scene.clipB.id).getByTestId('trim-end');
  await page.mouse.move(0, 0);
  await expect(handle).toHaveCSS('opacity', '0');
  // Act: ask the browser which element is at the handle's centre
  const box = await handle.boundingBox();
  const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x ?? 0, y ?? 0)?.getAttribute('data-testid') ?? null, [(box?.x ?? 0) + (box?.width ?? 0) / 2, (box?.y ?? 0) + (box?.height ?? 0) / 2]);
  // Assert: a transparent handle is still the hit target (trimming by drag keeps working)
  expect(hit).toBe('trim-end');
});

/** Imports a real WAV into the open scene and drops it on A1: the clip gets its waveform canvas once the peaks file exists. */
async function addAudioClipWithWaveform(): Promise<Locator> {
  const { page } = launched;
  const wav = 'sine-1khz-10s.wav';
  await importFixtures(launched, [wav]);
  const a1 = scene.project.tracks.find((t) => t.kind === 'audio');
  const assetId = async (): Promise<string | undefined> => (await hook<ProjectV1 | null>(page, 'getProject'))?.assets.find((a) => a.originalPath === fixturePath(wav))?.id;
  await expect.poll(assetId, { timeout: 30_000 }).toBeDefined();
  await expect(page.locator('.media-bin-job')).toHaveCount(0, { timeout: 60_000 });
  await dropAssetOnTrack(page, (await assetId()) ?? '', a1?.id ?? '');
  const clip = page.locator('[data-testid="timeline-item"]:has(.timeline-wave)');
  await expect(clip).toHaveCount(1, { timeout: 30_000 });
  return clip;
}
const borderOf = (clip: Locator): Promise<{ border: string; shadow: string; outlineStyle: string }> =>
  clip.evaluate((el) => {
    const s = getComputedStyle(el);
    return { border: s.borderTopColor, shadow: s.boxShadow, outlineStyle: s.outlineStyle };
  });

test('test_timeline_audio_clip_selected_shows_select_border_and_unselected_keeps_audio_edge', { tag: '@media' }, async () => {
  // Arrange
  const { page } = launched;
  const clip = await addAudioClipWithWaveform();
  await page.mouse.move(0, 0);
  // Act / Assert: --a-edge while idle (the :has rule works), --select once selected (the state wins on audio whatever the source order)
  expect((await borderOf(clip)).border).toBe('rgb(82, 184, 146)');
  await clip.focus();
  await page.keyboard.press('Enter');
  await expect(clip).toHaveAttribute('aria-pressed', 'true');
  const selected = await borderOf(clip);
  expect(selected.border).toBe('rgb(242, 181, 68)');
  expect(selected.shadow).toContain('rgb(242, 181, 68)');
});

test('test_timeline_audio_and_video_clip_data_invalid_shows_danger_border_not_outline', { tag: '@media' }, async () => {
  // Arrange: drag-session.ts toggles this attribute on the dragged element while the drop target is not free
  const { page } = launched;
  const audio = await addAudioClipWithWaveform();
  const video = itemLocator(page, scene.clipA.id);
  await page.mouse.move(0, 0);
  // Act / Assert: idle clip, then invalid; and an invalid clip that is also selected (a clip being dragged is selected) stays danger
  for (const clip of [audio, video]) {
    await clip.evaluate((el) => el.toggleAttribute('data-invalid', true));
    const invalid = await borderOf(clip);
    expect(invalid.border).toBe('rgb(255, 162, 148)');
    expect(invalid.outlineStyle).toBe('none');
    await clip.evaluate((el) => el.classList.add('selected'));
    expect((await borderOf(clip)).border).toBe('rgb(255, 162, 148)');
  }
});
