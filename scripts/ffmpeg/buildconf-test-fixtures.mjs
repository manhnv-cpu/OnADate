// Shared test data for the licence-gate tests (not a test file itself): ffmpeg-style text for a CLEAN build.
// Expected flags are read from configure-flags.txt, the same single source of truth the gate uses.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const CHECKER = path.join(HERE, 'check-ffmpeg-buildconf.mjs');

export const EXPECTED_FLAGS = readFileSync(path.join(HERE, 'configure-flags.txt'), 'utf8')
  .split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
const listed = (prefix) => EXPECTED_FLAGS.filter((f) => f.startsWith(prefix)).flatMap((f) => f.slice(prefix.length).split(','));

export const REQUIRED_ENCODERS = ['h264_videotoolbox', 'hevc_videotoolbox', 'aac', 'png'];
// Filters the allow-list in configure-flags.txt enables, plus the four libavfilter always compiles in (allfilters.c "buffer*").
export const ALLOWED_FILTERS = listed('--enable-filter=');
export const ALWAYS_ON_FILTERS = ['buffer', 'buffersink', 'abuffer', 'abuffersink'];
export const CLEAN_FILTERS = [...ALLOWED_FILTERS, ...ALWAYS_ON_FILTERS];
export const ALLOWED_DEMUXERS = [...listed('--enable-demuxer='), ...listed('--enable-indev=')];
export const ALLOWED_PROTOCOLS = listed('--enable-protocol=');

/** buildconf text as `ffmpeg -buildconf` prints it (values with special characters are single-quoted). */
export function buildconfText(flags = EXPECTED_FLAGS, prefix = '/x/vendor/ffmpeg') {
  const lines = [`--prefix=${prefix}`, ...flags].map((f) => `    ${f.replace(/=(@.*|-Wl.*)$/, "='$1'")}`);
  return `  configuration:\n${lines.join('\n')}\n\nExiting with exit code 0`;
}
export const encoderList = (names) => `Encoders:\n V..... = Video\n ------\n${names.map((n) => ` V....D ${n.padEnd(20)} Some encoder (codec x)`).join('\n')}`;
export const filterList = (names) => `Filters:\n  T.. = Timeline support\n ------\n${names.map((n) => ` TS ${n.padEnd(17)} V->V       Some filter.`).join('\n')}`;
export const demuxerList = (names) => `Formats:\n D.. = Demuxing supported\n ---\n${names.map((n) => ` D   ${(n === 'mov' ? 'mov,mp4,m4a,3gp,3g2,mj2' : n).padEnd(16)} Some demuxer`).join('\n')}`;
export const protocolList = (names) => `Supported file protocols:\nInput:\n${names.map((n) => `  ${n}`).join('\n')}\nOutput:\n${names.map((n) => `  ${n}`).join('\n')}`;
export const LGPL_21_TEXT = 'ffmpeg is free software; you can redistribute it and/or\nmodify it under the terms of the GNU Lesser General Public\nLicense as published by the Free Software Foundation; either\nversion 2.1 of the License, or (at your option) any later version.';
export const VERSION_TEXT = 'ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers';

export function cleanInput(overrides = {}) {
  return {
    version: VERSION_TEXT,
    buildconf: buildconfText(),
    license: LGPL_21_TEXT,
    encoders: encoderList(REQUIRED_ENCODERS),
    filters: filterList(CLEAN_FILTERS),
    demuxers: demuxerList(ALLOWED_DEMUXERS),
    protocols: protocolList(ALLOWED_PROTOCOLS),
    ...overrides,
  };
}

/** Runs the gate on JSON input through --from-stdin. */
export function runChecker(input) {
  const res = spawnSync(process.execPath, [CHECKER, '--from-stdin'], { input: JSON.stringify(input), encoding: 'utf8' });
  let report = null;
  try { report = JSON.parse(res.stdout); } catch { /* report stays null; callers assert on it */ }
  return { status: res.status, report, stderr: res.stderr };
}
/** Asserts exit 1 with a violation containing `needle`. */
export const violates = (input, needle) => {
  const { status, report } = runChecker(input);
  assert.equal(status, 1, JSON.stringify(report));
  assert.ok(report.violations.some((v) => v.includes(needle)), `${needle} not in ${JSON.stringify(report)}`);
};
