// E5 stub (throwaway): spawn the bundled ffmpeg/ffprobe from Contents/Resources/ffmpeg/bin and print the result.
// Run from the built app:  BETO.app/Contents/MacOS/BETO   (exit 0 = both binaries ran from inside the bundle)
const { app } = require('electron');
const { execFile } = require('node:child_process');
const path = require('node:path');

const bin = (name) => path.join(process.resourcesPath, 'ffmpeg', 'bin', name);
const run = (name) => new Promise((resolve) => {
  execFile(bin(name), ['-version'], { env: {} }, (err, stdout, stderr) => {
    resolve({ name, ok: !err, line: (stdout || stderr || String(err)).split('\n')[0] });
  });
});

app.whenReady().then(async () => {
  const results = await Promise.all([run('ffmpeg'), run('ffprobe')]);
  for (const r of results) console.log(`${r.name}: ${r.ok ? 'ok' : 'FAIL'} ${r.line}`);
  app.exit(results.every((r) => r.ok) ? 0 : 1);
});
