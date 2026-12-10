// The About licence table (AC-034, NFR-009) is checked against the repo's own sources: package.json, node_modules, licenses/.
// This folder is compiled with browser typings only; the Node calls used here are declared in tests/unit/renderer/text/node-shim.d.ts.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FFMPEG_SOURCE_SHA256, FFMPEG_SOURCE_URL, LICENCE_ROWS } from '../../../../src/renderer/features/about/about-licences';

const root = new URL('../../../../', import.meta.url);
const read = (path: string): string => new TextDecoder().decode(readFileSync(new URL(path, root)));
const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
const rowOf = (name: string) => LICENCE_ROWS.find((r) => r.name === name);
/** Every package that ships inside the app: the runtime dependencies, plus electron (kept as its own row, whatever package.json section it sits in). */
const JS_PACKAGES = [...new Set([...Object.keys(pkg.dependencies), 'electron'])];

describe('aboutLicences', () => {
  it('test_aboutLicences_rows_cover_ffmpeg_fonts_electron_and_every_runtime_dependency', () => {
    // Arrange
    const fontFamilies = new Set([...read('licenses/fonts/SOURCES.md').matchAll(/^\| `[^`]+\.ttf` \| ([^|]+?) \|/gm)].map((m) => m[1] as string));
    // Act
    const names = LICENCE_ROWS.map((r) => r.name);
    // Assert
    expect(fontFamilies.size).toBe(3);
    expect(rowOf('FFmpeg')).toMatchObject({ licence: 'LGPL-2.1-or-later', file: 'ffmpeg/LGPL-2.1.txt', source: FFMPEG_SOURCE_URL });
    for (const family of fontFamilies) expect(rowOf(family)).toMatchObject({ licence: 'OFL-1.1', file: 'fonts/OFL-1.1.txt' });
    for (const name of JS_PACKAGES) expect(names, name).toContain(name);
    // Reverse direction: a row for a package that is no longer shipped is stale (everything but FFmpeg and the fonts is a JS package).
    const nonJsRows = new Set(['FFmpeg', ...fontFamilies]);
    for (const name of names) if (!nonJsRows.has(name)) expect(JS_PACKAGES, `stale licence row: ${name}`).toContain(name);
    expect(rowOf('electron')?.licence).toBe('MIT');
    expect(new Set(names).size).toBe(names.length);
    for (const row of LICENCE_ROWS) if (row.file) expect(read(`licenses/${row.file}`).length, row.file).toBeGreaterThan(0); // throws when the file is missing
  });

  it('test_aboutLicences_ffmpeg_url_and_sha256_match_SOURCE_md_and_sha_file', () => {
    // Arrange
    const source = read('licenses/ffmpeg/SOURCE.md');
    const shaFile = read('scripts/ffmpeg/ffmpeg-9.0.2.sha256');
    // Act + Assert
    expect(FFMPEG_SOURCE_SHA256).toMatch(/^[0-9a-f]{64}$/);
    expect(shaFile.startsWith(`${FFMPEG_SOURCE_SHA256}  `)).toBe(true);
    expect(source).toContain(`| Upstream | ${FFMPEG_SOURCE_URL} |`);
    expect(source).toContain(`\`${FFMPEG_SOURCE_SHA256}\``);
    // The "copy of the source" row no longer waits for a bucket: BETO is not distributed (owner 2026-12-06).
    expect(source).toMatch(/^\| Bản sao nguồn \| Không có: BETO không phát hành/m);
    expect(source).not.toContain('chờ chủ sản phẩm');
  });

  it('test_aboutLicences_js_rows_match_node_modules_license_field', () => {
    for (const name of JS_PACKAGES) {
      // Arrange
      const installed = JSON.parse(read(`node_modules/${name}/package.json`)) as { license?: string };
      // Act + Assert
      expect(rowOf(name)?.licence, name).toBe(installed.license);
    }
  });
});
