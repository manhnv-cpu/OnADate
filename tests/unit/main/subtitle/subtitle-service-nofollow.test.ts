// O_NOFOLLOW in the subtitle reader (review 09b N2): a granted path that became a symlink after the grant is not followed.
// The real path guard resolves links before it grants, so the swap is simulated the way it would happen: `resolveAllowed` returns the
// granted path, and by the time the file is opened that path is a symlink to another file. Real files in a real temp folder.
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSubtitleService } from '../../../../src/main/subtitle/subtitle-service';

const GOOD = '1\n00:00:01,000 --> 00:00:02,000\nXin chào\n';
let dir = '';
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-subtitle-nofollow-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('subtitleService.importSrt symlink', () => {
  it('test_subtitleService_import_granted_path_that_is_a_symlink_returns_io_permission_denied', async () => {
    // Arrange: a real, valid file elsewhere in the folder and a granted path that is a link to it
    const target = join(dir, 'real.srt');
    writeFileSync(target, GOOD);
    const link = join(dir, 'granted.srt');
    symlinkSync(target, link);
    const service = createSubtitleService({ resolveAllowed: (path) => path });
    // Act
    const result = await service.importSrt({ path: link });
    // Assert: refused, and no cue of the target file came back
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('IO_PERMISSION_DENIED');
  });

  it('test_subtitleService_import_granted_path_that_is_the_file_itself_still_reads_it', async () => {
    // Arrange: the control, the same service and the same file reached without a link
    const target = join(dir, 'real.srt');
    writeFileSync(target, GOOD);
    const service = createSubtitleService({ resolveAllowed: (path) => path });
    // Act
    const result = await service.importSrt({ path: target });
    // Assert: so the test above fails for the link, not for something else
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.cues.map((c) => c.text)).toEqual(['Xin chào']);
  });
});
