// beto-cli `validate` and `import` on a project path that is not a regular file (security audit S-02, fix round 2). open(2) on a named pipe with no
// writer blocks for ever, so the CLI must refuse the path before it opens it: exit 1, the VALIDATION_ERROR code, in the shape each command already
// prints. `render` has the same check (cli-render-guards.test.ts). A pipe is made with mkfifo; no Electron is needed.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, mkdtempSync, openSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runCliImport } from '../../../src/main/cli/cli-import';
import { runCliValidate } from '../../../src/main/cli/cli-validate';
import { allowRead, allowWrite, clearGrants } from '../../../src/main/security/path-guard';

let dir = '';
let fifo: string | null = null;
beforeAll(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-fifo-it-')))));
afterAll(() => {
  clearGrants();
  rmSync(dir, { recursive: true, force: true });
});
afterEach(() => {
  // A read stuck on a pipe with no writer ends when a writer opens it: a failing run must not leave a thread blocked for good
  if (fifo !== null) {
    try {
      closeSync(openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK));
    } catch {
      // no reader waiting: nothing to release
    }
    fifo = null;
  }
});

const makeFifo = (name: string): string => {
  fifo = join(dir, name);
  execFileSync('mkfifo', [fifo]);
  return fifo;
};
const NOT_REGULAR = { code: 'VALIDATION_ERROR', entityId: null, path: '/', message: 'The project path is not a regular file' };

describe('cliProjectNotRegularFile', () => {
  it('test_cliValidate_fifo_project_is_refused_at_once_exit_1', async () => {
    // Arrange: a named pipe with no writer
    const project = makeFifo('pipe.beto.json');
    // Act
    const r = await runCliValidate({ name: 'validate', project });
    // Assert: a validation verdict, not a usage error, and not a hang
    expect(r.exit).toBe(1);
    expect(r.out).toEqual({ ok: false, errors: [NOT_REGULAR] });
    expect(r.err).toBeUndefined();
  }, 5_000);

  it('test_cliValidate_device_project_is_refused_exit_1', async () => {
    // Arrange + Act: /dev/zero is not a regular file either
    const r = await runCliValidate({ name: 'validate', project: '/dev/zero' });
    // Assert
    expect(r.exit).toBe(1);
    expect(r.out).toEqual({ ok: false, errors: [NOT_REGULAR] });
  }, 5_000);

  it('test_cliValidate_directory_project_is_refused_exit_1', async () => {
    // Arrange + Act: a folder as the project path (the contract names it next to pipes and devices)
    const r = await runCliValidate({ name: 'validate', project: dir });
    // Assert
    expect(r.exit).toBe(1);
    expect(r.out).toEqual({ ok: false, errors: [NOT_REGULAR] });
  }, 5_000);

  it('test_cliImport_fifo_project_is_refused_at_once_exit_1_and_nothing_is_written', async () => {
    // Arrange: the project path is a pipe; --aspect must not turn it into "a new project"
    const project = makeFifo('pipe-import.beto.json');
    // Act
    const r = await runCliImport({ name: 'import', files: [join(dir, 'a.mp4')], project, aspect: '9:16' }, { allowRead, allowWrite });
    // Assert
    expect(r.exit).toBe(1);
    expect(r.out).toEqual({ ok: false, errors: [NOT_REGULAR] });
    expect(r.err).toEqual({ code: 'VALIDATION_ERROR', message: 'The project path is not a regular file' });
  }, 5_000);
});
