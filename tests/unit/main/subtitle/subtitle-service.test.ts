// subtitle:importSrt / subtitle:exportSrt (FR-017, FR-018). Real temp files and the real path guard; no Electron.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Result } from '@shared/ipc-contract';
import type { SubtitleCue } from '@shared/project/project-types';
import { parseSrt, serializeSrt } from '@shared/srt/srt';
import { createSubtitleService } from '../../../../src/main/subtitle/subtitle-service';
import { allowRead, allowWrite, clearGrants, resolveAllowed } from '../../../../src/main/security/path-guard';

const GOOD = '1\n00:00:01,000 --> 00:00:02,000\nXin chào\n\n2\n00:00:03,000 --> 00:00:04,500\nHai\n';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
let dir = '';
const service = () => createSubtitleService({ resolveAllowed });
const file = (name: string, content: string | Uint8Array): string => {
  const p = join(dir, name);
  writeFileSync(p, content);
  return p;
};
const errorOf = <T>(r: Result<T>) => (r.ok ? null : r.error);
const dataOf = <T>(r: Result<T>): T => {
  if (!r.ok) throw new Error(`expected ok, got ${r.error.code}`);
  return r.data;
};

beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-subtitle-')))));
afterEach(() => {
  clearGrants();
  rmSync(dir, { recursive: true, force: true });
});

describe('subtitleService.importSrt', () => {
  it('test_subtitleService_import_zero_valid_cues_returns_SRT_PARSE_ERROR', async () => {
    // Arrange: every cue is bad
    const path = allowRead(file('bad.srt', '1\n00:00:05,000 --> 00:00:01,000\nA\n\nnot a cue\n'));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'SRT_PARSE_ERROR' });
  });

  it('test_subtitleService_import_zero_valid_cues_carries_the_skipped_lines_in_details_without_text_or_path', async () => {
    // Arrange: two bad blocks (owner decision D8: the UI lists their line numbers, through the existing `details` field)
    const path = allowRead(file('secret-name.srt', '1\n00:00:05,000 --> 00:00:01,000\nPrivate words\n\nnot a cue\n'));
    // Act
    const error = errorOf(await service().importSrt({ path }));
    // Assert: line + reason of each skipped block, nothing else (no cue text, no path)
    expect(error?.code).toBe('SRT_PARSE_ERROR');
    expect(error?.details).toEqual({ warnings: [{ line: 2, reason: 'end-not-after-start' }, { line: 5, reason: 'bad-timestamp' }] });
    expect(JSON.stringify(error)).not.toMatch(/Private|secret-name/);
  });

  it('test_subtitleService_import_ungranted_path_refused', async () => {
    // Arrange: a real .srt that was never picked in a dialog
    const path = file('secret.srt', GOOD);
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-granted' } });
  });

  it('test_subtitleService_import_granted_file_without_srt_extension_refused', async () => {
    // Arrange: a granted media file must not be readable as subtitles through this channel
    const path = allowRead(file('clip.mp4', GOOD));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'extension-mismatch' } });
  });

  it('test_subtitleService_import_assigns_fresh_uuid_and_empty_trackId', async () => {
    // Arrange
    const path = allowRead(file('ok.srt', GOOD));
    // Act
    const first = dataOf(await service().importSrt({ path }));
    const second = dataOf(await service().importSrt({ path }));
    // Assert
    expect(first.warnings).toEqual([]);
    expect(first.cues.map((c: SubtitleCue) => [c.startUs, c.endUs, c.text, c.trackId])).toEqual([
      [1_000_000, 2_000_000, 'Xin chào', ''],
      [3_000_000, 4_500_000, 'Hai', ''],
    ]);
    const ids = [...first.cues, ...second.cues].map((c) => c.id);
    expect(ids.every((id) => UUID.test(id))).toBe(true);
    expect(new Set(ids).size).toBe(4);
  });

  it('test_subtitleService_import_utf16_and_warnings_pass_through', async () => {
    // Arrange: UTF-16 LE with BOM, one good cue and one bad one
    const text = '1\n00:00:01,000 --> 00:00:02,000\nA\n\n2\n00:00:09,000 --> 00:00:03,000\nB\n';
    const bytes = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
    const path = allowRead(file('u16.srt', bytes));
    // Act
    const r = dataOf(await service().importSrt({ path }));
    // Assert
    expect(r.cues).toHaveLength(1);
    expect(r.warnings).toEqual([{ line: 6, reason: 'end-not-after-start' }]);
  });

  it('test_subtitleService_import_windows1258_returns_SRT_ENCODING_UNSUPPORTED', async () => {
    // Arrange
    const path = allowRead(file('vn.srt', readFileSync(join(__dirname, '../../../fixtures/srt/windows-1258.srt'))));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'SRT_ENCODING_UNSUPPORTED' });
  });

  it('test_subtitleService_import_missing_file_returns_typed_error_without_the_path', async () => {
    // Arrange: granted, then gone
    const path = allowRead(join(dir, 'gone.srt'));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'ENOENT' } });
    expect(JSON.stringify(r)).not.toContain(dir);
  });
});

describe('subtitleService.exportSrt', () => {
  const cues: SubtitleCue[] = [
    { id: '00000000-0000-4000-8000-000000000001', trackId: '00000000-0000-4000-8000-0000000000aa', startUs: 1_000_000, endUs: 2_500_000, text: 'Xin chào\nthế giới' },
  ];

  it('test_subtitleService_export_writes_atomically_to_granted_path_only', async () => {
    // Arrange: one write-granted target, one folder file nobody granted
    const target = allowWrite(join(dir, 'out.srt'));
    const other = join(dir, 'other.srt');
    // Act
    const written = await service().exportSrt({ path: target, cues });
    const refused = await service().exportSrt({ path: other, cues });
    // Assert: the file holds exactly the serialized cues, no temp file is left, the ungranted path was not created
    expect(written).toEqual({ ok: true, data: {} });
    expect(readFileSync(target, 'utf8')).toBe(serializeSrt(cues));
    expect(parseSrt(readFileSync(target, 'utf8')).cues).toEqual([{ startUs: 1_000_000, endUs: 2_500_000, text: 'Xin chào\nthế giới' }]);
    expect(readdirSync(dir)).toEqual(['out.srt']);
    expect(errorOf(refused)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-granted' } });
    expect(existsSync(other)).toBe(false);
  });

  it('test_subtitleService_export_read_only_grant_is_not_enough', async () => {
    // Arrange: a picked (read-granted) subtitle file must not be overwritten by an export
    const path = allowRead(file('picked.srt', GOOD));
    // Act
    const r = await service().exportSrt({ path, cues });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'not-granted' } });
    expect(readFileSync(path, 'utf8')).toBe(GOOD);
  });

  it('test_subtitleService_export_write_grant_for_another_extension_refused', async () => {
    // Arrange: the mp4 target of an export is write-granted, but SRT text must never land in it
    const target = allowWrite(join(dir, 'video.mp4'));
    // Act
    const r = await service().exportSrt({ path: target, cues });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'IO_PERMISSION_DENIED', details: { reason: 'extension-mismatch' } });
    expect(existsSync(target)).toBe(false);
  });

  it('test_subtitleService_export_replaces_existing_file_and_leaves_no_temp_on_failure', async () => {
    // Arrange: an existing file (the user confirmed "Replace" in the panel); and a target that is a folder, so the rename fails
    // after the temp file was written
    const target = allowWrite(file('again.srt', 'old'));
    const folder = allowWrite(join(dir, 'folder.srt'));
    mkdirSync(folder);
    // Act
    const replaced = await service().exportSrt({ path: target, cues });
    const failed = await service().exportSrt({ path: folder, cues });
    // Assert: the old text is gone, the failure is typed (no path in it) and no temp file stays behind
    expect(replaced.ok).toBe(true);
    expect(readFileSync(target, 'utf8')).toBe(serializeSrt(cues));
    expect(failed.ok).toBe(false);
    expect(JSON.stringify(failed)).not.toContain(dir);
    expect(readdirSync(dir).sort()).toEqual(['again.srt', 'folder.srt']);
  });
});
