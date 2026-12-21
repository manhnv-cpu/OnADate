// beto-cli `render` guards (FR-001 AC 6, plan A1-6): the app's S-03 output rules still hold from the CLI, the CLI writes only the output file and
// its own temp folder (which it removes), and every ffmpeg argument list it hands to the job runner passes the spawn policy.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, existsSync, openSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { validateFfmpegArgs } from '../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { createJobRunner } from '../../../src/main/jobs/job-runner';
import type { JobSpec } from '../../../src/main/jobs/job-types';
import { GOOD_FIXTURE, setupRenderRig } from './cli-render-kit';
import type { RenderRig } from './cli-render-kit';

let rig: RenderRig;
let fifo: string | null = null;
beforeAll(() => void (rig = setupRenderRig()));
afterAll(() => rig.cleanup());
afterEach(() => {
  // A read that is stuck on a FIFO with no writer ends when a writer opens it: a failing run must not leave a thread blocked for good
  if (fifo !== null) {
    try {
      closeSync(openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK));
    } catch {
      // no reader waiting: nothing to release
    }
    fifo = null;
  }
});

const snapshot = (dir: string): string[] => readdirSync(dir).sort();

describe('cliRenderGuards', () => {
  it('test_cliRender_output_equal_to_an_asset_is_refused_is_input', async () => {
    // Arrange: the output path is the project's own media file
    const { path, mediaPath } = rig.writeProject();
    const before = { bytes: readFileSync(mediaPath).length, mtime: statSync(mediaPath).mtimeMs };
    // Act
    const r = await rig.render(rig.command({ project: path, output: mediaPath }));
    // Assert: refused with the S-03 reason, the source media is untouched
    expect(r.exit).toBe(1);
    expect(r.lines).toEqual([{ type: 'error', code: 'EXPORT_OUTPUT_EXISTS', reason: 'is-input' }]);
    expect({ bytes: readFileSync(mediaPath).length, mtime: statSync(mediaPath).mtimeMs }).toEqual(before);
  });

  it('test_cliRender_output_not_mp4_exits_1_extension', async () => {
    // Arrange
    const { path } = rig.writeProject();
    const output = join(rig.dir, 'movie.mov');
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert
    expect(r.exit).toBe(1);
    expect(r.lines).toEqual([{ type: 'error', code: 'VALIDATION_ERROR', reason: 'extension' }]);
    expect(existsSync(output)).toBe(false);
  });

  it('test_cliRender_does_not_write_outside_output_and_its_tmp', async () => {
    // Arrange: a project in its own folder, so "the fixture dir" holds exactly the project and the media
    const { path } = rig.writeProject({ name: 'guard-write.beto.json' });
    const projectBytes = readFileSync(path);
    const mediaDir = join(rig.dir, 'media');
    const [dirBefore, mediaBefore, tmpBefore] = [snapshot(rig.dir), snapshot(mediaDir), snapshot(rig.tmpRoot)];
    const output = join(rig.dir, 'only-this.mp4');
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert: exactly one new file (the output), the media folder and the project are as they were, the CLI's temp folder is gone
    expect(r.exit).toBe(0);
    expect(snapshot(rig.dir)).toEqual([...dirBefore, 'only-this.mp4'].sort());
    expect(snapshot(mediaDir)).toEqual(mediaBefore);
    expect(readFileSync(path).equals(projectBytes)).toBe(true);
    expect(snapshot(rig.tmpRoot)).toEqual(tmpBefore);
    expect(snapshot(rig.tmpRoot).filter((n) => n.startsWith('beto-cli-export-'))).toEqual([]);
  }, 120_000);

  it('test_cliRender_failed_export_leaves_no_temp_folder_and_no_output', async () => {
    // Arrange: a project whose media is not there fails after the temp folder is made
    const { path } = rig.writeProject({ assetPath: join(rig.dir, 'media', 'absent.mp4') });
    const tmpBefore = snapshot(rig.tmpRoot);
    const output = join(rig.dir, 'failed.mp4');
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert
    expect(r.exit).toBe(1);
    expect(snapshot(rig.tmpRoot)).toEqual(tmpBefore);
    expect(existsSync(output)).toBe(false);
  });

  it('test_cliRender_spawned_args_pass_validateFfmpegArgs', async () => {
    // Arrange: a runner that records every job spec it is given
    const specs: JobSpec[] = [];
    const { path } = rig.writeProject({ name: 'guard-args.beto.json' });
    // Act
    const r = await rig.render(rig.command({ project: path, output: join(rig.dir, 'args.mp4') }), {
      createRunner: (deps) => {
        const runner = createJobRunner(deps);
        return { ...runner, enqueue: (spec) => (specs.push(spec), runner.enqueue(spec)) };
      },
    });
    // Assert: at least one export job, and every step's argument list is accepted by the app's spawn policy
    expect(r.exit).toBe(0);
    const argLists = specs.flatMap((s) => (s.steps ? s.steps.map((step) => step.args) : [s.args]));
    expect(specs.length).toBeGreaterThan(0);
    expect(argLists.length).toBeGreaterThan(0);
    for (const args of argLists) expect(validateFfmpegArgs(args)).toEqual({ ok: true });
    expect(argLists.some((args) => args.includes(GOOD_FIXTURE) || args.some((a) => a.endsWith(GOOD_FIXTURE)))).toBe(true);
  }, 120_000);

  it('test_cliRender_fifo_project_file_is_refused_at_once_exit_1', async () => {
    // Arrange: a named pipe with no writer as the project path (open(2) on it blocks for ever; the first signal used to be swallowed too)
    fifo = join(rig.dir, 'pipe.beto.json');
    execFileSync('mkfifo', [fifo]);
    // Act
    const r = await rig.render(rig.command({ project: fifo }));
    // Assert: refused before any read, with the validation error shape and its own reason; nothing was started
    expect(r.exit).toBe(1);
    expect(r.lines).toEqual([{ type: 'error', code: 'VALIDATION_ERROR', reason: 'project-not-regular-file' }]);
    expect(snapshot(rig.tmpRoot).filter((n) => n.startsWith('beto-cli-export-'))).toEqual([]);
  }, 10_000);

  it('test_cliRender_device_project_file_is_refused_exit_1', async () => {
    // Arrange + Act: /dev/zero is not a regular file either
    const r = await rig.render(rig.command({ project: '/dev/zero' }));
    // Assert
    expect(r.exit).toBe(1);
    expect(r.lines).toEqual([{ type: 'error', code: 'VALIDATION_ERROR', reason: 'project-not-regular-file' }]);
  }, 10_000);

  it('test_cliRender_signal_while_the_project_read_is_stuck_exits_130', async () => {
    // Arrange: the read never returns (a file that swapped to a pipe after the check); the first signal comes 50 ms later
    const { path } = rig.writeProject({ name: 'stuck-read.beto.json' });
    const abort = new AbortController();
    setTimeout(() => abort.abort(), 50);
    // Act
    const r = await rig.render(rig.command({ project: path }), { signal: abort.signal, readProject: () => new Promise(() => undefined) });
    // Assert
    expect(r.exit).toBe(130);
    expect(r.lines).toEqual([{ type: 'error', code: 'JOB_CANCELLED' }]);
  }, 10_000);

  it('test_cliRender_signal_while_the_project_is_being_opened_exits_130', async () => {
    // Arrange: the second read of the project (openProjectFile, which grants the assets) never returns
    const { path } = rig.writeProject({ name: 'stuck-open.beto.json' });
    const abort = new AbortController();
    setTimeout(() => abort.abort(), 50);
    // Act
    const r = await rig.render(rig.command({ project: path }), { signal: abort.signal, openProject: () => new Promise(() => undefined) });
    // Assert
    expect(r.exit).toBe(130);
    expect(r.lines).toEqual([{ type: 'error', code: 'JOB_CANCELLED' }]);
  }, 10_000);
});
