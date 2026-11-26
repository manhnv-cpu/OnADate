// Provenance recorded in manifest.json (review M8): which machine and encoders produced the fixtures.
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import { buildFixtureArgs } from './fixture-builders.mjs';

/** Readable host description from raw facts; missing facts become "unknown". */
export function describeHost({ platform, release, arch, cpuModel, macosVersion }) {
  return {
    os: platform === 'darwin' ? `macOS ${macosVersion ?? 'unknown'}` : platform,
    kernel: `${platform} ${release}`,
    arch,
    chip: cpuModel || 'unknown',
  };
}

export function currentHost() {
  let macosVersion;
  if (process.platform === 'darwin') {
    try { macosVersion = execFileSync('sw_vers', ['-productVersion'], { encoding: 'utf8' }).trim(); } catch { /* reported as unknown */ }
  }
  return describeHost({ platform: process.platform, release: os.release(), arch: os.arch(), cpuModel: os.cpus()[0]?.model, macosVersion });
}

/** Distinct, sorted encoder names (-c:v / -c:a values) the specs ask ffmpeg to use. */
export function encodersUsed(specs) {
  const names = new Set();
  for (const spec of specs) {
    let args;
    try { args = buildFixtureArgs(spec, '/dev/null'); } catch { continue; } // corrupt / not-media have no ffmpeg command
    args.forEach((a, i) => { if (a === '-c:v' || a === '-c:a') names.add(args[i + 1]); });
  }
  return [...names].sort();
}
