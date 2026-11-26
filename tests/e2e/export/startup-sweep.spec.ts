// Audit S-04: the app empties export-tmp when it starts (a crash or Force Quit mid-export leaves its temp dir behind).
// The real app is launched on a cache folder that already holds a leftover export dir.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

test.setTimeout(120_000);

test('test_startup_sweeps_export_tmp_entries_left_by_a_crashed_export', async () => {
  // Arrange: a cache folder with the leftovers of an export that never finished
  const cache = mkdtempSync(join(tmpdir(), 'beto-e2e-sweep-'));
  const exportTmp = join(cache, 'export-tmp');
  mkdirSync(join(exportTmp, 'export-AbCdEf'), { recursive: true });
  writeFileSync(join(exportTmp, 'export-AbCdEf', 'seg-0000.mp4'), 'x');
  writeFileSync(join(exportTmp, 'export-AbCdEf', 'segments.ffconcat'), 'x');
  let launched: LaunchedApp | undefined;
  try {
    // Act
    launched = await launchApp({ env: { BETO_CACHE_DIR: cache } });
    // Assert
    expect(existsSync(exportTmp)).toBe(true);
    expect(readdirSync(exportTmp)).toEqual([]);
  } finally {
    if (launched) await closeApp(launched);
    rmSync(cache, { recursive: true, force: true });
  }
});
