// FR-021 in the real app: select a video clip, press "Tách audio" in the audio section, see a linked audio clip on A1 and a silent video
// clip, and undo it in one step. A locked video track offers no button and its project stays as it was (owner D1).
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { clipsOn, currentProject, dispose, itemLocator, makeScene, openProject } from '../timeline/timeline-helpers';
import type { Scene } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
let scene: Scene;

test.beforeEach(async () => {
  launched = await launchApp();
  scene = makeScene();
});
test.afterEach(async () => {
  await dispose(launched);
});

const a1Of = (p: Awaited<ReturnType<typeof currentProject>>) => p.tracks.find((t) => t.name === 'A1');

test('test_inspector_detach_audio_creates_linked_audio_clip_and_undo_restores', async () => {
  // Arrange: clip A (0..4 s, with sound) on V1, A1 empty
  const page = launched.page;
  await openProject(page, scene.project);
  await expect(itemLocator(page, scene.clipA.id)).toBeVisible();
  const before = await currentProject(page);
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  await expect(page.getByTestId('audio-inspector')).toBeVisible();
  // Act
  await page.getByTestId('audio-detach').click();
  // Assert: a clip on A1 with the same start and length, linked to A; A is silent; the new clip is shown selected (its audio section stays)
  const a1 = a1Of(await currentProject(page));
  await expect.poll(async () => clipsOn(await currentProject(page), a1?.id ?? '').length).toBe(1);
  const after = await currentProject(page);
  const detached = clipsOn(after, a1?.id ?? '')[0];
  expect(detached).toMatchObject({
    assetId: scene.clipA.assetId,
    timelineStartUs: scene.clipA.timelineStartUs,
    sourceInUs: scene.clipA.sourceInUs,
    sourceOutUs: scene.clipA.sourceOutUs,
    detachedFromClipId: scene.clipA.id,
    audioEnabled: true,
  });
  expect(after.clips.find((c) => c.id === scene.clipA.id)?.audioEnabled).toBe(false);
  expect(after.clips.find((c) => c.id === scene.clipB.id)?.audioEnabled).toBe(true);
  await expect(page.getByTestId('audio-inspector')).toBeVisible();
  await expect(page.getByTestId('audio-detach')).toHaveCount(0);
  // Act: one Cmd+Z
  await page.keyboard.press('Meta+z');
  // Assert: the project is as before
  await expect.poll(() => currentProject(page)).toEqual(before);
});

test('test_inspector_detach_audio_locked_video_track_offers_no_button_project_unchanged', async () => {
  // Arrange: V1 is locked
  const page = launched.page;
  await openProject(page, { ...scene.project, tracks: scene.project.tracks.map((t) => (t.id === scene.v1.id ? { ...t, locked: true } : t)) });
  await expect(itemLocator(page, scene.clipA.id)).toBeVisible();
  const before = await currentProject(page);
  // Act
  await itemLocator(page, scene.clipA.id).click({ position: { x: 60, y: 20 } });
  // Assert: the audio section is there, the button is not, nothing changed
  await expect(page.getByTestId('audio-inspector')).toBeVisible();
  await expect(page.getByTestId('audio-detach')).toHaveCount(0);
  expect(await currentProject(page)).toEqual(before);
});
