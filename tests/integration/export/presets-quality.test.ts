// AC-029 (3 presets: H.264 + AAC, size, fps, CFR, MP4) and AC-031 (quality High > Low). QuickTime playback by hand is P14.
import { spawnSync } from 'node:child_process';
import { closeSync, openSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ExportPresetId, ExportQuality } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { VENDOR_BIN } from '../media/media-harness';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { probeFacts, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

function projectOf(seconds: number, vertical = false) {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v = makeTrack('video');
  const settings = vertical ? ({ aspect: '9:16', width: 1080, height: 1920, fps: 30, sampleRate: 48000 } as const) : ({ aspect: '16:9', width: 1920, height: 1080, fps: 30, sampleRate: 48000 } as const);
  return makeProject({ settings, assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: frameToUs(seconds * 30, 30) })] });
}
/** Names of the top-level boxes in the first 64 KB: `moov` right after `ftyp` (before `mdat`) = faststart. */
function topLevelBoxes(file: string): string[] {
  const fd = openSync(file, 'r');
  const buf = Buffer.alloc(65_536);
  const n = readSync(fd, buf, 0, buf.length, 0);
  closeSync(fd);
  const names: string[] = [];
  for (let at = 0; at + 8 <= n; ) {
    const size = buf.readUInt32BE(at);
    names.push(buf.toString('latin1', at + 4, at + 8));
    if (size < 8) break;
    at += size;
  }
  return names;
}
const ffprobeStderr = (file: string): string => spawnSync(join(VENDOR_BIN, 'ffprobe'), ['-v', 'error', '-show_format', '-show_streams', file], { encoding: 'utf8' }).stderr;

describe('export presets and quality', () => {
  it.each<[ExportPresetId, number, number, boolean]>([
    ['1080p', 1920, 1080, false],
    ['720p', 1280, 720, false],
    ['vertical1080', 1080, 1920, true],
  ])('test_export_three_presets_ffprobe_h264_aac_size_fps_cfr_mp4 (%s)', async (presetId, width, height, vertical) => {
    // Arrange
    const project = projectOf(3, vertical);
    // Act
    const { outcome, output } = await h.run(project, { presetId, out: `${presetId}.mp4` });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const facts = probeFacts(output);
    expect(facts.video).toMatchObject({ codec_name: 'h264', width, height, avg_frame_rate: '30/1', r_frame_rate: '30/1', nb_frames: 90, pix_fmt: 'yuv420p' });
    expect(facts.audio).toMatchObject({ codec_name: 'aac', sample_rate: 48000, channels: 2 });
    expect(facts.formatName).toContain('mp4');
    expect(facts.durationS).toBeCloseTo(3, 1);
    expect(ffprobeStderr(output)).toBe('');
    expect(topLevelBoxes(output).slice(0, 2)).toEqual(['ftyp', 'moov']); // faststart: the index comes before the media data
  }, 180_000);

  it('test_export_quality_high_avg_bitrate_gt_low', async () => {
    // Arrange: the same 10 s clip at Thấp (0) and Cao (2)
    const bitrate = async (quality: ExportQuality): Promise<number> => {
      const { outcome, output } = await h.run(projectOf(10), { quality, out: `q${quality}.mp4` });
      expect(outcome).toMatchObject({ done: true });
      return probeFacts(output).bitRate;
    };
    // Act
    const low = await bitrate(0);
    const high = await bitrate(2);
    // Assert
    expect(high).toBeGreaterThan(low);
  }, 180_000);

  it('test_export_publish_leaves_only_the_output_no_part_no_temp_files', async () => {
    // Arrange + Act
    const { outcome, output } = await h.run(projectOf(2), { out: 'clean.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true, outputPath: output });
    const { readdirSync } = await import('node:fs');
    expect(readdirSync(join(output, '..')).filter((n) => n.startsWith('clean'))).toEqual(['clean.mp4']);
    await new Promise((r) => setTimeout(r, 200));
    expect(readdirSync(h.exportTmp)).toEqual([]);
    expect(h.blocker.active()).toBe(0);
  }, 180_000);
});
