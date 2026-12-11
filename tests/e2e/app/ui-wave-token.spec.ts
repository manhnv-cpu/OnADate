// P14a fix round 1 (M2): the clip waveform is painted with the --wave token (#86D3B0), not with the canvas default (black) that an
// empty or misspelt custom property would leave behind. thumbnails-waveform.spec.ts only checks that some pixel is not transparent.
import { mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { fixturePath, importFixtures } from '../support/media-import';
import { dropAssetOnTrack } from '../integration/integration-helpers';
import { createViaUi, disposeApp, getProject, startDialog } from '../project/project-helpers';

const AUDIO = 'sine-1khz-10s.wav';
let launched: LaunchedApp;
test.beforeEach(async () => void (launched = await launchApp()));
test.afterEach(async () => disposeApp(launched));

test('test_clipWaveform_audio_clip_is_drawn_with_the_wave_token_colour', { tag: '@media' }, async () => {
  // Arrange: a new project, one audio clip on A1
  mkdirSync(join(realpathSync(launched.userDataDir), 'work'));
  const { page } = launched;
  await expect(startDialog(page)).toBeVisible();
  await createViaUi(page, { name: 'wave-token', aspect: '16:9', fps: 30 });
  await importFixtures(launched, [AUDIO]);
  await expect(page.getByTestId('media-asset')).toHaveCount(1, { timeout: 30_000 });
  await expect(page.locator('.media-bin-job')).toHaveCount(0, { timeout: 60_000 });
  const project = await getProject(page);
  const audio = project?.assets.find((a) => a.originalPath === fixturePath(AUDIO));
  const a1 = project?.tracks.filter((t) => t.kind === 'audio').sort((a, b) => a.order - b.order)[0];
  if (!audio || !a1) throw new Error('audio asset or A1 missing after import');
  // Act
  await dropAssetOnTrack(page, audio.id, a1.id);
  // Assert: the first fully opaque pixel of the waveform canvas is the --wave colour (134, 211, 176); edge pixels of a fractional fillRect are blended
  await expect
    .poll(
      () =>
        page
          .locator('.timeline-wave')
          .first()
          .evaluate((el) => {
            const canvas = el as HTMLCanvasElement;
            const d = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
            if (!d) return 'no canvas';
            for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) return `${d[i]},${d[i + 1]},${d[i + 2]}`;
            return 'blank';
          })
          .catch(() => 'no canvas'),
      { timeout: 30_000, intervals: [250] },
    )
    .toBe('134,211,176');
});
