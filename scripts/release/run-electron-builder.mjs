#!/usr/bin/env node
// Runs electron-builder for the local ad-hoc `.app` (phase 13b). Inputs come from the environment, are validated, and reach
// electron-builder only as argv entries (shell: false), so a value can never become another option or a shell command.
//   BETO_SIGN_IDENTITY  empty = ad-hoc ("-"); otherwise the SHA-1 (40 hex) of a certificate (electron-builder would otherwise match names by substring)
//   BETO_BUILD_VERSION  optional version to build (e.g. 0.1.1 for the update drill), `^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$`
// exit 0 built, 2 invalid input, otherwise the electron-builder exit code (1 when it could not start).
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REPO_ROOT = path.resolve(import.meta.dirname, '..', '..');
const BASE_ARGS = ['--mac', 'dir', '--arm64', '--publish', 'never'];

export const isSafeVersion = (v) => typeof v === 'string' && /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/.test(v);
export const isSha1Identity = (v) => typeof v === 'string' && /^[0-9A-Fa-f]{40}$/.test(v);

/** electron-builder argv for `env`, or null when BETO_SIGN_IDENTITY / BETO_BUILD_VERSION are malformed. */
export function electronBuilderArgs(env) {
  const identity = env.BETO_SIGN_IDENTITY ?? '';
  const version = env.BETO_BUILD_VERSION ?? '';
  if (identity !== '' && !isSha1Identity(identity)) return null;
  if (version !== '' && !isSafeVersion(version)) return null;
  return [...BASE_ARGS, `-c.mac.identity=${identity === '' ? '-' : identity}`, ...(version === '' ? [] : [`-c.extraMetadata.version=${version}`])];
}

export function main(env, { spawn = spawnSync } = {}) {
  const args = electronBuilderArgs(env);
  if (args === null) {
    process.stderr.write('invalid BETO_SIGN_IDENTITY (need 40 hex chars or empty) or BETO_BUILD_VERSION (need x.y.z[-tag])\n');
    return 2;
  }
  const result = spawn(path.join(REPO_ROOT, 'node_modules', '.bin', 'electron-builder'), args, { cwd: REPO_ROOT, stdio: 'inherit', shell: false });
  if (result.error) process.stderr.write(`cannot run electron-builder: ${result.error.message}\n`);
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main(process.env);
