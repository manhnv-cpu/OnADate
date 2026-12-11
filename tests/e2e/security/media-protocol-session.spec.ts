// Audit P04 S-01 (owner decision D7): ACAO is not a barrier because Electron does not apply CORS to protocol.handle responses.
// The barrier is that app:// and beto-media:// are handled only by the main window's session (persist:beto), so a document in
// any other session cannot read a granted derived file, not even from a worker.
import { expect, test } from '@playwright/test';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';
import { importFixtures, loadBlankProject, loadCleanProject, waitForProxy } from '../support/media-import';

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await loadBlankProject(launched, 'session e2e');
});
test.afterEach(async () => {
  await loadCleanProject(launched.page);
  await closeApp(launched);
});

test('test_mediaProtocol_window_in_default_session_cannot_fetch_beto_media', { tag: '@media' }, async () => {
  // Arrange: a real proxy in the cache, readable by the main window
  await importFixtures(launched, ['coded-1080p30-h264-10s.mp4']);
  const proxyPath = await waitForProxy(launched.page);
  const url = `beto-media://local${proxyPath.split('/').map(encodeURIComponent).join('/')}`;
  const mainStatus = await launched.page.evaluate(async (u) => (await fetch(u)).status, url);
  // Act: a second window in Electron's default session (what a help or updater window would be), plus a worker inside it
  const outcome = await launched.app.evaluate(async ({ BrowserWindow }, u) => {
    const win = new BrowserWindow({ show: false }); // no webPreferences.session: the default session
    await win.loadURL('data:text/html,<title>foreign</title>');
    const script = `(async () => {
      const read = async (f) => { try { const r = await f(); return 'readable:' + r.status; } catch (e) { return 'blocked'; } };
      const page = await read(() => fetch(${JSON.stringify(u)}));
      const workerSrc = "self.onmessage = async (e) => { try { const r = await fetch(e.data); postMessage('readable:' + r.status); } catch (_) { postMessage('blocked'); } }";
      const worker = new Worker(URL.createObjectURL(new Blob([workerSrc], { type: 'text/javascript' })));
      const fromWorker = await new Promise((resolve) => { worker.onmessage = (m) => resolve(m.data); worker.postMessage(${JSON.stringify(u)}); });
      return { page, fromWorker };
    })()`;
    const result = (await win.webContents.executeJavaScript(script)) as { page: string; fromWorker: string };
    win.destroy();
    return result;
  }, url);
  // Assert: the main window plays it, nobody else reads a byte
  expect(mainStatus).toBe(200);
  expect(outcome).toEqual({ page: 'blocked', fromWorker: 'blocked' });
});

test('test_mediaProtocol_app_scheme_is_not_served_to_the_default_session', async () => {
  // Arrange + Act: the renderer bundle (app://beto/index.html) must not load in a default-session window either
  const loaded = await launched.app.evaluate(async ({ BrowserWindow }) => {
    const win = new BrowserWindow({ show: false });
    const result = await win.loadURL('app://beto/index.html').then(() => 'loaded', () => 'refused');
    win.destroy();
    return result;
  });
  // Assert
  expect(loaded).toBe('refused');
});
