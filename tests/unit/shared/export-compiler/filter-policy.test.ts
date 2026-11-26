// C-1 (audit T-014): the filters of the FFmpeg build that only tests may use are never named by an app graph, and the schema stays
// inside what the build enables. The truth is scripts/ffmpeg/configure-flags.txt, read through the build gate's own parser.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { FILTER_OPTION_SCHEMA } from '@shared/export-compiler/filter-option-schema';

const ROOT = resolve(__dirname, '../../../..');
interface Policy {
  filters: Set<string>;
  testOnlyFilters: Set<string>;
}
async function policy(): Promise<Policy> {
  const mod = (await import(pathToFileURL(resolve(ROOT, 'scripts/ffmpeg/buildconf-rules.mjs')).href)) as { parsePolicy(text: string): Policy };
  return mod.parsePolicy(readFileSync(resolve(ROOT, 'scripts/ffmpeg/configure-flags.txt'), 'utf8'));
}

describe('filter policy', () => {
  it('test_filterPolicy_test_only_block_equals_ssim_aevalsrc_sine_testsrc2_pan', async () => {
    // Arrange + Act
    const { testOnlyFilters } = await policy();
    // Assert
    expect([...testOnlyFilters].sort()).toEqual(['aevalsrc', 'pan', 'sine', 'ssim', 'testsrc2']);
  });

  it('test_filterPolicy_schema_filters_subset_of_enabled_minus_test_only', async () => {
    // Arrange
    const { filters, testOnlyFilters } = await policy();
    // Act
    const stray = Object.keys(FILTER_OPTION_SCHEMA).filter((name) => !filters.has(name) || testOnlyFilters.has(name));
    // Assert
    expect(stray).toEqual([]);
  });
});
