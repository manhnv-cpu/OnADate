// probe-startup-switches runner (T-098): real spawn, temp dirs, 127.0.0.1 connect probe and fd3/fd4 pipes against a FAKE
// BETO.app whose binary is a node script. No Electron and no packaged app: the fake imitates the guard (and, in mode
// `effects`, every pre-JS effect the probe must catch), so these tests show the runner observes what the verdict needs.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { probeStartupSwitches } from './probe-startup-switches.mjs';
import { SWITCH_CASES } from './probe-startup-switches-cases.mjs';

const dirs = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });
const scratch = (name) => { const d = mkdtempSync(path.join(tmpdir(), `probe-switches-${name}-`)); dirs.push(d); return d; };

// Fake app body (CommonJS, run by this node). MODE: `refuse` = guard + the T-097 residuals only; `effects` = also every
// effect the probe must catch; `hang` = never exits; `late-port` = a grandchild opens the port after the main process exited;
// `crash` = exit 9 with a detail line; `flood` = 200 KB of stderr, exit 9; `stubborn` = ignores SIGTERM, exits by itself at 5 s.
const FAKE_BODY = String.raw`
const fs = require('node:fs'); const net = require('node:net'); const { spawn, spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
const value = (n) => { const a = args.find((x) => x.startsWith('--' + n + '=')); return a === undefined ? undefined : a.slice(n.length + 3); };
if (process.env.ELECTRON_RUN_AS_NODE) { process.stderr.write('bad option\n'); process.exit(9); }
if (Object.keys(process.env).some((k) => k.startsWith('DYLD_'))) { process.stderr.write('dyld env leaked\n'); process.exit(9); }
if (MODE === 'crash') { process.stderr.write('bad option: --foo crash detail\n'); process.exitCode = 9; return; }
if (MODE === 'flood') { process.stderr.write(('noise '.repeat(15) + '\n').repeat(2200)); process.exitCode = 9; return; }
if (MODE === 'stubborn') { process.on('SIGTERM', () => {}); setTimeout(() => process.exit(0), 5000); return; }
if (MODE === 'hang') { setInterval(() => {}, 1000); } else if (MODE === 'late-port') {
  const port = Number(value('remote-debugging-port'));
  const code = 'require("node:net").createServer().listen(' + port + ', "127.0.0.1", () => setTimeout(() => process.exit(0), 900));';
  spawn(process.execPath, ['-e', code], { detached: true, stdio: 'ignore' }).unref();
  process.stderr.write('BETO refused command-line switches: --remote-debugging-port\n'); process.exit(1);
} else {
  const bad = MODE === 'effects';
  const prefix = value('gpu-launcher') ?? value('utility-cmd-prefix') ?? value('renderer-cmd-prefix');
  if (bad && prefix) spawnSync(prefix, ['/usr/bin/true']);
  const log = value('log-file');
  if (log && args.includes('--enable-logging')) fs.writeFileSync(log, bad ? 'log line\n' : '');
  const udd = value('user-data-dir');
  if (udd) { fs.mkdirSync(udd, { recursive: true }); if (bad) fs.writeFileSync(udd + '/Local State', '{}'); }
  if (bad && args.includes('--remote-debugging-pipe')) fs.writeSync(4, '{"id":1,"result":{}}\0');
  const finish = () => { process.stderr.write('BETO refused command-line switches: ' + args.map((a) => a.split('=')[0]).join(' ') + '\n'); process.exit(1); };
  const port = value('remote-debugging-port');
  if (bad && port) net.createServer().listen(Number(port), '127.0.0.1', () => setTimeout(finish, 300)); else finish();
}`;

/** `interpreter` overrides the shebang (a missing one makes the spawn itself fail). */
function fakeApp(mode, interpreter = process.execPath) {
  const app = path.join(scratch('app'), 'BETO.app');
  const bin = path.join(app, 'Contents', 'MacOS', 'BETO');
  mkdirSync(path.dirname(bin), { recursive: true });
  writeFileSync(bin, `#!${interpreter}\nconst MODE = ${JSON.stringify(mode)};\n(() => {${FAKE_BODY}\n})();\n`, { mode: 0o755 });
  return app;
}
const ONE = SWITCH_CASES.slice(0, 1);
async function probe(app, { env = {}, ...opts } = {}) {
  const out = [];
  const err = [];
  const tmpRoot = opts.tmpRoot ?? scratch('tmp');
  const code = await probeStartupSwitches(app, env, { out: (s) => out.push(s), err: (s) => err.push(s) }, { graceMs: 150, tmpRoot, ...opts });
  return { code, out, err, tmpRoot };
}

test('test_probeSwitches_runner_app_that_only_refuses_exits_0_and_cleans_its_temp_dirs', async () => {
  // Arrange: the host env carries ELECTRON_RUN_AS_NODE (as in a Claude Code shell) and a DYLD_ variable; neither may reach
  // the app (the fake exits 9 when it sees one). DYLD_PROBE_TEST is not a variable dyld acts on.
  const app = fakeApp('refuse');
  // Act
  const r = await probe(app, { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', DYLD_PROBE_TEST: '1' } });
  // Assert
  assert.deepEqual(r.err, []);
  assert.equal(r.code, 0);
  for (const c of SWITCH_CASES) assert.ok(r.out.includes(`[${c.name}] exit 0`), `${c.name}: ${r.out.join(' | ')}`);
  assert.ok(r.out.includes('[log-file-existing] known residual: existing.txt truncated to 0 bytes'));
  assert.ok(r.out.includes('[user-data-dir] known residual: created empty dirs udd, udd/a, udd/a/b'));
  assert.deepEqual(readdirSync(r.tmpRoot), []);
});
test('test_probeSwitches_runner_app_with_pre_js_effects_fails_every_case_and_keeps_its_dirs', async () => {
  // Arrange
  const app = fakeApp('effects');
  // Act
  const r = await probe(app);
  // Assert: each case fails for its own effect
  assert.equal(r.code, 1);
  for (const c of SWITCH_CASES) assert.ok(r.out.includes(`[${c.name}] exit 1`), `${c.name}: ${r.out.join(' | ')}`);
  const errs = r.err.join('\n');
  for (const n of ['gpu-launcher', 'utility-cmd-prefix', 'renderer-cmd-prefix']) assert.match(errs, new RegExp(`\\[${n}\\] unexpected new file marker-\\d+ \\(0 bytes\\)`));
  assert.match(errs, /\[remote-debugging-port\] 127\.0\.0\.1:\d+ accepted a connection/);
  assert.match(errs, /\[remote-debugging-pipe\] fd4 returned \d+ bytes/);
  assert.match(errs, /\[log-file-new\] unexpected new file log\.txt \(9 bytes\)/);
  assert.match(errs, /\[log-file-existing\] unexpected change of existing\.txt \(\d+ -> 9 bytes\)/);
  assert.match(errs, /\[user-data-dir\] unexpected new file udd\/a\/b\/Local State \(2 bytes\)/);
  assert.equal(readdirSync(r.tmpRoot).length, SWITCH_CASES.length);
  assert.ok(r.out.some((l) => l.startsWith('[gpu-launcher] kept ')));
});
test('test_probeSwitches_runner_app_that_never_exits_is_terminated_and_fails', async () => {
  // Arrange
  const app = fakeApp('hang');
  // Act
  const r = await probe(app, { timeoutMs: 400, cases: SWITCH_CASES.slice(0, 1) });
  // Assert
  assert.equal(r.code, 1);
  assert.ok(r.out.includes('[gpu-launcher] exit 1'));
  assert.ok(r.err.some((l) => l.includes('still running at the timeout')), r.err.join(' | '));
});
test('test_probeSwitches_runner_debug_port_opened_after_main_exit_is_caught_after_the_grace', async () => {
  // Arrange: the listener starts ~50 ms after the fake exits, so only the check after the grace period can see it
  const app = fakeApp('late-port');
  // Act
  const r = await probe(app, { graceMs: 400, cases: SWITCH_CASES.filter((c) => c.name === 'remote-debugging-port') });
  // Assert
  assert.equal(r.code, 1);
  assert.ok(r.err.some((l) => /^\[remote-debugging-port\] 127\.0\.0\.1:\d+ accepted a connection$/.test(l)), r.err.join(' | '));
  await new Promise((res) => setTimeout(res, 600)); // the grandchild exits by itself at ~900 ms
});
test('test_probeSwitches_runner_missing_binary_or_whitespace_tmp_root_exits_2', async () => {
  // Arrange
  const noBinary = path.join(scratch('nobin'), 'BETO.app');
  mkdirSync(noBinary);
  const spaced = path.join(scratch('space'), 'a b');
  mkdirSync(spaced);
  // Act
  const missing = await probe(noBinary);
  const space = await probe(fakeApp('refuse'), { tmpRoot: spaced });
  // Assert: nothing launched in either case
  assert.equal(missing.code, 2);
  assert.match(missing.err.join(' '), /not an executable: .*Contents\/MacOS\/BETO/);
  assert.equal(space.code, 2);
  assert.match(space.err.join(' '), /whitespace/);
  assert.deepEqual(readdirSync(spaced), []);
});
test('test_probeSwitches_runner_failure_prints_a_capped_excerpt_of_the_app_stderr', async () => {
  // Act: an app that crashes with a detail line, and one whose binary cannot be started at all
  const crash = await probe(fakeApp('crash'), { cases: ONE });
  const noStart = await probe(fakeApp('refuse', '/nonexistent/interpreter'), { cases: ONE });
  // Assert (review M1): the reason reaches the probe output
  assert.equal(crash.code, 1);
  assert.ok(crash.err.includes('[gpu-launcher] app stderr: bad option: --foo crash detail'), crash.err.join(' | '));
  assert.equal(noStart.code, 1);
  assert.ok(noStart.err.some((l) => /^\[gpu-launcher\] app stderr: spawn failed: E[A-Z]+$/.test(l)), noStart.err.join(' | '));
});
test('test_probeSwitches_runner_stderr_buffer_is_capped_and_says_so', async () => {
  // Act: ~200 KB of stderr
  const r = await probe(fakeApp('flood'), { cases: ONE });
  // Assert
  assert.equal(r.code, 1);
  assert.ok(r.err.includes('[gpu-launcher] app stderr truncated at 65536 chars'), r.err.slice(-3).join(' | '));
  assert.ok(r.err.join('\n').length < 4000);
});
test('test_probeSwitches_runner_child_ignoring_sigterm_is_sigkilled_within_the_bound', { timeout: 8000 }, async () => {
  // Arrange: the fake ignores SIGTERM and would exit 0 by itself only at 5 s (review M2 mB). A new script file takes ~300 ms
  // to first exec on macOS, so the timeout leaves room for the handler to be installed.
  const t0 = Date.now();
  // Act
  const r = await probe(fakeApp('stubborn'), { cases: ONE, timeoutMs: 1500, killGraceMs: 300 });
  // Assert
  assert.ok(Date.now() - t0 < 4000, `took ${Date.now() - t0} ms`);
  assert.ok(r.out.some((l) => l.startsWith('[gpu-launcher] app signal SIGKILL in ')), r.out.join(' | '));
  assert.ok(r.err.some((l) => l.includes('still running at the timeout')));
});
test('test_probeSwitches_runner_symlinked_tmp_root_resolving_to_whitespace_exits_2', async () => {
  // Arrange (review L1): the given root has no space, its realpath has one
  const target = path.join(scratch('symspace'), 'x y');
  mkdirSync(target);
  const link = path.join(scratch('symlink'), 'tmp-link');
  symlinkSync(target, link);
  // Act
  const r = await probe(fakeApp('refuse'), { tmpRoot: link, cases: ONE });
  // Assert: refused before any launch, nothing created
  assert.equal(r.code, 2);
  assert.match(r.err.join(' '), /whitespace/);
  assert.deepEqual(readdirSync(target), []);
});
