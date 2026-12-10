#!/usr/bin/env node
// verify:switches - launches a PACKAGED BETO.app once per startup-switch case and checks that the JS guard refused it before
// the switch had any effect beyond the accepted residual (T-098, audit S-02; cases and verdict: probe-startup-switches-cases.mjs).
// usage: node scripts/release/probe-startup-switches.mjs <path-to-BETO.app>
// Every launch passes a switch the guard refuses, so no window opens. Each case runs in its own mkdtemp dir under os.tmpdir()
// (removed on pass, kept and printed on failure); the child gets the host env without ELECTRON_* and DYLD_*. A child still
// running after 20 s is terminated (SIGTERM, then SIGKILL) and the case fails; no other process is signalled. Network: only
// connect attempts to 127.0.0.1:<free port>.
// Prints `[<case>] exit <n>` per case; violations go to stderr. exit 0 all cases pass, 1 a case failed, 2 usage / invalid input.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { EXISTING_CONTENT, EXISTING_FILE, MARKER_SCRIPT, SWITCH_CASES, evaluateCase, snapshotDiff, stderrExcerpt } from './probe-startup-switches-cases.mjs';

export * from './probe-startup-switches-cases.mjs';

const DEFAULTS = { timeoutMs: 20_000, graceMs: 1_500, killGraceMs: 3_000, pollMs: 10 };
const STDERR_CAP = 65_536; // chars kept from the app's stderr; the guard line comes first
// Touches marker-<pid> next to itself, then runs the wrapped command (Chromium passes the real helper as arguments).
const MARKER_BODY = '#!/bin/sh\n# verify:switches marker: a launcher-prefix switch executed this script.\ntouch "$(dirname "$0")/marker-$$"\nexec "$@"\n';
const CDP_REQUEST = '{"id":1,"method":"Browser.getVersion"}\0';
const defaultIo = { out: (s) => process.stdout.write(`${s}\n`), err: (s) => process.stderr.write(`${s}\n`) };

/** Every entry under `root` (lstat, symlinks not followed) as `{ rel, type, size, sha }`, keyed by posix `rel`. */
export function snapshotDir(root) {
  const map = new Map();
  const visit = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      const st = lstatSync(full);
      if (st.isDirectory()) { map.set(rel, { rel, type: 'dir', size: 0, sha: '' }); visit(full); }
      else if (st.isFile()) map.set(rel, { rel, type: 'file', size: st.size, sha: createHash('sha256').update(readFileSync(full)).digest('hex') });
      else map.set(rel, { rel, type: st.isSymbolicLink() ? 'symlink' : 'other', size: st.size, sha: '' });
    }
  };
  visit(root);
  return map;
}

const childEnv = (env) => Object.fromEntries(Object.entries(env).filter(([k]) => !k.startsWith('ELECTRON_') && !k.startsWith('DYLD_')));
const isExecutable = (file) => {
  try { accessSync(file, constants.X_OK); return statSync(file).isFile(); } catch { return false; }
};
/** A free TCP port on 127.0.0.1 (bound by the OS, then released). */
const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer();
  server.once('error', reject);
  server.listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => resolve(port)); });
});
/** true when something accepts a TCP connection on 127.0.0.1:port. */
const portOpen = (port) => new Promise((resolve) => {
  const sock = net.connect({ host: '127.0.0.1', port });
  const done = (open) => { sock.destroy(); resolve(open); };
  sock.once('connect', () => done(true));
  sock.once('error', () => done(false));
  sock.setTimeout(200, () => done(false));
});

/** One launch: exit code/signal, stderr, timeout, connect probe while it lives, bytes back on fd4 for the pipe case. */
async function launch(bin, args, env, { port, pipe }, opts) {
  const t0 = Date.now();
  const child = spawn(bin, args, { env, shell: false, stdio: ['ignore', 'pipe', 'pipe', ...(pipe ? ['pipe', 'pipe'] : [])] });
  let stderr = '';
  let stderrTruncated = false;
  let fd4Bytes = 0;
  let timedOut = false;
  let portOpened = false;
  let alive = true;
  child.stdout.resume();
  child.stderr.on('data', (d) => {
    stderr += d; // at most STDERR_CAP + one chunk is held
    if (stderr.length > STDERR_CAP) { stderr = stderr.slice(0, STDERR_CAP); stderrTruncated = true; }
  });
  if (pipe) {
    for (const fd of [3, 4]) child.stdio[fd].on('error', () => {});
    child.stdio[4].on('data', (d) => { fd4Bytes += d.length; });
    child.stdio[3].write(CDP_REQUEST);
  }
  const exited = new Promise((resolve) => {
    child.once('exit', (code, signal) => { alive = false; resolve({ code, signal }); });
    child.once('error', (e) => { alive = false; stderr += `spawn failed: ${e.code ?? 'error'}\n`; resolve({ code: null, signal: null }); });
  });
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill('SIGTERM');
    setTimeout(() => { if (alive) child.kill('SIGKILL'); }, opts.killGraceMs).unref();
  }, opts.timeoutMs);
  const poller = (async () => {
    while (port && alive) {
      if (await portOpen(port)) portOpened = true;
      await sleep(opts.pollMs);
    }
  })();
  const { code, signal } = await exited;
  const ms = Date.now() - t0;
  clearTimeout(timer);
  await poller;
  await sleep(opts.graceMs); // late markers, late stderr, a server that outlives the main process
  if (port && (await portOpen(port))) portOpened = true;
  for (const s of child.stdio) s?.destroy();
  return { code, signal, ms, timedOut, stderr, stderrTruncated, portOpened, fd4Bytes };
}

async function runCase(bin, def, env, dir, opts) {
  const ctx = { dir, port: def.needs.port ? await freePort() : 0 };
  if (def.needs.marker) writeFileSync(path.join(dir, MARKER_SCRIPT), MARKER_BODY, { mode: 0o755 });
  if (def.needs.existing) writeFileSync(path.join(dir, EXISTING_FILE), EXISTING_CONTENT);
  const before = snapshotDir(dir);
  const portOpenBefore = ctx.port ? await portOpen(ctx.port) : false;
  const obs = await launch(bin, def.args(ctx), env, { port: ctx.port, pipe: def.needs.pipe === true }, opts);
  const verdict = evaluateCase(def, { ...obs, portOpenBefore, diff: snapshotDiff(before, snapshotDir(dir)) }, ctx);
  const how = obs.signal ? `signal ${obs.signal}` : `rc ${obs.code}`;
  return { ...verdict, info: [`app ${how} in ${obs.ms} ms`, ...verdict.info], stderr: obs.stderr, stderrTruncated: obs.stderrTruncated };
}

export async function probeStartupSwitches(app, env, io = defaultIo, options = {}) {
  const opts = { ...DEFAULTS, tmpRoot: tmpdir(), cases: SWITCH_CASES, ...options };
  const bin = path.join(app, 'Contents', 'MacOS', 'BETO');
  if (!isExecutable(bin)) { io.err(`not an executable: ${bin}`); return 2; }
  let root;
  try { root = realpathSync(opts.tmpRoot); } catch { io.err(`temp root not found: ${opts.tmpRoot}`); return 2; }
  // Checked on the resolved path the cases really use (review L1): a symlinked TMPDIR may hide a space.
  if (/\s/.test(root)) { io.err(`temp root contains whitespace, a launcher prefix would be split there: ${root}`); return 2; }
  const cleanEnv = childEnv(env);
  let code = 0;
  for (const def of opts.cases) {
    const dir = realpathSync(mkdtempSync(path.join(root, `beto-switch-probe-${def.name}-`)));
    let result;
    try { result = await runCase(bin, def, cleanEnv, dir, opts); } catch (e) { result = { violations: [e instanceof Error ? e.message : String(e)], info: [] }; }
    for (const line of result.info) io.out(`[${def.name}] ${line}`);
    for (const v of result.violations) io.err(`[${def.name}] ${v}`);
    if (result.violations.length > 0) {
      for (const line of stderrExcerpt(result.stderr ?? '')) io.err(`[${def.name}] app stderr: ${line}`);
      if (result.stderrTruncated) io.err(`[${def.name}] app stderr truncated at ${STDERR_CAP} chars`);
    }
    io.out(`[${def.name}] exit ${result.violations.length === 0 ? 0 : 1}`);
    if (result.violations.length > 0) { code = 1; io.out(`[${def.name}] kept ${dir}`); }
    else rmSync(dir, { recursive: true, force: true }); // only the mkdtemp dir this run created
  }
  return code;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length !== 1) { process.stderr.write('usage: probe-startup-switches.mjs <path-to-BETO.app>\n'); process.exitCode = 2; }
  else process.exitCode = await probeStartupSwitches(path.resolve(args[0]), process.env);
}
