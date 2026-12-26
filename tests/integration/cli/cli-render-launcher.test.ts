// beto-cli `render` through the real launcher and the real Electron on out/main/cli.js (FR-001 AC 3, plan step 9), plus the startup checks for a CLI
// started straight from Electron. Needs a build: run under the out/ lock after `npm run build` (or gate:release). Each run gets its own TMPDIR, so a
// leftover folder is attributable to that run. The render-core cases (no Electron) are in cli-render.test.ts, the signal cases in cli-render-signals.test.ts.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { setupRenderRig } from './cli-render-kit';
import type { RenderRig } from './cli-render-kit';

const REPO = resolve(__dirname, '../../..');
const LAUNCHER = join(REPO, 'scripts/cli/beto-cli.mjs');
const ENTRY = join(REPO, 'out/main/cli.js');
const electronPath = createRequire(__filename)('electron') as string;

let rig: RenderRig;
beforeAll(() => {
  if (!existsSync(ENTRY)) throw new Error('out/main/cli.js is missing: run `npm run build` (under the out/ lock) before this test');
  rig = setupRenderRig();
});
afterAll(() => rig.cleanup());

const jsonLines = (text: string): Record<string, unknown>[] => text.split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l) as Record<string, unknown>);
const leftovers = (): string[] => readdirSync(rig.tmpRoot).filter((n) => n.startsWith('beto-cli-'));
const env = (extra: Record<string, string> = {}): NodeJS.ProcessEnv => {
  const { ELECTRON_RUN_AS_NODE: _drop, ...rest } = process.env;
  return { ...rest, TMPDIR: rig.tmpRoot, ...extra };
};

describe('cliRenderLauncher', () => {
  it('test_cliRender_through_the_launcher_writes_the_file_prints_done_and_leaves_no_temp_folder', () => {
    // Arrange
    const { path } = rig.writeProject({ seconds: 2 });
    const output = join(rig.dir, 'launcher.mp4');
    // Act
    const r = spawnSync(process.execPath, [LAUNCHER, 'render', path, output, '--preset', 'vertical1080', '--quality', '0'], { encoding: 'utf8', env: env(), timeout: 90_000 });
    // Assert
    expect(r.status).toBe(0);
    expect(jsonLines(r.stdout).at(-1)).toEqual({ type: 'done', outputPath: output });
    expect(existsSync(output)).toBe(true);
    for (const line of jsonLines(r.stderr)) expect(['diag']).toContain(line.type); // stderr holds JSON only (and the test-build window diagnostic)
    expect(leftovers()).toEqual([]);
  }, 120_000);

  it.each([
    ['before_the_separator', (e: string) => [e, '--remote-debugging-port=0', '--', 'capabilities'], '--remote-debugging-port'],
    ['without_any_separator', (e: string) => [e, '--remote-debugging-port=0', 'capabilities'], '--remote-debugging-port'],
    ['after_the_command_without_a_separator', (e: string) => [e, 'capabilities', '--remote-debugging-port=0'], '--remote-debugging-port'],
    ['before_the_entry_file', (e: string) => ['--inspect=0', e, '--', 'capabilities'], '--inspect'],
  ] as const)('test_cliMain_direct_run_with_a_switch_%s_is_refused_with_exit_2', (_name, argv, switchName) => {
    // Arrange + Act: Electron started without the launcher; the switches are Chromium's or Node's, read before any of our code runs
    const r = spawnSync(electronPath, argv(ENTRY), { encoding: 'utf8', env: env(), timeout: 90_000 });
    // Assert: refused at once (nothing run), and the refusal names the switch, so it is not the later "unknown option" usage error
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    const refusal = jsonLines(r.stderr.split('\n').filter((l) => l.startsWith('{')).join('\n')).at(-1);
    expect(refusal).toMatchObject({ code: 'USAGE' });
    expect(String(refusal?.message)).toContain('not accepted');
    expect(String(refusal?.message)).toContain(switchName);
    expect(leftovers()).toEqual([]);
  });

  it('test_cliMain_direct_run_without_a_separator_is_refused_even_with_no_switch', () => {
    // Arrange + Act: the launcher always puts `--` before the user's arguments; a run without it is not the supported way to start the CLI
    const r = spawnSync(electronPath, [ENTRY, 'capabilities'], { encoding: 'utf8', env: env(), timeout: 90_000 });
    // Assert
    expect(r.status).toBe(2);
    expect(r.stdout).toBe('');
    expect(jsonLines(r.stderr.split('\n').filter((l) => l.startsWith('{')).join('\n')).at(-1)).toMatchObject({ code: 'USAGE', message: expect.stringContaining('beto-cli.mjs') });
  });

  it('test_cliMain_direct_run_does_not_use_a_user_data_folder_it_did_not_make', () => {
    // Arrange: a folder that is not one the launcher makes (wrong name), named in BETO_CLI_USER_DATA_DIR
    const foreign = join(rig.dir, 'not-a-launcher-folder');
    mkdirSync(foreign, { mode: 0o700 });
    // Act
    const r = spawnSync(electronPath, [ENTRY, '--', 'capabilities'], { encoding: 'utf8', env: env({ BETO_CLI_USER_DATA_DIR: foreign }), timeout: 90_000 });
    // Assert: the command ran and Chromium wrote nothing into the named folder. (The folder the CLI made for itself is removed on a normal `exit` only
    // as far as Chromium lets it: Chromium re-creates it during app.exit, which is why the launcher owns the cleanup; a direct run can leave one.)
    expect(r.status).toBe(0);
    expect(readdirSync(foreign)).toEqual([]);
  });
});
