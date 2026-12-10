// P12a: the export colour stage = colorFilterParts of the clip's first colorAdjust effect, checked by S-01 inside compileExport.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { colorAdjustFilters } from '@shared/export-compiler/stages/color-adjust-stage';
import type { ColorAdjustEffect, Effect } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack, nextId } from '../../../support/project-builder';

const colour = (brightness: number, contrast: number, saturation: number): ColorAdjustEffect => ({ id: nextId(), kind: 'colorAdjust', brightness, contrast, saturation });

describe('colorAdjustFilters', () => {
  it('test_colorStage_no_effect_emits_nothing', () => {
    // Arrange
    const effects: Effect[] = [];
    // Act
    const filters = colorAdjustFilters(effects);
    // Assert
    expect(filters).toEqual([]);
  });

  it('test_colorStage_default_values_effect_emits_nothing', () => {
    // Arrange
    const effects = [colour(0, 1, 1)];
    // Act
    const filters = colorAdjustFilters(effects);
    // Assert
    expect(filters).toEqual([]);
  });

  it('test_colorStage_nondefault_emits_lutyuv_then_hue', () => {
    // Arrange: only the first colour effect counts
    const effects = [colour(0.2, 1.5, 1.5), colour(-1, 0, 0)];
    // Act
    const filters = colorAdjustFilters(effects);
    // Assert
    expect(filters).toEqual(['lutyuv=y=(val-128)*1.500000+179.000000', 'hue=s=1.500000']);
  });

  it('test_colorStage_compiled_graph_passes_validateFilterScript', () => {
    // Arrange: one 3 s clip with the AC-026 colour, on the lowest video track
    const asset = makeAsset();
    const v1 = makeTrack('video', { order: 0 });
    const clip = makeClip({ trackId: v1.id, assetId: asset.id, sourceOutUs: 3_000_000, effects: [colour(0.2, 1.5, 1.5)] });
    const project = makeProject({ assets: [asset], tracks: [v1], clips: [clip] });
    // Act
    const r = compileExport({
      project,
      presetId: '1080p',
      quality: 1,
      burnSubtitles: true,
      rasters: [],
      assetPaths: { [asset.id]: `/media/${asset.id}.mp4` },
      outputPartPath: '/out/video.part.mp4',
      tmpDir: '/tmp/export-AbCdEf',
    });
    // Assert: S-01 accepted it, and the colour sits after the 8-bit format/setsar of the clip chain
    expect(r.ok).toBe(true);
    const graph = r.ok ? (r.data.segments[0]?.filterGraph ?? '') : '';
    expect(graph).toContain('format=pix_fmts=yuv420p,setsar=sar=1,lutyuv=y=(val-128)*1.500000+179.000000,hue=s=1.500000');
  });
});
