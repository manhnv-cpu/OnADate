// Audit S-01 (T-046 fix round 1): the export never deletes a file it did not create. A project clip named `<output>.part.mp4`
// (or a case variant: APFS ignores case) sits in the folder the user exports to; it survives a successful and a failed export.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { allowWrite } from '../../../src/main/security/path-guard';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

// [folder, source name]: one folder per case, because on APFS `Trip` and `trip` are the same name
const NAMES: [string, string][] = [['lower', 'trip.part.mp4'], ['upper', 'Trip.part.mp4']];
function projectOn(source: string, assetId?: string) {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  asset.originalPath = source;
  if (assetId) asset.id = assetId;
  const v = makeTrack('video');
  return makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 2_000_000, audioEnabled: false })] });
}

describe('export keeps source media that is named like a part file', () => {
  it.each(NAMES)('test_exportStart_source_named_part_survives_a_successful_export_to_trip_mp4 (%s)', async (folder, name) => {
    // Arrange: the source is the 10 s fixture itself, in the folder of the output
    const dir = `src-ok-${folder}`;
    const source = h.place(join(dir, name), 'coded-1080p30-h264-10s.mp4');
    const before = readFileSync(source);
    const output = allowWrite(join(h.dir, 'media', dir, 'trip.mp4'));
    // Act
    const { outcome } = await h.run(projectOn(source), { outputPath: output });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    expect(readFileSync(source).equals(before)).toBe(true);
    expect(existsSync(output)).toBe(true);
    expect(readdirSync(join(h.dir, 'media', dir)).filter((n) => n.startsWith('.'))).toEqual([]); // the app's own part is gone
  }, 120_000);

  it.each(NAMES)('test_exportStart_source_named_part_survives_a_failed_export_to_trip_mp4 (%s)', async (folder, name) => {
    // Arrange: the source is not media, so ffmpeg fails and the runner runs its failure cleanup
    const dir = `src-fail-${folder}`;
    const junk = Buffer.from('this is not a video, but it is the only copy of something');
    const source = h.place(join(dir, name), junk);
    const output = allowWrite(join(h.dir, 'media', dir, 'trip.mp4'));
    // Act
    const { outcome } = await h.run(projectOn(source), { outputPath: output });
    // Assert
    expect(outcome).toMatchObject({ done: false });
    expect(readFileSync(source).equals(junk)).toBe(true);
    expect(existsSync(output)).toBe(false);
  }, 120_000);
});
