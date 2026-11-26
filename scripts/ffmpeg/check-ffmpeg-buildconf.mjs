#!/usr/bin/env node
// Licence + attack-surface gate for the bundled FFmpeg (NFR-009, AC-034, R-002, security audit S-05).
// usage: node check-ffmpeg-buildconf.mjs <ffmpeg-path>
//        node check-ffmpeg-buildconf.mjs --from-stdin   (JSON of strings: version, buildconf, license, encoders, filters, demuxers, protocols)
// exit 0 = clean LGPL-2.1 build equal to configure-flags.txt, exit 1 = report JSON {violations[], missing[]},
// exit 2 = usage / invalid input / the binary cannot be run.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { evaluateBuild, parsePolicy } from './buildconf-rules.mjs';

export { evaluateBuild, parsePolicy };
const FLAGS_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'configure-flags.txt');
const SUBCOMMANDS = { version: '-version', buildconf: '-buildconf', license: '-L', encoders: '-encoders', filters: '-filters', demuxers: '-demuxers', protocols: '-protocols' };

function runFfmpeg(binary, arg) {
  // execFileSync with an args array: no shell, no interpolation.
  return execFileSync(binary, ['-hide_banner', arg], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function collectFromBinary(binary) {
  return Object.fromEntries(Object.entries(SUBCOMMANDS).map(([field, arg]) => [field, runFfmpeg(binary, arg)]));
}

function validateInput(input) {
  if (typeof input !== 'object' || input === null) throw new Error('input must be a JSON object');
  for (const field of Object.keys(SUBCOMMANDS)) {
    if (typeof input[field] !== 'string') throw new Error(`field "${field}" must be a string`);
  }
  return input;
}

function main(argv) {
  const [arg] = argv;
  if (!arg || argv.length > 1) {
    process.stderr.write('usage: check-ffmpeg-buildconf.mjs <ffmpeg-path> | --from-stdin\n');
    return 2;
  }
  let input;
  try {
    input = arg === '--from-stdin' ? validateInput(JSON.parse(readFileSync(0, 'utf8'))) : collectFromBinary(arg);
  } catch (err) {
    process.stderr.write(`cannot run ${arg}: ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
  let policy;
  try {
    policy = parsePolicy(readFileSync(FLAGS_FILE, 'utf8'));
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }
  const report = evaluateBuild(input, policy);
  process.stdout.write(`${JSON.stringify(report)}\n`);
  return report.violations.length === 0 && report.missing.length === 0 ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
