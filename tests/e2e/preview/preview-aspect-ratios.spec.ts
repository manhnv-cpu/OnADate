// T-110 A6-3: the preview canvas has the ratio of the project, for every aspect (the engine sizes the backing store from `settings`).
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { PROJECT_ASPECTS } from '../../../src/shared/project/project-aspects';
import type { ProjectAspect } from '../../../src/shared/project/project-aspects';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { dispose } from '../timeline/timeline-helpers';
import { loadComposition } from './preview-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => {
  await dispose(launched);
});

const backing = (page: Page): Promise<{ width: number; height: number }> =>
  page.getByTestId('preview-canvas').evaluate((el) => ({ width: (el as HTMLCanvasElement).width, height: (el as HTMLCanvasElement).height }));

test('test_preview_canvas_ratio_equals_project_ratio_for_each_aspect', async () => {
  const { page } = launched;
  for (const aspect of Object.keys(PROJECT_ASPECTS) as ProjectAspect[]) {
    // Arrange + Act: open an empty project of this aspect (a new project id gives the preview a fresh canvas and engine)
    const { width, height } = PROJECT_ASPECTS[aspect];
    await loadComposition(page, { settings: { aspect, width, height, fps: 30, sampleRate: 48000 } });
    await expect(page.getByTestId('preview-canvas')).toBeVisible();
    // Assert: the backing store follows the project ratio within 1 px
    await expect.poll(async () => {
      const c = await backing(page);
      return Math.abs(c.height - (c.width * height) / width) <= 1 && c.width > 2 && c.width <= width;
    }, { message: aspect, timeout: 10_000 }).toBe(true);
  }
});
