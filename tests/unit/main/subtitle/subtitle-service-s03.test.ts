// S-03 on the subtitle import path: what the service does with paths that are not a plain granted `.srt` file, and a warnings flood.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, mkdirSync, mkdtempSync, openSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Result } from '@shared/ipc-contract';
import { MAX_SRT_WARNINGS } from '@shared/srt/srt';
import { createSubtitleService } from '../../../../src/main/subtitle/subtitle-service';
import { allowRead, clearGrants, resolveAllowed } from '../../../../src/main/security/path-guard';

const GOOD = '1\n00:00:01,000 --> 00:00:02,000\nXin chào\n';
let dir = '';
const service = () => createSubtitleService({ resolveAllowed });
const errorOf = <T>(r: Result<T>) => (r.ok ? null : r.error);

beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-subtitle-s03-')))));
afterEach(() => {
  clearGrants();
  rmSync(dir, { recursive: true, force: true });
});

describe('subtitleService.importSrt paths', () => {
  it('test_subtitleService_import_directory_named_x_srt_returns_not_a_file', async () => {
    // Arrange: a granted path that is a folder
    const folder = join(dir, 'x.srt');
    mkdirSync(folder);
    // Act
    const r = await service().importSrt({ path: allowRead(folder) });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-a-file' } });
  });

  it('test_subtitleService_import_symlink_to_an_ungranted_file_is_refused', async () => {
    // Arrange: a link named a.srt to a real file nobody granted
    const target = join(dir, 'secret.srt');
    writeFileSync(target, GOOD);
    const link = join(dir, 'a.srt');
    symlinkSync(target, link);
    // Act
    const r = await service().importSrt({ path: link });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-granted' } });
  });

  it('test_subtitleService_import_dotdot_path_is_judged_by_where_it_leads', async () => {
    // Arrange: ok.srt is granted, secret.srt is not; both reached through `sub/..`
    mkdirSync(join(dir, 'sub'));
    writeFileSync(join(dir, 'ok.srt'), GOOD);
    writeFileSync(join(dir, 'secret.srt'), GOOD);
    allowRead(join(dir, 'ok.srt'));
    // Act
    const toGranted = await service().importSrt({ path: join(dir, 'sub', '..', 'ok.srt') });
    const toSecret = await service().importSrt({ path: join(dir, 'sub', '..', 'secret.srt') });
    // Assert
    expect(toGranted.ok).toBe(true);
    expect(errorOf(toSecret)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-granted' } });
  });

  it('test_subtitleService_import_fifo_named_x_srt_is_refused_without_hanging', async () => {
    // Arrange: a named pipe with no writer. Opening it for reading blocks forever unless the open is non-blocking.
    const fifo = join(dir, 'pipe.srt');
    execFileSync('mkfifo', [fifo]);
    allowRead(fifo);
    // Act
    const pending = service().importSrt({ path: fifo });
    const outcome = await Promise.race([pending, new Promise<'hung'>((resolve) => setTimeout(() => resolve('hung'), 2000))]);
    if (outcome === 'hung') {
      closeSync(openSync(fifo, constants.O_WRONLY | constants.O_NONBLOCK)); // lets a blocked reader through so the test can end
      await pending;
    }
    // Assert
    expect(outcome).not.toBe('hung');
    expect(errorOf(outcome as Result<unknown>)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-a-file' } });
  }, 10_000);
});

describe('subtitleService.importSrt warnings', () => {
  it('test_subtitleService_import_junk_heavy_file_with_one_cue_returns_ok_and_at_most_200_warnings', async () => {
    // Arrange: 5000 junk blocks and one valid cue
    const path = allowRead(join(dir, 'junk.srt'));
    writeFileSync(path, `${'junk\n\n'.repeat(5000)}${GOOD}`);
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(r.ok).toBe(true);
    expect(r.ok ? r.data.cues : []).toHaveLength(1);
    expect(r.ok ? r.data.warnings : []).toHaveLength(MAX_SRT_WARNINGS);
  });
});
