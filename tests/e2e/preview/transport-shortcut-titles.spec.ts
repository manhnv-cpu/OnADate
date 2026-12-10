// T-102 (P14b step 6): the transport buttons show their keyboard shortcut in the `title` tooltip (separate *Title keys), the aria-labels stay plain.
// vi by default; en the way a user gets it (saved in settings, applied at the next start).
import { expect, test } from '@playwright/test';
import { launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { relaunch } from '../project/project-helpers';
import { dispose, makeScene, openProject } from '../timeline/timeline-helpers';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await openProject(launched.page, makeScene().project);
});
test.afterEach(async () => {
  await dispose(launched);
});

const TEXTS = {
  vi: { play: ['Phát', 'Phát (Space)'], pause: ['Tạm dừng', 'Tạm dừng (Space)'], back: ['Lùi một khung', 'Lùi một khung (←)'], fwd: ['Tiến một khung', 'Tiến một khung (→)'] },
  en: { play: ['Play', 'Play (Space)'], pause: ['Pause', 'Pause (Space)'], back: ['Previous frame', 'Previous frame (←)'], fwd: ['Next frame', 'Next frame (→)'] },
} as const;

async function expectTitles(locale: 'vi' | 'en'): Promise<void> {
  const page = launched.page;
  const T = TEXTS[locale];
  const play = page.getByTestId('preview-play');
  const back = page.getByTestId('preview-step-back');
  const fwd = page.getByTestId('preview-step-forward');
  await expect(play).toHaveAttribute('aria-label', T.play[0]);
  await expect(play).toHaveAttribute('title', T.play[1]);
  await expect(back).toHaveAttribute('aria-label', T.back[0]);
  await expect(back).toHaveAttribute('title', T.back[1]);
  await expect(fwd).toHaveAttribute('aria-label', T.fwd[0]);
  await expect(fwd).toHaveAttribute('title', T.fwd[1]);
  await play.click();
  await expect(play).toHaveAttribute('aria-pressed', 'true');
  await expect(play).toHaveAttribute('aria-label', T.pause[0]);
  await expect(play).toHaveAttribute('title', T.pause[1]);
}

test('test_preview_transport_buttons_show_the_shortcut_in_their_title_in_vi_and_keep_plain_aria_labels', async () => {
  // Arrange: project open (vi default). Act + Assert
  await expectTitles('vi');
});

test('test_preview_transport_buttons_show_the_shortcut_in_their_title_in_en_and_keep_plain_aria_labels', async () => {
  // Arrange: English saved in settings, applied at the next start
  await launched.page.evaluate(() => window.api.invoke('settings:set', { locale: 'en' }));
  await launched.app.close();
  launched = await relaunch(launched);
  await openProject(launched.page, makeScene().project);
  await expect(launched.page.locator('html')).toHaveAttribute('lang', 'en');
  // Act + Assert
  await expectTitles('en');
});
