// AC-026 (UI part) in the real app: select a video clip, set brightness/contrast/saturation in the inspector's effects section,
// Reset brings (0, 1, 1) back, Cmd+Z brings the colour before Reset back. No toolbar button (D6).
// AC-027/028 (UI part): the same section sets a crossfade into the next clip (it moves the clips), a fade in and a fade out; Cmd+Z undoes them.
import { expect, test } from '@playwright/test';
import { colorParamsOf } from '../../../src/shared/color-adjust-formula';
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

const colourOfA = async (page: LaunchedApp['page']): Promise<ReturnType<typeof colorParamsOf>> =>
  colorParamsOf((await currentProject(page)).clips.find((c) => c.id === scene.clipA.id)?.effects ?? []);

test('test_effects_inspector_set_colour_then_reset_restores_0_1_1_and_undo', async () => {
  // Arrange: select clip A on V1
  const page = launched.page;
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  const inspector = page.getByTestId('effects-inspector');
  await expect(inspector).toBeVisible();
  await expect(page.getByTestId('effects-reset')).toBeDisabled();
  // Act: type the AC-026 values, one field after the other
  for (const [id, value] of [['effects-brightness', '0.2'], ['effects-contrast', '1.5'], ['effects-saturation', '1.5']] as const) {
    await page.getByTestId(id).fill(value);
    await page.getByTestId(id).blur();
  }
  // Assert: one colour effect with those values on A, nothing on B
  await expect.poll(() => colourOfA(page)).toEqual({ brightness: 0.2, contrast: 1.5, saturation: 1.5 });
  expect((await currentProject(page)).clips.find((c) => c.id === scene.clipA.id)?.effects).toHaveLength(1);
  expect((await currentProject(page)).clips.find((c) => c.id === scene.clipB.id)?.effects).toEqual([]);
  // Act: Reset
  await page.getByTestId('effects-reset').click();
  // Assert: back to the defaults, i.e. no effect, and the fields show them
  await expect.poll(() => colourOfA(page)).toEqual({ brightness: 0, contrast: 1, saturation: 1 });
  expect((await currentProject(page)).clips.find((c) => c.id === scene.clipA.id)?.effects).toEqual([]);
  await expect(page.getByTestId('effects-contrast')).toHaveValue('1');
  // Act: Cmd+Z undoes the Reset only
  await page.keyboard.press('Meta+z');
  // Assert
  await expect.poll(() => colourOfA(page)).toEqual({ brightness: 0.2, contrast: 1.5, saturation: 1.5 });
  await expect(page.getByTestId('effects-saturation')).toHaveValue('1,5');
});

const startOf = async (page: LaunchedApp['page'], id: string): Promise<number | undefined> => (await currentProject(page)).clips.find((c) => c.id === id)?.timelineStartUs;

test('test_effects_inspector_crossfade_1s_shifts_next_clip_and_undo_restores', async () => {
  // Arrange: A 0-4 s and B 4-8 s touch on V1 (makeScene puts B at 10 s: move it), then select A
  const page = launched.page;
  const touching = { ...scene.project, clips: scene.project.clips.map((c) => (c.id === scene.clipB.id ? { ...c, timelineStartUs: 4_000_000 } : c)) };
  await openProject(page, touching);
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  await expect(page.getByTestId('effects-crossfade')).toBeEnabled();
  // Act: 1 s crossfade
  await page.getByTestId('effects-crossfade').fill('1');
  await page.getByTestId('effects-crossfade').blur();
  // Assert: B moved 1 s left, one crossfade A -> B of 1 s
  await expect.poll(() => startOf(page, scene.clipB.id)).toBe(3_000_000);
  const transitions = (await currentProject(page)).transitions;
  expect(transitions).toEqual([expect.objectContaining({ kind: 'crossfade', fromClipId: scene.clipA.id, toClipId: scene.clipB.id, durationUs: 1_000_000 })]);
  await expect(page.getByTestId('effects-crossfade')).toHaveValue('1');
  // Act: Cmd+Z
  await page.keyboard.press('Meta+z');
  // Assert: back to touching, no transition
  await expect.poll(() => startOf(page, scene.clipB.id)).toBe(4_000_000);
  expect((await currentProject(page)).transitions).toEqual([]);
});

test('test_effects_inspector_fade_in_and_out_set_transitions_and_crossfade_disabled_without_next_clip', async () => {
  // Arrange: clip B is alone at 10 s, so there is no clip after it to crossfade into
  const page = launched.page;
  await itemLocator(page, scene.clipB.id).click({ position: { x: 60, y: 20 } });
  await expect(page.getByTestId('effects-crossfade')).toBeDisabled();
  // Act: 1 s fade in, 0.5 s fade out
  for (const [id, value] of [['effects-fade-in', '1'], ['effects-fade-out', '0.5']] as const) {
    await page.getByTestId(id).fill(value);
    await page.getByTestId(id).blur();
  }
  // Assert: one fade of each kind on B, nothing moved
  await expect.poll(async () => (await currentProject(page)).transitions.map((t) => `${t.kind}:${t.durationUs}`).sort()).toEqual(['fadeFromBlack:1000000', 'fadeToBlack:500000']);
  expect(await startOf(page, scene.clipB.id)).toBe(10_000_000);
  // Act: 0 switches a fade off
  await page.getByTestId('effects-fade-in').fill('0');
  await page.getByTestId('effects-fade-in').blur();
  // Assert
  await expect.poll(async () => (await currentProject(page)).transitions.map((t) => t.kind)).toEqual(['fadeToBlack']);
});

test('test_effects_inspector_vi_shows_decimal_comma_and_accepts_comma_input', async () => {
  // Arrange: select clip A (locale is vi by default)
  const page = launched.page;
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  const field = page.getByTestId('effects-brightness');
  // Act: a decimal comma
  await field.fill('0,5');
  await field.blur();
  // Assert: stored as 0.5, shown with a comma
  await expect.poll(() => colourOfA(page)).toEqual({ brightness: 0.5, contrast: 1, saturation: 1 });
  await expect(field).toHaveValue('0,5');
  // Act: a decimal point is accepted too
  await field.fill('0.25');
  await field.blur();
  // Assert
  await expect.poll(() => colourOfA(page)).toEqual({ brightness: 0.25, contrast: 1, saturation: 1 });
  await expect(field).toHaveValue('0,25');
  // Act: text that is not a number snaps back to the project value
  await field.fill('abc');
  await field.blur();
  // Assert
  await expect(field).toHaveValue('0,25');
  await expect.poll(() => colourOfA(page)).toEqual({ brightness: 0.25, contrast: 1, saturation: 1 });
});

test('test_inspector_video_clip_effects_before_audio_and_fade_groups_are_visible', async () => {
  // Arrange: select clip A (video)
  const page = launched.page;
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  const effects = page.getByTestId('effects-inspector');
  const audio = page.getByTestId('audio-inspector');
  await expect(effects).toBeVisible();
  await expect(audio).toBeVisible();
  // Assert: Effects precede Audio in the DOM
  const effectsFirst = await page.evaluate(() => {
    const e = document.querySelector('[data-testid="effects-inspector"]');
    const a = document.querySelector('[data-testid="audio-inspector"]');
    return !!e && !!a && (e.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  });
  expect(effectsFirst).toBe(true);
  // Assert: both group titles are visible headings, each group is named by its heading
  await expect(page.getByRole('heading', { name: 'Chỉnh màu' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chuyển cảnh' })).toBeVisible();
  const transitions = page.getByRole('group', { name: 'Chuyển cảnh' });
  for (const id of ['effects-fade-in', 'effects-fade-out', 'effects-crossfade']) await expect(transitions.getByTestId(id)).toBeVisible();
  // Assert: the audio fade lives in the audio section titled "Âm thanh"
  await expect(audio.getByRole('heading', { name: 'Âm thanh' })).toBeVisible();
  await expect(audio.getByTestId('audio-fade-in')).toBeVisible();
});
