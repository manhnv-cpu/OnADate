// The pass stubs keep the signatures P10/P11/P12 build on; until then they are identity (no colour change, hard cut, no overlay, unity gain).
import { describe, expect, it } from 'vitest';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { clipGainAt } from '../../../../src/renderer/preview-engine/audio/audio-gain-plan';
import { COLOR_ADJUST_GLSL, colorAdjustUniforms } from '../../../../src/renderer/preview-engine/passes/color-adjust-pass';
import { overlayBitmapsAt } from '../../../../src/renderer/preview-engine/passes/overlay-pass';
import { transitionStateAt } from '../../../../src/renderer/preview-engine/passes/transition-pass';
import { build } from './frame-plan-fixtures';

describe('passStubs', () => {
  it('test_passStubs_identity_values', async () => {
    // Arrange
    const { project, clips } = build(['video'], [[0, 0, 0, 4_000_000]]);
    const idx = buildTimelineIndex(project);
    const clip = clips[0];
    if (!clip) throw new Error('fixture');
    // Act
    const uniforms = colorAdjustUniforms(clip.effects);
    const transition = transitionStateAt(project, idx, clip, 1_000_000);
    const overlays = await overlayBitmapsAt(project, idx, 1_000_000, { width: 1920, height: 1080 });
    const gain = clipGainAt(project, clip, 1_000_000);
    // Assert
    expect(uniforms).toEqual([0, 1, 1]);
    expect(transition).toEqual({ opacity: 1, blackMix: 0 });
    expect(overlays).toEqual([]);
    expect(gain).toBe(1);
    expect(COLOR_ADJUST_GLSL).toMatch(/vec3 colorAdjust\(vec3 rgb, vec3 bcs\)/);
  });
});
