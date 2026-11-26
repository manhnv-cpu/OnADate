// sweepStaleFiles with a busy predicate: a key a job holds must keep its temp files, even when the job acquires the key while
// the sweep is already running (the predicate is asked per key and again per file).
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { sweepStaleFiles } from '../../../../src/main/cache/cache-sweep';

const KEY = 'c'.repeat(64);
let root = '';
let partFile = '';
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'beto-sweep-'));
  mkdirSync(join(root, KEY), { recursive: true });
  partFile = join(root, KEY, 'x.part.mp4');
  writeFileSync(partFile, 'partial');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('sweepStaleFiles busy keys', () => {
  it('test_sweepStaleFiles_idle_key_loses_its_part_file', async () => {
    // Act
    const freed = await sweepStaleFiles([root], () => false);
    // Assert
    expect(freed).toBe(7);
    expect(existsSync(partFile)).toBe(false);
  });

  it('test_sweepStaleFiles_key_that_becomes_busy_during_the_sweep_keeps_its_part_file', async () => {
    // Arrange: free when the key is listed, held by a job by the time the file is reached
    let asked = 0;
    const isBusy = (): boolean => ++asked > 1;
    // Act
    const freed = await sweepStaleFiles([root], isBusy);
    // Assert
    expect(freed).toBe(0);
    expect(existsSync(partFile)).toBe(true);
  });

  it('test_sweepStaleFiles_key_that_becomes_busy_while_the_file_is_measured_keeps_its_part_file', async () => {
    // Arrange: P04 re-review 2 L5. Free when listed and when the file is reached, held by a job during the size await
    let asked = 0;
    const isBusy = (): boolean => ++asked > 2;
    // Act
    const freed = await sweepStaleFiles([root], isBusy);
    // Assert: asked a third time right before the delete, and nothing is counted as freed
    expect(asked).toBe(3);
    expect(freed).toBe(0);
    expect(existsSync(partFile)).toBe(true);
  });

  it('test_sweepStaleFiles_busy_key_keeps_its_part_file', async () => {
    // Act
    await sweepStaleFiles([root], () => true);
    // Assert
    expect(existsSync(partFile)).toBe(true);
  });
});
