// Review M-2 (T-046 fix round 1, PM ruling): a segment that comes out with fewer frames than planned fails the export before the
// mux, with FFMPEG_EXIT_NONZERO / `segment-frame-count`. It is never padded here (P14), and never silently shifted.
// The asset claims 20 s but the file holds 10 s (300 frames): the clip below is asked for frames that do not exist.
import { existsSync, readdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frameToUs } from '@shared/time';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());
const f = (n: number): number => frameToUs(n, 30);

describe('export segment frame count', () => {
  it('test_export_segment_shorter_than_planned_fails_with_segment_frame_count_and_leaves_nothing', async () => {
    // Arrange: 120 frames planned from source frame 280, but the file ends at frame 299
    const asset = h.asset('coded-1080p30-h264-10s.mp4', { durationUs: 20_000_000 });
    const v = makeTrack('video');
    const project = makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceInUs: f(280), sourceOutUs: f(400), audioEnabled: false })] });
    // Act
    const { outcome, output } = await h.run(project, { out: 'short-segment.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: false, error: { code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'segment-frame-count' } } });
    expect(existsSync(output)).toBe(false);
    expect(readdirSync(dirname(output))).toEqual([]); // no hidden part either
    expect(readdirSync(h.exportTmp)).toEqual([]);
  }, 120_000);
});
