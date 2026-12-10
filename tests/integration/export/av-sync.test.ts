// AC-037 (5 min VFR source -> CFR output, A/V <= 1 frame across ~11 seams) and AC-036 (60 min beepflash, ~144 seams, BETO_LONG=1).
// The 60 min fixture comes from `npm run fixtures:gen -- --long`; BETO_LONG_FIXTURE_DIR points at another folder holding it.
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frameToUs } from '@shared/time';
import { allowRead } from '../../../src/main/security/path-guard';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { measureAvOffsetFrames } from '../../support/av-sync';
import { probeFacts, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());
const S = 1_000_000;
// The 60 min export takes ~11 min on the reference machine, past the harness default wait of 600 s; the test timeout (3_600_000) stays the outer bound.
const LONG_EXPORT_WAIT_MS = 3_500_000;

function oneClip(assetPath: string, seconds: number) {
  const asset = makeAsset({ originalPath: allowRead(assetPath) });
  asset.probe = { ...asset.probe, durationUs: seconds * S, hasAudio: true };
  const v = makeTrack('video');
  return makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: frameToUs(seconds * 30, 30) })] });
}

describe('export A/V sync', () => {
  it('test_export_vfr_5min_av_offset_le_1_frame_output_cfr', async () => {
    // Arrange: the 5 min beepflash fixture is variable frame rate; the default rule cuts it into 12 segments
    const source = resolve(__dirname, '../../fixtures/media/generated/beepflash-1080p30-vfr-5min.mp4');
    // Act
    const { outcome, output } = await h.run(oneClip(source, 300), { out: 'vfr5.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const facts = probeFacts(output);
    expect(facts.video).toMatchObject({ nb_frames: 9000, avg_frame_rate: '30/1', r_frame_rate: '30/1' });
    const m = await measureAvOffsetFrames(output, 30);
    expect(m.events).toBe(30);
    expect(m.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
  }, 600_000);

  it.runIf(process.env.BETO_LONG === '1')('test_export_60min_beepflash_av_offset_le_1_frame', async () => {
    // Arrange
    const source = join(process.env.BETO_LONG_FIXTURE_DIR ?? resolve(__dirname, '../../fixtures/media/generated'), 'beepflash-1080p30-60min.mp4');
    if (!existsSync(source)) throw new Error('beepflash-1080p30-60min.mp4 is missing: run `npm run fixtures:gen -- --long`');
    // Act
    const t0 = Date.now();
    const { outcome, output } = await h.run(oneClip(source, 3600), { out: 'beepflash60.mp4' }, LONG_EXPORT_WAIT_MS);
    const exportWallS = (Date.now() - t0) / 1000;
    const m = outcome.done ? await measureAvOffsetFrames(output, 30) : undefined;
    // Evidence line (vitest prints test stdout): written before the assertions so it is there on failure too.
    process.stdout.write(`[AC-036] export_wall_s=${exportWallS.toFixed(1)} events=${m?.events} maxAbsOffsetFrames=${m?.maxAbsOffsetFrames}\n`);
    // Assert
    expect(outcome).toMatchObject({ done: true });
    expect(m?.events).toBe(360);
    expect(m?.maxAbsOffsetFrames).toBeLessThanOrEqual(1);
  }, 3_600_000);
});
