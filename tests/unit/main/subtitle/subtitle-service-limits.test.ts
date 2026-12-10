// Ceilings of subtitle:importSrt: 10 MiB of bytes, 20000 cues (the same ceiling as subtitle:exportSrt). Real temp files, real path guard.
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Result } from '@shared/ipc-contract';
import { createSubtitleService, MAX_SRT_BYTES, MAX_SRT_CUES } from '../../../../src/main/subtitle/subtitle-service';
import { allowRead, clearGrants, resolveAllowed } from '../../../../src/main/security/path-guard';

const GOOD = '1\n00:00:01,000 --> 00:00:02,000\nXin chào\n\n2\n00:00:03,000 --> 00:00:04,500\nHai\n';
/** `count` valid one-second cues, 4 lines each. */
const manyCues = (count: number): string => Array.from({ length: count }, (_, k) => `${k + 1}\n00:00:00,000 --> 00:00:01,000\ncue ${k + 1}\n`).join('\n');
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

beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-subtitle-limits-')))));
afterEach(() => {
  clearGrants();
  rmSync(dir, { recursive: true, force: true });
});

describe('subtitleService.importSrt limits', () => {
  it('test_subtitleService_limits_are_the_literal_10MiB_and_20000_cues', () => {
    // Arrange + Act + Assert: the phase limits, written out so that a changed constant fails here
    expect(MAX_SRT_BYTES).toBe(10 * 1024 * 1024);
    expect(MAX_SRT_CUES).toBe(20000);
  });

  it('test_subtitleService_import_over_10MiB_returns_srt_too_large', async () => {
    // Arrange: one byte over the cap, still valid UTF-8
    const path = allowRead(file('big.srt', Buffer.alloc(MAX_SRT_BYTES + 1, 0x20)));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'srt-too-large' } });
  });

  it('test_subtitleService_import_exactly_10MiB_is_read', async () => {
    // Arrange: a good cue padded with blank lines up to the cap
    const body = Buffer.from(GOOD);
    const path = allowRead(file('edge.srt', Buffer.concat([body, Buffer.alloc(MAX_SRT_BYTES - body.length, 0x0a)])));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(dataOf(r).cues).toHaveLength(2);
  });

  it('test_subtitleService_import_20001_cues_returns_srt_too_many_cues', async () => {
    // Arrange: one cue over the cap (subtitle:exportSrt accepts at most 20000, so more could never be saved back)
    const path = allowRead(file('many.srt', manyCues(MAX_SRT_CUES + 1)));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(MAX_SRT_CUES).toBe(20000);
    expect(errorOf(r)).toMatchObject({ code: 'VALIDATION_ERROR', details: { reason: 'srt-too-many-cues' } });
  });

  it('test_subtitleService_import_exactly_20000_cues_is_read', async () => {
    // Arrange
    const path = allowRead(file('cap.srt', manyCues(MAX_SRT_CUES)));
    // Act
    const r = await service().importSrt({ path });
    // Assert
    expect(dataOf(r).cues).toHaveLength(20000);
  });

  it('test_subtitleService_import_cap_counts_valid_cues_only', async () => {
    // Arrange: 20000 good cues plus 5 bad ones: the bad ones are warnings, not cues
    const bad = '\n20001\n00:00:09,000 --> 00:00:01,000\nx\n'.repeat(5);
    const path = allowRead(file('capbad.srt', manyCues(MAX_SRT_CUES) + bad));
    // Act
    const r = dataOf(await service().importSrt({ path }));
    // Assert
    expect(r.cues).toHaveLength(20000);
    expect(r.warnings).toHaveLength(5);
  });
});
