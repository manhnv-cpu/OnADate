// Generates the AC-040 stress project: 200 clips, 4 video tracks x 50 clips, 60 minutes, 20 media, 10 texts.
// usage: node spike/measure/gen-200-clip-project.mjs   -> spike/media/ac040-project-200clips.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'media', 'ac040-project-200clips.json');
let seed = 12345;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let x = seed; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };

const TOTAL_US = 3600 * 1e6;
const media = {};
for (let m = 0; m < 20; m++) media[`M${m}`] = { path: `/Users/nguyenvanmanh/BETO-media/real-clips/IMG_${8000 + m}.MOV` };

const tracks = [];
for (let t = 0; t < 4; t++) {
  const w = Array.from({ length: 50 }, () => 0.5 + rnd());
  const sum = w.reduce((a, b) => a + b, 0);
  let cursor = 0;
  const clips = w.map((x, i) => {
    const durUs = i === 49 ? TOTAL_US - cursor : Math.floor((x / sum) * TOTAL_US);
    const c = { id: `c${t}_${String(i).padStart(2, '0')}`, media: `M${Math.floor(rnd() * 20)}`, inUs: Math.floor(rnd() * 5) * 1e6, startUs: cursor, durUs, fit: 'contain', volumeDb: 0 };
    cursor += durUs;
    return c;
  });
  tracks.push({ id: `V${t + 1}`, z: t, clips });
}
const texts = Array.from({ length: 10 }, (_, i) => ({ id: `x${i + 1}`, text: `Text ${i + 1}`, startUs: i * 300e6, endUs: i * 300e6 + 6e6, x: 96, y: 900, fontFamily: 'Helvetica', fontSizePx: 48, color: '#FFFFFF', stroke: '#000000', strokePx: 3 }));
const project = { schemaVersion: 0, canvas: { width: 1920, height: 1080, fps: 30, background: '#000000' }, durationUs: TOTAL_US, media, tracks, transitions: [], texts };
fs.writeFileSync(out, JSON.stringify(project));
console.log(`wrote ${out} (${fs.statSync(out).size} bytes, ${tracks.reduce((a, t) => a + t.clips.length, 0)} clips)`);
