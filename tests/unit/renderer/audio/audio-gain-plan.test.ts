// Preview gain of a clip at a time on the timeline: the same formula as the export (FR-020, FR-022).
import { describe, expect, it } from 'vitest';
import { clipGainAt } from '../../../../src/renderer/preview-engine/audio/audio-gain-plan';
import type { Clip } from '@shared/project/project-types';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;

function setup(clipOver: Partial<Clip>, trackGainDb = 0) {
  const asset = makeAsset();
  const track = makeTrack('audio', { gainDb: trackGainDb });
  const clip = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 2 * S, sourceInUs: 0, sourceOutUs: 10 * S, ...clipOver });
  return { project: makeProject({ assets: [asset], tracks: [track], clips: [clip] }), clip };
}

describe('clipGainAt', () => {
  it('test_clipGainAt_clip_minus6_returns_0_501187', () => {
    // Arrange
    const { project, clip } = setup({ gainDb: -6 });
    // Act
    const g = clipGainAt(project, clip, 5 * S);
    // Assert
    expect(Math.abs(g - 0.501187)).toBeLessThanOrEqual(1e-6);
  });

  it('test_clipGainAt_half_of_fadein_returns_0_5', () => {
    // Arrange: the clip starts at 2 s and fades in for 1 s
    const { project, clip } = setup({ fadeInUs: 1 * S });
    // Act
    const g = clipGainAt(project, clip, 2.5 * S);
    // Assert
    expect(g).toBeCloseTo(0.5, 9);
  });

  it('test_clipGainAt_fadeout_reaches_0_at_the_clip_end', () => {
    // Arrange: ends at 12 s, 2 s fade out
    const { project, clip } = setup({ fadeOutUs: 2 * S });
    // Act
    const g = [clipGainAt(project, clip, 11 * S), clipGainAt(project, clip, 12 * S)];
    // Assert
    expect(g[0]).toBeCloseTo(0.5, 9);
    expect(g[1]).toBe(0);
  });

  it('test_clipGainAt_track_plus6_clip_minus6_returns_1', () => {
    // Arrange
    const { project, clip } = setup({ gainDb: -6 }, 6);
    // Act
    const g = clipGainAt(project, clip, 5 * S);
    // Assert
    expect(Math.abs(g - 1)).toBeLessThanOrEqual(1e-12);
  });

  it('test_clipGainAt_default_clip_returns_1', () => {
    // Arrange
    const { project, clip } = setup({});
    // Act + Assert
    expect(clipGainAt(project, clip, 5 * S)).toBe(1);
  });

  it('test_clipGainAt_clip_whose_track_is_missing_returns_0', () => {
    // Arrange
    const { project, clip } = setup({});
    // Act
    const g = clipGainAt({ ...project, tracks: [] }, clip, 5 * S);
    // Assert
    expect(g).toBe(0);
  });
});
