// Captures 1920x1080 preview frames at the given timeline times (seconds) for SSIM (wave 3).
// usage (from spike/app): node ../measure/capture-preview-frames.mjs <outDir> <t1,t2,...>
//   -> <outDir>/preview-<t with 3 decimals>.png
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'app', 'package.json'));
const { _electron: electron } = require('@playwright/test');

const [outDir, list] = process.argv.slice(2);
if (!outDir || !list) { console.error('usage: capture-preview-frames.mjs <outDir> <t1,t2,...>'); process.exit(2); }
fs.mkdirSync(outDir, { recursive: true });

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const app = await electron.launch({ args: [path.join(here, '..', 'app', 'main.js')], env });
const page = await app.firstWindow();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
await page.waitForFunction(() => window.spike);
await page.evaluate(() => window.spike.ready);
for (const t of list.split(',').map(Number)) {
  const r = await page.evaluate((x) => window.spike.capture(x), t);
  const file = path.join(outDir, `preview-${t.toFixed(3)}.png`);
  fs.writeFileSync(file, Buffer.from(r.png, 'base64'));
  console.log(`t=${t} ok=${r.seek.ok} seekMs=${r.seek.ms.toFixed(0)} -> ${file}`);
}
await app.close();
