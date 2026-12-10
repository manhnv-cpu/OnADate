// The bundled fonts (ADR-005): every file is the one SOURCES.md pins, and every Vietnamese letter is in every file, so the text
// pictures of preview and export never fall back to a system font for Vietnamese.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { BUNDLED_FONTS } from '../../../../src/renderer/text-rasterizer/font-registry';
import { cmapCodepoints } from '../../../support/ttf-cmap';

const FONT_DIR = new URL('../../../../src/renderer/assets/fonts/', import.meta.url);
const SOURCES = readFileSync(new URL('../../../../licenses/fonts/SOURCES.md', import.meta.url));
const row = /^\| `([^`]+\.ttf)` \|[^|]*\|[^|]*\| (\d+) \| `([0-9a-f]{64})` \|/;
const pinned = new Map<string, { bytes: number; sha256: string }>();
for (const line of new TextDecoder().decode(SOURCES).split('\n')) {
  const m = row.exec(line);
  if (m?.[1] && m[2] && m[3]) pinned.set(m[1], { bytes: Number(m[2]), sha256: m[3] });
}
const fileOf = (url: string): string => url.split('/').at(-1) ?? '';
const diskBytes = (name: string): Uint8Array => readFileSync(new URL(name, FONT_DIR));

// U+0102-0103, 0110-0111, 01A0-01A1, 01AF-01B0 and the Latin Extended Additional block U+1EA0-1EF9 (every Vietnamese tone-marked vowel).
const VIETNAMESE: number[] = [];
for (const [from, to] of [[0x102, 0x103], [0x110, 0x111], [0x1a0, 0x1a1], [0x1af, 0x1b0], [0x1ea0, 0x1ef9]] as const) {
  for (let c = from; c <= to; c++) VIETNAMESE.push(c);
}

describe('fonts', () => {
  it('test_fonts_registry_lists_three_ofl_families_each_with_a_regular_and_a_bold_file', () => {
    // Arrange + Act
    const ids = BUNDLED_FONTS.map((f) => f.id);
    // Assert
    expect(ids).toEqual(['be-vietnam-pro', 'noto-sans', 'noto-serif']);
    expect(BUNDLED_FONTS.map((f) => f.family)).toEqual(['Be Vietnam Pro', 'Noto Sans', 'Noto Serif']);
    for (const f of BUNDLED_FONTS) {
      expect(f.license).toBe('OFL-1.1');
      expect(fileOf(f.files.regular)).toMatch(/-Regular\.ttf$/);
      expect(fileOf(f.files.bold)).toMatch(/-Bold\.ttf$/);
    }
  });

  it('test_fonts_files_match_sha256_in_sources', () => {
    // Arrange: the six files the registry points to, and the directory itself (no extra, no missing file)
    const registered = BUNDLED_FONTS.flatMap((f) => [fileOf(f.files.regular), fileOf(f.files.bold)]).sort();
    // Act + Assert
    expect(registered).toHaveLength(6);
    expect(readdirSync(FONT_DIR).filter((n) => n.endsWith('.ttf')).sort()).toEqual(registered);
    expect([...pinned.keys()].sort()).toEqual(registered);
    for (const name of registered) {
      const bytes = diskBytes(name);
      expect({ name, sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length }).toEqual({ name, ...pinned.get(name) });
    }
  });

  it('test_fonts_total_size_stays_under_the_oq014_ceiling_of_3_5_mib', () => {
    // Arrange: owner decision D3 (OQ-014): all bundled font files together at most 3.5 MiB (2,101,420 bytes when the ceiling was set)
    const CEILING_BYTES = 3.5 * 1024 * 1024;
    // Act
    const total = readdirSync(FONT_DIR).filter((n) => n.endsWith('.ttf')).reduce((sum, n) => sum + diskBytes(n).length, 0);
    // Assert
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(CEILING_BYTES);
  });

  it('test_fonts_cover_every_vietnamese_letter', () => {
    // Arrange + Act + Assert: per file, the list of missing code points must be empty (the message names the file)
    for (const f of BUNDLED_FONTS) {
      for (const name of [fileOf(f.files.regular), fileOf(f.files.bold)]) {
        const have = cmapCodepoints(diskBytes(name));
        const missing = VIETNAMESE.filter((c) => !have.has(c)).map((c) => `U+${c.toString(16).toUpperCase().padStart(4, '0')}`);
        expect({ name, missing }).toEqual({ name, missing: [] });
      }
    }
  });

  it('test_ttfCmap_reads_format_4_and_12_and_tells_a_present_letter_from_an_absent_one', () => {
    // Arrange: Be Vietnam Pro has no CJK; every family has Basic Latin
    const have = cmapCodepoints(diskBytes('BeVietnamPro-Regular.ttf'));
    // Assert
    expect(have.has(0x41)).toBe(true); // A
    expect(have.has(0x1eb6)).toBe(true); // Ặ
    expect(have.has(0x4e2d)).toBe(false); // 中
    expect(have.has(0x0)).toBe(false); // .notdef is not a character
    expect(have.size).toBeGreaterThan(400); // 459 when the file was pinned
  });
});
