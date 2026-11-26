import { describe, expect, it } from 'vitest';
import { checkProjectConstraints } from '@shared/project/project-constraints';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../../support/project-builder';

const codes = (p: Parameters<typeof checkProjectConstraints>[0]) => checkProjectConstraints(p).map((v) => v.code);

function twoClips(secondStartUs: number) {
  const track = makeTrack('video');
  const asset = makeAsset();
  const a = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 4_000_000 });
  const b = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: secondStartUs, sourceOutUs: 4_000_000 });
  return { track, asset, a, b };
}

describe('projectConstraints', () => {
  it('test_constraints_valid_back_to_back_clips_returns_no_violations', () => {
    const { track, asset, a, b } = twoClips(4_000_000);
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [a, b] }))).toEqual([]);
  });

  it('test_constraints_overlap_same_track_returns_CLIP_OVERLAP', () => {
    // Arrange: b starts 1 s before a ends, no transition
    const { track, asset, a, b } = twoClips(3_000_000);
    // Act
    const violations = checkProjectConstraints(makeProject({ assets: [asset], tracks: [track], clips: [a, b] }));
    // Assert
    expect(violations.map((v) => v.code)).toEqual(['CLIP_OVERLAP']);
    expect(violations[0]?.entityId).toBe(b.id);
  });

  it('test_constraints_crossfade_overlap_equal_duration_allowed', () => {
    // Arrange: 1 s overlap covered by a 1 s crossfade (to.start = from end - duration)
    const { track, asset, a, b } = twoClips(3_000_000);
    const crossfade = makeTransition({ trackId: track.id, fromClipId: a.id, toClipId: b.id, durationUs: 1_000_000 });
    // Act + Assert
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [a, b], transitions: [crossfade] }))).toEqual([]);
  });

  it('test_constraints_crossfade_overlap_different_from_duration_returns_CLIP_OVERLAP', () => {
    const { track, asset, a, b } = twoClips(3_000_000);
    const crossfade = makeTransition({ trackId: track.id, fromClipId: a.id, toClipId: b.id, durationUs: 500_000 });
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [a, b], transitions: [crossfade] }))).toContain('CLIP_OVERLAP');
  });

  it('test_constraints_long_clip_overlapping_non_adjacent_clip_returns_CLIP_OVERLAP', () => {
    // Arrange: a (0-10 s) fully covers b (1-2 s) and c (3-4 s); overlap must be found for c too
    const track = makeTrack('video');
    const asset = makeAsset();
    const a = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: 10_000_000 });
    const b = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 1_000_000, sourceOutUs: 1_000_000 });
    const c = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 3_000_000, sourceOutUs: 1_000_000 });
    const overlapping = checkProjectConstraints(makeProject({ assets: [asset], tracks: [track], clips: [a, b, c] })).filter((v) => v.code === 'CLIP_OVERLAP');
    expect(overlapping.map((v) => v.entityId).sort()).toEqual([b.id, c.id].sort());
  });

  it('test_constraints_transition_longer_than_half_clip_returns_TRANSITION_TOO_LONG', () => {
    // Arrange: clips of 4 s => max crossfade 2 s; 3 s overlap + 3 s crossfade is otherwise consistent
    const { track, asset, a, b } = twoClips(1_000_000);
    const crossfade = makeTransition({ trackId: track.id, fromClipId: a.id, toClipId: b.id, durationUs: 3_000_000 });
    // Act
    const result = codes(makeProject({ assets: [asset], tracks: [track], clips: [a, b], transitions: [crossfade] }));
    // Assert
    expect(result).toEqual(['TRANSITION_TOO_LONG']);
  });

  it('test_constraints_fade_to_black_longer_than_clip_returns_TRANSITION_TOO_LONG', () => {
    const { track, asset, a } = twoClips(10_000_000);
    const fade = makeTransition({ trackId: track.id, kind: 'fadeToBlack', fromClipId: a.id, durationUs: 4_500_000 });
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [a], transitions: [fade] }))).toEqual(['TRANSITION_TOO_LONG']);
  });

  it('test_constraints_timeline_over_60min_returns_TIMELINE_TOO_LONG', () => {
    // Arrange: one 3601 s clip from a long source
    const track = makeTrack('video');
    const asset = makeAsset({ probe: { ...makeAsset().probe, durationUs: 4_000_000_000 } });
    const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceOutUs: 3_601_000_000 });
    const project = makeProject({ assets: [asset], tracks: [track], clips: [clip] });
    // Act
    const violations = checkProjectConstraints(project);
    // Assert
    expect(violations.map((v) => v.code)).toEqual(['TIMELINE_TOO_LONG']);
    expect(violations[0]?.entityId).toBe(project.id);
  });

  it('test_constraints_timeline_exactly_60min_allowed', () => {
    const track = makeTrack('video');
    const asset = makeAsset({ probe: { ...makeAsset().probe, durationUs: 4_000_000_000 } });
    const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceOutUs: 3_600_000_000 });
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [clip] }))).toEqual([]);
  });

  it('test_constraints_clip_with_missing_asset_returns_REF_MISSING', () => {
    const track = makeTrack('video');
    const clip = makeClip({ trackId: track.id, assetId: '00000000-0000-4000-8000-0000000fffff' });
    expect(codes(makeProject({ tracks: [track], clips: [clip] }))).toEqual(['REF_MISSING']);
  });

  it('test_constraints_clip_on_text_track_returns_REF_MISSING', () => {
    const track = makeTrack('text');
    const asset = makeAsset();
    const clip = makeClip({ trackId: track.id, assetId: asset.id });
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [clip] }))).toEqual(['REF_MISSING']);
  });

  it('test_constraints_source_out_beyond_asset_returns_SOURCE_RANGE_INVALID', () => {
    const track = makeTrack('video');
    const asset = makeAsset(); // 10 s
    const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceInUs: 8_000_000, sourceOutUs: 11_000_000 });
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [clip] }))).toEqual(['SOURCE_RANGE_INVALID']);
  });

  it('test_constraints_zero_length_clip_text_and_cue_return_ZERO_LENGTH', () => {
    const video = makeTrack('video');
    const text = makeTrack('text');
    const sub = makeTrack('subtitle');
    const asset = makeAsset();
    const project = makeProject({
      assets: [asset],
      tracks: [video, text, sub],
      clips: [makeClip({ trackId: video.id, assetId: asset.id, sourceInUs: 1_000_000, sourceOutUs: 1_000_000 })],
      textOverlays: [makeTextOverlay({ trackId: text.id, durationUs: 0 })],
      subtitleCues: [makeCue({ trackId: sub.id, startUs: 1_000_000, endUs: 1_000_000 })],
    });
    expect(codes(project)).toEqual(['ZERO_LENGTH', 'ZERO_LENGTH', 'ZERO_LENGTH']);
  });

  it('test_constraints_fades_longer_than_clip_returns_FADE_TOO_LONG', () => {
    const track = makeTrack('audio');
    const asset = makeAsset({ kind: 'audio' });
    const clip = makeClip({ trackId: track.id, assetId: asset.id, sourceOutUs: 2_000_000, fadeInUs: 1_500_000, fadeOutUs: 1_000_000 });
    expect(codes(makeProject({ assets: [asset], tracks: [track], clips: [clip] }))).toEqual(['FADE_TOO_LONG']);
  });

  it('test_constraints_transition_referencing_missing_clip_returns_REF_MISSING', () => {
    const track = makeTrack('video');
    const t = makeTransition({ trackId: track.id, fromClipId: '00000000-0000-4000-8000-0000000fffff', toClipId: null, kind: 'fadeToBlack' });
    expect(codes(makeProject({ tracks: [track], transitions: [t] }))).toEqual(['REF_MISSING']);
  });
});
