// Audit P04 R1-02: denyAllPermissions covers the dedicated main-window session (persist:beto) too, not just the default one.
// Two handlers, two tests: the check handler answers permissions.query, the request handler answers real requests (P04 re-review 2 L6).
import { expect, test } from '@playwright/test';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

let launched: LaunchedApp | undefined;
/** Each test launches its own app (the request test needs a launch switch); a failed launch leaves nothing to close. */
async function start(args?: string[]): Promise<LaunchedApp> {
  const app = await launchApp({ args });
  launched = app;
  return app;
}
test.afterEach(async () => {
  const app = launched;
  launched = undefined;
  if (app) await closeApp(app);
});

test('test_permissions_main_window_session_denies_every_permission_check', async () => {
  // Arrange + Act: ask the page what it may do; the check handler of its session answers
  const { page } = await start();
  const states = await page.evaluate(async () => {
    const names = ['geolocation', 'notifications', 'camera', 'microphone'] as const;
    const out: Record<string, string> = {};
    for (const name of names) out[name] = await navigator.permissions.query({ name: name as PermissionName }).then((s) => s.state, () => 'unsupported');
    return out;
  });
  // Assert: nothing is granted and nothing waits for a prompt
  for (const state of Object.values(states)) expect(['denied', 'unsupported']).toContain(state);
  expect(Object.values(states)).toContain('denied');
});

test('test_permissions_main_window_session_denies_every_permission_request', async () => {
  // Arrange: launch with a fake capture device. Chromium resolves devices before it calls the permission handler, so on a machine with no
  // camera or mic (the GitHub runner) getUserMedia ends in NotFoundError and the handler never runs. The fake device makes the request reach it.
  // Never add --use-fake-ui-for-media-stream: it auto-grants and bypasses the deny handler, so the test would prove nothing.
  const { page } = await start(['--use-fake-device-for-media-stream']);
  // Act: ask for permissions the way a hostile page would. These go through setPermissionRequestHandler, not the
  // check handler; without that handler Electron grants them (getUserMedia would resolve, and Notification.requestPermission would answer 'granted').
  const outcome = await page.evaluate(async () => {
    const notification = await Notification.requestPermission();
    const media = await navigator.mediaDevices.getUserMedia({ audio: true, video: true }).then(
      () => 'granted',
      (e: unknown) => (e instanceof DOMException ? e.name : 'other'),
    );
    return { notification, media };
  });
  // Assert
  expect(outcome).toEqual({ notification: 'denied', media: 'NotAllowedError' });
});
