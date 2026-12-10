// FR-020 / FR-022 in the real app: select a clip, set its gain, its track's gain and its fades in the inspector's audio section,
// see them in the project, and undo them step by step. No toolbar button (D5).
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { currentProject, dispose, itemLocator, makeScene, openProject } from '../timeline/timeline-helpers';
import type { Scene } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
let scene: Scene;

test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
  await openProject(launched.page, scene.project);
  await expect(itemLocator(launched.page, scene.clipA.id)).toBeVisible();
});
test.afterEach(async () => {
  await dispose(launched);
});

const audioOf = async (page: LaunchedApp['page']): Promise<{ gainDb: number; fadeInUs: number; fadeOutUs: number; trackGainDb: number }> => {
  const p = await currentProject(page);
  const clip = p.clips.find((c) => c.id === scene.clipA.id);
  return { gainDb: clip?.gainDb ?? NaN, fadeInUs: clip?.fadeInUs ?? NaN, fadeOutUs: clip?.fadeOutUs ?? NaN, trackGainDb: p.tracks.find((t) => t.id === scene.v1.id)?.gainDb ?? NaN };
};

test('test_audio_inspector_clip_gain_minus6_and_fade_1s_saved_and_undo_restores', async () => {
  // Arrange: select clip A (4 s, with sound) on V1: the audio section appears; clip B and the toolbar are not touched
  const page = launched.page;
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  await expect(page.getByTestId('audio-inspector')).toBeVisible();
  expect(await audioOf(page)).toEqual({ gainDb: 0, fadeInUs: 0, fadeOutUs: 0, trackGainDb: 0 });
  // Act: type the values, one field after the other
  for (const [id, value] of [['audio-clip-gain', '-6'], ['audio-track-gain', '3'], ['audio-fade-in', '1'], ['audio-fade-out', '1']] as const) {
    await page.getByTestId(id).fill(value);
    await page.getByTestId(id).blur();
  }
  // Assert: the project holds them (fades in whole microseconds), and the fields show them
  await expect.poll(() => audioOf(page)).toEqual({ gainDb: -6, fadeInUs: 1_000_000, fadeOutUs: 1_000_000, trackGainDb: 3 });
  expect((await currentProject(page)).clips.find((c) => c.id === scene.clipB.id)).toMatchObject({ gainDb: 0, fadeInUs: 0, fadeOutUs: 0 });
  await expect(page.getByTestId('audio-clip-gain')).toHaveValue('-6');
  await expect(page.getByTestId('audio-fade-out')).toHaveValue('1');
  // Act: Cmd+Z four times, one step per field (last edit first)
  await page.keyboard.press('Meta+z');
  await expect.poll(() => audioOf(page)).toMatchObject({ fadeOutUs: 0, fadeInUs: 1_000_000 });
  for (let i = 0; i < 3; i++) await page.keyboard.press('Meta+z');
  // Assert: everything is back, the fields too
  await expect.poll(() => audioOf(page)).toEqual({ gainDb: 0, fadeInUs: 0, fadeOutUs: 0, trackGainDb: 0 });
  await expect(page.getByTestId('audio-clip-gain')).toHaveValue('0');
});

test('test_audio_inspector_fade_out_longer_than_clip_is_capped_by_the_field', async () => {
  // Arrange: 4 s clip with a 3 s fade in
  const page = launched.page;
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  await page.getByTestId('audio-fade-in').fill('3');
  await page.getByTestId('audio-fade-in').blur();
  await expect.poll(() => audioOf(page)).toMatchObject({ fadeInUs: 3_000_000 });
  // Act: ask for a 3 s fade out, which together would be 6 s
  await page.getByTestId('audio-fade-out').fill('3');
  await page.getByTestId('audio-fade-out').blur();
  // Assert: capped to the 1 s that is left, and the project stays valid
  await expect.poll(() => audioOf(page)).toMatchObject({ fadeInUs: 3_000_000, fadeOutUs: 1_000_000 });
});
