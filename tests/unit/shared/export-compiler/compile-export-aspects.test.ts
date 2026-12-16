// T-110: the compiler is aspect-agnostic. The 64-inputs-per-segment cap, the preset/aspect rule and the letterbox to the preset size hold for 4:3, 1:1 and 4:5.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { MAX_VIDEO_INPUTS_PER_SEGMENT } from '@shared/export-compiler/export-limits';
import { EXPORT_PRESETS } from '@shared/export-presets';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import type { ProjectAspect } from '@shared/project/project-aspects';
import type { Clip, ExportPresetId } from '@shared/project/project-types';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const f = (n: number): number => frameToUs(n, 30);

function compile(aspect: ProjectAspect, presetId: ExportPresetId, clipCount: number) {
  const asset = makeAsset();
  const track = makeTrack('video', { order: 0 });
  const clips: Clip[] = Array.from({ length: clipCount }, (_, k) => makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: f(k), sourceInUs: 0, sourceOutUs: f(1), audioEnabled: false }));
  const project = makeProject({ settings: { aspect, ...PROJECT_ASPECTS[aspect], fps: 30, sampleRate: 48000 }, assets: [asset], tracks: [track], clips });
  return compileExport({ project, presetId, quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/x.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
}

describe('compileExport new aspects', () => {
  it('test_compileExport_4x3_project_with_65_video_inputs_refuses_too_many_inputs', () => {
    // Arrange + Act
    const ok64 = compile('4:3', '720p-4x3', MAX_VIDEO_INPUTS_PER_SEGMENT);
    const over = compile('4:3', '720p-4x3', MAX_VIDEO_INPUTS_PER_SEGMENT + 1);
    // Assert: 64 compile, 65 are refused (A6-4)
    expect(ok64.ok).toBe(true);
    expect(over).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'too-many-inputs' } } });
  });

  it('test_compileExport_preset_of_other_aspect_refuses_preset_aspect', () => {
    // Arrange + Act + Assert
    expect(compile('4:3', 'vertical1080', 1)).toMatchObject({ ok: false, error: { details: { reason: 'preset-aspect' } } });
    expect(compile('4:3', '1080p', 1)).toMatchObject({ ok: false, error: { details: { reason: 'preset-aspect' } } });
    expect(compile('16:9', '720p-4x3', 1)).toMatchObject({ ok: false, error: { details: { reason: 'preset-aspect' } } });
    expect(compile('1:1', '1080p-4x5', 1)).toMatchObject({ ok: false, error: { details: { reason: 'preset-aspect' } } });
  });

  it('test_compileExport_each_new_preset_letterboxes_into_its_own_size', () => {
    for (const [aspect, presetId] of [['4:3', '1080p-4x3'], ['4:3', '720p-4x3'], ['1:1', '1080p-1x1'], ['4:5', '1080p-4x5']] as const) {
      // Arrange + Act
      const r = compile(aspect, presetId, 1);
      const { width, height } = EXPORT_PRESETS[presetId];
      // Assert: scale + pad to the preset size, square pixels
      const graph = r.ok ? (r.data.segments[0]?.filterGraph ?? '') : '';
      expect(r.ok, presetId).toBe(true);
      expect(graph, presetId).toContain(`scale=w=${width}:h=${height}:force_original_aspect_ratio=decrease`);
      expect(graph, presetId).toContain(`pad=w=${width}:h=${height}`);
      expect(graph, presetId).toContain('setsar=sar=1');
    }
  });
});
