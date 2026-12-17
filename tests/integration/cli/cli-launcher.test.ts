// The real launcher (scripts/cli/beto-cli.mjs) starting the real Electron on out/main/cli.js. Needs a build: run under the out/ lock after
// `npm run gate:release` (or any electron-vite build). Each run gets its own TMPDIR so a leftover folder is attributable to that run.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createConnection, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const REPO = resolve(__dirname, '../../..');
// BETO_CLI_TEST_LAUNCHER points the test at a modified copy of the launcher (mutation check: the test must go red when `--` is dropped).
const LAUNCHER = process.env.BETO_CLI_TEST_LAUNCHER ?? join(REPO, 'scripts/cli/beto-cli.mjs');

let tmp = '';
let debugPort = 0;
/** A port nothing listens on right now (the OS picks it), so the test does not depend on 9222 being free on a developer machine. */
const freePort = (): Promise<number> =>
  new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number };
      server.close(() => done(port));
    });
  });
beforeAll(async () => {
  if (!existsSync(join(REPO, 'out/main/cli.js'))) throw new Error('out/main/cli.js is missing: run `npm run build` (under the out/ lock) before this test');
  if (process.env.BETO_CLI_TEST_LAUNCHER) process.stderr.write(`[cli-launcher.test] NOTE: BETO_CLI_TEST_LAUNCHER is set, the launcher under test is ${LAUNCHER}, not scripts/cli/beto-cli.mjs\n`);
  tmp = mkdtempSync(join(tmpdir(), 'beto-cli-launcher-it-'));
  debugPort = await freePort();
});
afterAll(() => rmSync(tmp, { recursive: true, force: true })); // the folder this test made above

const run = (...args: string[]) => spawnSync(process.execPath, [LAUNCHER, ...args], { encoding: 'utf8', env: { ...process.env, TMPDIR: tmp }, timeout: 90_000 });
const leftovers = (): string[] => readdirSync(tmp).filter((name) => name.startsWith('beto-cli-'));
const listening = (port: number): Promise<boolean> =>
  new Promise((done) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.once('connect', () => (socket.destroy(), done(true)));
    socket.once('error', () => done(false));
  });
const lastLine = (text: string): { code?: string; message?: string } => JSON.parse(text.trim().split('\n').at(-1) ?? '{}') as { code?: string; message?: string };

describe('cliLauncher', () => {
  it('test_cliLauncher_chromium_switch_after_command_is_a_usage_error_not_an_electron_switch', async () => {
    // Arrange: nothing listens on the port before the run
    expect(await listening(debugPort)).toBe(false);
    // Act
    const r = run('validate', `--remote-debugging-port=${debugPort}`, '--inspect=0', 'x.beto.json');
    // Assert: our parser rejected the switch as a user option and exited 2
    expect(r.status).toBe(2);
    expect(lastLine(r.stderr)).toMatchObject({ code: 'USAGE' });
    expect(lastLine(r.stderr).message).toContain('--remote-debugging-port');
    // Assert: Electron never acted on it. Dropping the launcher's `--` still gives exit 2 (the parser rejects the switch), but Chromium and
    // Node then print these banners to stderr while they run, so stderr must be the CLI's JSON lines and nothing else.
    expect(r.stderr).not.toContain('DevTools listening');
    expect(r.stderr).not.toContain('Debugger listening');
    for (const line of r.stderr.split('\n').filter((l) => l.trim() !== '')) expect(() => JSON.parse(line), line).not.toThrow();
    expect(await listening(debugPort)).toBe(false);
    expect(leftovers()).toEqual([]);
    // Assert: stdout is one JSON object whose `usage` array is machine-readable and whose hint is a separate field
    const out = JSON.parse(r.stdout.trim()) as { usage: string[]; note: string };
    expect(out.usage.every((line) => line.startsWith('beto-cli '))).toBe(true);
    expect(out.note).toContain('node scripts/cli/beto-cli.mjs');
  });

  it('test_cliLauncher_capabilities_run_exits_0_with_one_json_line_and_leaves_no_temp_folder', () => {
    // Act
    const r = run('capabilities');
    // Assert
    expect(r.status).toBe(0);
    expect(JSON.parse(r.stdout.trim()) as { schemaVersion: number }).toMatchObject({ schemaVersion: expect.any(Number) as number });
    expect(leftovers()).toEqual([]);
  });
});
