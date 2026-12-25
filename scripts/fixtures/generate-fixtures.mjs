#!/usr/bin/env node
// Deterministic media fixtures for integration / golden tests (never committed: tests/fixtures/media/generated is ignored).
// usage: node scripts/fixtures/generate-fixtures.mjs [--long] [--out <dir>]
//   --long  also builds beepflash-1080p30-60min.mp4 (AC-036)
//   env BETO_FFMPEG_DIR overrides vendor/ffmpeg. Output: <out>/<files> + <out>/manifest.json
// manifest.json is deleted at the start, so a failed run never leaves a stale `verified: true` behind. It records the host,
// ffmpeg version and encoders. Consumers (P04/P08/...) must rely on `params` + the self-checks (`verified`), NOT on sha256
// across machines: the hardware encoders (VideoToolbox) are only proven byte-identical on one machine.
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { encodeFrameCodeRgb } from './frame-code.mjs';
import { listFixtureSpecs } from './fixture-specs.mjs';
import { buildFixtureArgs } from './fixture-builders.mjs';
import { REPO_ROOT, resolveBinaries, run } from './fixture-ffmpeg.mjs';
import { currentHost, encodersUsed } from './fixture-host.mjs';
import { decodedHash, sha256File, verifyFixture } from './fixture-verify.mjs';
import { buildImageFixture, verifyImageFixture } from './image-fixtures.mjs';

const DEFAULT_OUT = path.join(REPO_ROOT, 'tests', 'fixtures', 'media', 'generated');
const NOT_MEDIA_TEXT = 'BETO fixture: this file has an .mp4 extension but is plain text, not media.\n';

function parseArgs(argv) {
  const opts = { long: false, out: DEFAULT_OUT };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--long') opts.long = true;
    else if (argv[i] === '--out' && argv[i + 1]) opts.out = path.resolve(argv[++i]);
    else throw new Error(`usage: generate-fixtures.mjs [--long] [--out <dir>] (bad argument: ${argv[i]})`);
  }
  return opts;
}

// Wall-clock cap per encode: measured worst case is ~1.7 s per media second (4K), so 2 s per second with a 10 min floor.
const isImageKind = (spec) => spec.kind === 'image' || spec.kind === 'not-image'; // T-111 stills: built and checked by image-fixtures.mjs
const encodeTimeoutMs = (spec) => Math.max(10 * 60 * 1000, (spec.params.seconds ?? 0) * 2000);

async function build(spec, file, outDir, bins) {
  if (isImageKind(spec)) {
    await buildImageFixture(spec, file, bins);
  } else if (spec.kind === 'corrupt') {
    // The source keeps its moov atom at the end, so cutting the tail leaves an unreadable file.
    const source = readFileSync(path.join(outDir, spec.params.source));
    writeFileSync(file, source.subarray(0, Math.floor(source.length * spec.params.keepFraction)));
  } else if (spec.kind === 'not-media') {
    writeFileSync(file, NOT_MEDIA_TEXT);
  } else if (spec.kind === 'coded-video') {
    const { width, height, fps, seconds, scaledFrom } = spec.params;
    const [rw, rh] = (scaledFrom ?? `${width}x${height}`).split('x').map(Number);
    await run(bins.ffmpeg, buildFixtureArgs(spec, file), { timeoutMs: encodeTimeoutMs(spec), frames: { count: fps * seconds, make: (n) => encodeFrameCodeRgb(n, rw, rh) } });
  } else {
    await run(bins.ffmpeg, buildFixtureArgs(spec, file), { timeoutMs: encodeTimeoutMs(spec) });
  }
}

async function streamHashes(spec, file, bins) {
  if (spec.kind === 'corrupt' || spec.kind === 'not-media' || isImageKind(spec)) return null; // a picture's bytes are its stream
  const hashes = {};
  if (spec.kind !== 'audio') hashes.video = await decodedHash(bins.ffmpeg, file, 'v');
  if (spec.kind !== 'silent-video' && !(spec.kind === 'coded-video' && !spec.params.audio)) hashes.audio = await decodedHash(bins.ffmpeg, file, 'a');
  return hashes;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  mkdirSync(opts.out, { recursive: true });
  rmSync(path.join(opts.out, 'manifest.json'), { force: true });
  const bins = resolveBinaries();
  const versionLine = (await run(bins.ffmpeg, ['-hide_banner', '-version'])).stdout.split('\n')[0];
  const files = [];
  for (const spec of listFixtureSpecs({ long: opts.long })) {
    const file = path.join(opts.out, spec.name);
    const started = Date.now();
    await build(spec, file, opts.out, bins);
    const checks = isImageKind(spec) ? await verifyImageFixture(spec, file, bins) : await verifyFixture(spec, file, bins);
    files.push({
      name: spec.name, kind: spec.kind, params: spec.params, bytes: statSync(file).size,
      sha256: await sha256File(file), streamSha256: await streamHashes(spec, file, bins), verified: true, checks,
    });
    process.stdout.write(`ok ${spec.name} (${((Date.now() - started) / 1000).toFixed(1)}s) ${checks}\n`);
  }
  const specs = listFixtureSpecs({ long: opts.long });
  const manifest = {
    schema: 2, generator: 'scripts/fixtures/generate-fixtures.mjs', ffmpeg: versionLine, long: opts.long,
    host: currentHost(), encoders: encodersUsed(specs),
    notes: 'sha256 / streamSha256 are only proven reproducible on this host (hardware VideoToolbox encoders). Rely on params + verified self-checks across machines.',
    files,
  };
  writeFileSync(path.join(opts.out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  process.stdout.write(`manifest.json: ${files.length} files\n`);
}

main().catch((err) => {
  process.stderr.write(`fixture generation failed: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
