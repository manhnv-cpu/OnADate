// Audit P04 R1-02: denyAllPermissions covers the dedicated main-window session (persist:beto) too, not just the default one.
// Two handlers, two tests: the check handler answers permissions.query, the request handler answers real requests (P04 re-review 2 L6).
import { expect, test } from '@playwright/test';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
});
test.afterEach(async () => closeApp(launched));

test('test_permissions_main_window_session_denies_every_permission_check', async () => {
  // Arrange + Act: ask the page what it may do; the check handler of its session answers
  const states = await launched.page.evaluate(async () => {
    const names = ['geolocation', 'notifications', 'camera', 'microphone'] as const;
    const out: Record<string, string> = {};
    for (const name of names) out[name] = await navigator.permissions.query({ name: name as PermissionName }).then((s) => s.state, () => 'unsupported');
    return out;
  });
  // Assert: nothing is granted and nothing waits for a prompt
  for (const state of Object.values(states)) expect(['denied', 'unsupported']).toContain(state);
  expect(Object.values(states)).toContain('denied');
});

// @local-only: GitHub macos-15 runner has no camera/mic, so getUserMedia gives NotFoundError, not NotAllowedError; T-108
test('test_permissions_main_window_session_denies_every_permission_request', { tag: '@local-only' }, async () => {
  // Arrange + Act: ask for permissions the way a hostile page would. These go through setPermissionRequestHandler, not the
  // check handler; without that handler Electron grants them (no device is needed for the grant to show: getUserMedia would
  // fail with NotFoundError instead of NotAllowedError, and Notification.requestPermission would answer 'granted').
  const outcome = await launched.page.evaluate(async () => {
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
