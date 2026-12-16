// IPC v5 (T-110): the `export:start` presetId enum is the export preset table, and the contract doc lists every id.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS } from '@shared/export-presets';
import { validateRequest } from '@shared/ipc-schemas';
import { makeProject } from '../../support/project-builder';

const DOC = readFileSync(resolve(__dirname, '../../../docs/API_CONTRACT.md'), 'utf8');

describe('ipc export presets', () => {
  it('test_ipcSchema_exportStart_presetId_enum_equals_the_export_presets_and_doc_lists_them', () => {
    // Arrange
    const ids = Object.keys(EXPORT_PRESETS);
    const base = { project: makeProject(), quality: 1, burnSubtitles: false, outputPath: '/tmp/out.mp4', overwrite: false, rasters: [] };
    // Act
    const accepted = ids.map((presetId) => validateRequest('export:start', { ...base, presetId }).ok);
    const unknown = validateRequest('export:start', { ...base, presetId: '720p-1x1' });
    // Assert: schema enum = preset table (v5), the doc lists every id, an unknown id is refused before a handler runs
    expect(ids).toEqual(expect.arrayContaining(['1080p-4x3', '720p-4x3', '1080p-1x1', '1080p-4x5']));
    expect(accepted.every(Boolean)).toBe(true);
    expect(unknown.ok).toBe(false);
    for (const id of ids) expect(DOC, id).toContain(`\`${id}\``);
  });
});
