// P00 spike (throwaway). Electron main: spike-media:// protocol with HTTP Range + tiny IPC.
// Roots (spike-media://local/<root>/...): app -> spike/app, media -> spike/media, project -> spike/project (read-only allowlist).
// SPIKE_RANGE_MODE=manual (default: slice the file ourselves, 206) | net (net.fetch(file://) forwarding Range)
const { app, BrowserWindow, protocol, ipcMain, net } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const { Readable } = require('node:stream');
const { pathToFileURL } = require('node:url');

const SPIKE = path.resolve(__dirname, '..');
const ROOTS = {
  app: __dirname,
  media: path.join(SPIKE, 'media'),
  project: path.join(SPIKE, 'project'),
  'proxies-hq': path.join(SPIKE, 'measure', 'out', 'proxies-1080'), // E3 fix round: 1080-high proxies (page opts in with ?proxy=hq)
};
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.mp4': 'video/mp4',
  '.m4a': 'audio/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.pcm': 'application/octet-stream',
};
const RANGE_MODE = process.env.SPIKE_RANGE_MODE === 'net' ? 'net' : 'manual';
const PAGE = process.env.SPIKE_PAGE || 'index.html';
const WIN_W = Number(process.env.SPIKE_WIN_W || 1280);
const WIN_H = Number(process.env.SPIKE_WIN_H || 720);

// observable from Playwright via app.evaluate(() => globalThis.__rangeLog)
globalThis.__rangeLog = [];

protocol.registerSchemesAsPrivileged([
  { scheme: 'spike-media', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, bypassCSP: true, corsEnabled: true } },
]);

function plain(status, text) {
  return new Response(text, { status, headers: { 'content-type': 'text/plain' } });
}

async function handleRequest(request) {
  const url = new URL(request.url);
  // single origin spike-media://local/<root>/<path> so <video> -> WebGL texture is not cross-origin
  if (url.hostname !== 'local') return plain(404, 'unknown host');
  const [, rootName, ...rest] = decodeURIComponent(url.pathname).split('/');
  const root = ROOTS[rootName];
  if (!root) return plain(404, 'unknown root');
  const file = path.resolve(root, rest.join('/'));
  if (!file.startsWith(root + path.sep)) return plain(403, 'forbidden');
  let st;
  try { st = await fs.promises.stat(file); } catch { return plain(404, 'not found'); }
  if (!st.isFile()) return plain(404, 'not a file');

  const range = request.headers.get('range');
  if (range) globalThis.__rangeLog.push({ url: url.pathname, range, mode: RANGE_MODE });
  if (RANGE_MODE === 'net') {
    return net.fetch(pathToFileURL(file).toString(), { headers: request.headers, bypassCustomProtocolHandlers: true });
  }

  const size = st.size;
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const base = { 'content-type': type, 'accept-ranges': 'bytes' };
  if (!range) {
    return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { ...base, 'content-length': String(size) } });
  }
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === '' && m[2] === '')) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  let start; let end;
  if (m[1] === '') { // suffix range: last N bytes
    start = Math.max(0, size - Number(m[2])); end = size - 1;
  } else {
    start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
  return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), {
    status: 206,
    headers: { ...base, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) },
  });
}

ipcMain.handle('save-text-png', async (_e, id, bytes) => {
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id)) throw new Error('bad id');
  const dir = path.join(ROOTS.media, 'text');
  await fs.promises.mkdir(dir, { recursive: true });
  const out = path.join(dir, `${id}.png`);
  await fs.promises.writeFile(out, Buffer.from(bytes));
  return out;
});

app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-background-timer-throttling');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

app.whenReady().then(() => {
  protocol.handle('spike-media', handleRequest);
  const win = new BrowserWindow({
    width: WIN_W, height: WIN_H, useContentSize: true, show: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required' },
  });
  win.loadURL(`spike-media://local/app/${PAGE}${process.env.SPIKE_QUERY || ''}`);
  win.focus();
});

app.on('window-all-closed', () => app.quit());
