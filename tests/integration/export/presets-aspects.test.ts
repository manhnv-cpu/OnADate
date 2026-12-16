// T-110 A6-2: the 4:3, 1:1 and 4:5 presets produce files of exactly the preset size and display ratio, at every quality, with real ffmpeg.
// The source clip is the 16:9 fixture: the export letterboxes it into the preset (scale + pad, square pixels).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { EXPORT_PRESETS } from '@shared/export-presets';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import type { ProjectAspect } from '@shared/project/project-aspects';
import type { ExportPresetId, ExportQuality } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { ffprobeJson } from '../media/media-harness';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { probeFacts, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

function projectOf(aspect: ProjectAspect, seconds: number) {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v = makeTrack('video');
  const settings = { aspect, ...PROJECT_ASPECTS[aspect], fps: 30 as const, sampleRate: 48000 as const };
  return makeProject({ settings, assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: frameToUs(seconds * 30, 30) })] });
}
function ratios(file: string): { sar: string; dar: string } {
  const s = ffprobeJson(file, 'stream=codec_type,sample_aspect_ratio,display_aspect_ratio').streams.find((x) => x.codec_type === 'video');
  return { sar: String(s?.sample_aspect_ratio), dar: String(s?.display_aspect_ratio) };
}

describe('export presets of the new aspects', () => {
  it.each<ExportQuality>([0, 1, 2])('test_export_720p_4x3_ffprobe_960x720_each_quality (quality %i)', async (quality) => {
    // Arrange
    const project = projectOf('4:3', 2);
    // Act
    const { outcome, output } = await h.run(project, { presetId: '720p-4x3', quality, out: `720p-4x3-q${quality}.mp4` });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    const facts = probeFacts(output);
    expect(facts.video).toMatchObject({ codec_name: 'h264', width: 960, height: 720, avg_frame_rate: '30/1', nb_frames: 60, pix_fmt: 'yuv420p' });
    expect(ratios(output)).toEqual({ sar: '1:1', dar: '4:3' });
    expect(facts.audio).toMatchObject({ codec_name: 'aac', sample_rate: 48000 });
  }, 180_000);

  it.each<[ExportPresetId, ProjectAspect, string]>([
    ['1080p-4x3', '4:3', '4:3'],
    ['1080p-1x1', '1:1', '1:1'],
    ['1080p-4x5', '4:5', '4:5'],
  ])('test_export_1080p_1x1_and_1080p_4x5_sizes (%s)', async (presetId, aspect, dar) => {
    // Arrange
    const { width, height } = EXPORT_PRESETS[presetId];
    // Act
    const { outcome, output } = await h.run(projectOf(aspect, 2), { presetId, out: `${presetId}.mp4` });
    // Assert
    expect(outcome).toMatchObject({ done: true });
    expect(probeFacts(output).video).toMatchObject({ width, height, nb_frames: 60 });
    expect(ratios(output)).toEqual({ sar: '1:1', dar });
  }, 180_000);

  it('test_export_preset_of_another_aspect_is_refused_before_any_process_starts', async () => {
    // Arrange: a 4:3 project asked for the 9:16 preset and a 16:9 project asked for a 4:3 one
    const fourThree = projectOf('4:3', 1);
    const wide = projectOf('16:9', 1);
    // Act
    const a = await h.start(fourThree, { presetId: 'vertical1080', out: 'refused-a.mp4' });
    const b = await h.start(wide, { presetId: '720p-4x3', out: 'refused-b.mp4' });
    // Assert
    expect(a).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'preset-aspect' } } });
    expect(b).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'preset-aspect' } } });
  });
});
