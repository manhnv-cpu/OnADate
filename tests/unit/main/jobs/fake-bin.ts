// A throwaway directory holding `ffmpeg` and `ffprobe` shims that run fake-ffmpeg.mjs with the current Node binary.
import { chmodSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface FakeBin {
  dir: string;
  ffmpeg: string;
  ffprobe: string;
  cleanup(): void;
}

/** `extra` args are put before the caller's own args for each shim, e.g. { ffprobe: ['--mode=hang-silent'] }. */
export function makeFakeBin(extra: { ffmpeg?: string[]; ffprobe?: string[] } = {}): FakeBin {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-fakebin-')));
  const script = resolve(__dirname, 'fake-ffmpeg.mjs');
  for (const name of ['ffmpeg', 'ffprobe'] as const) {
    const fixed = (extra[name] ?? []).map((a) => `"${a}"`).join(' ');
    writeFileSync(join(dir, name), `#!/bin/sh\nexec "${process.execPath}" "${script}" ${fixed} "$@"\n`);
    chmodSync(join(dir, name), 0o755);
  }
  return { dir, ffmpeg: join(dir, 'ffmpeg'), ffprobe: join(dir, 'ffprobe'), cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
