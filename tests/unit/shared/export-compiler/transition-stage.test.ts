// P12b export stage: `fade` per piece (D4, N-1 frames of ramp) and `xfade` for a crossfade pair (ADR-004), both written only from numbers
// the compiler computes and checked by S-01.
import { describe, expect, it } from 'vitest';
import { createGraphBuilder } from '@shared/export-compiler/graph-builder';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import { clipFadeFilters, joinTrackSegments } from '@shared/export-compiler/stages/transition-stage';
import type { TrackSegment } from '@shared/export-compiler/stages/transition-stage';
import { makeClip, makeTransition } from '../../../support/project-builder';

const S = 1_000_000;
const clip = makeClip({ trackId: 'track', assetId: 'asset' });
const fadeIn = (d: number) => makeTransition({ trackId: 'track', kind: 'fadeFromBlack', fromClipId: null, toClipId: clip.id, durationUs: d });
const fadeOut = (d: number) => makeTransition({ trackId: 'track', kind: 'fadeToBlack', fromClipId: clip.id, toClipId: null, durationUs: d });
const seg = (label: string, durationUs: number, crossfadeInUs?: number): TrackSegment => ({ label, durationUs, clipId: label, ...(crossfadeInUs ? { crossfadeInUs } : {}) });

describe('clipFadeFilters', () => {
  it('test_clipFadeFilters_from_black_n30_emits_start_frame_0_nb_frames_29_color_black', () => {
    // Arrange: a 1 s fade-in at 30 fps on the first piece of the clip
    // Act
    const filters = clipFadeFilters(clip, [fadeIn(S)], 30, { frames: 90, atClipStart: true, atClipEnd: true });
    // Assert
    expect(filters).toEqual(['fade=t=in:start_frame=0:nb_frames=29:color=black']);
  });

  it('test_clipFadeFilters_to_black_piece90_emits_start_frame_60_nb_frames_29', () => {
    // Arrange: 1 s fade-out, the last piece of the clip has 90 frames
    // Act
    const filters = clipFadeFilters(clip, [fadeOut(S)], 30, { frames: 90, atClipStart: false, atClipEnd: true });
    // Assert: the last frame is the black one
    expect(filters).toEqual(['fade=t=out:start_frame=60:nb_frames=29:color=black']);
  });

  it('test_clipFadeFilters_piece_not_at_clip_start_emits_no_fade_in', () => {
    // Arrange: a piece cut out of the middle of the clip
    // Act
    const filters = clipFadeFilters(clip, [fadeIn(S), fadeOut(S)], 30, { frames: 90, atClipStart: false, atClipEnd: false });
    // Assert
    expect(filters).toEqual([]);
  });

  it('test_clipFadeFilters_fade_in_and_out_on_one_piece_emits_in_then_out', () => {
    // Arrange
    // Act
    const filters = clipFadeFilters(clip, [fadeOut(S), fadeIn(S)], 30, { frames: 120, atClipStart: true, atClipEnd: true });
    // Assert
    expect(filters).toEqual(['fade=t=in:start_frame=0:nb_frames=29:color=black', 'fade=t=out:start_frame=90:nb_frames=29:color=black']);
  });

  it('test_clipFadeFilters_60fps_one_second_is_nb_frames_59', () => {
    // Arrange + Act
    const filters = clipFadeFilters(clip, [fadeOut(S)], 60, { frames: 180, atClipStart: true, atClipEnd: true });
    // Assert
    expect(filters).toEqual(['fade=t=out:start_frame=120:nb_frames=59:color=black']);
  });

  it('test_clipFadeFilters_one_frame_or_longer_than_the_piece_emits_nothing', () => {
    // Arrange: 1 frame (33 333 us) and a 4 s fade on a 90-frame piece
    // Act
    const tiny = clipFadeFilters(clip, [fadeIn(33_333)], 30, { frames: 90, atClipStart: true, atClipEnd: true });
    const long = clipFadeFilters(clip, [fadeOut(4 * S)], 30, { frames: 90, atClipStart: true, atClipEnd: true });
    // Assert
    expect(tiny).toEqual([]);
    expect(long).toEqual([]);
  });

  it('test_clipFadeFilters_no_transitions_emits_nothing', () => {
    // Arrange + Act + Assert
    expect(clipFadeFilters(clip, [], 30, { frames: 90, atClipStart: true, atClipEnd: true })).toEqual([]);
  });
});

describe('joinTrackSegments', () => {
  it('test_joinTrack_crossfade_pair_emits_xfade_fade_duration_1_offset_2', () => {
    // Arrange: two 3 s pieces, the second fades in over the last 1 s of the first
    const g = createGraphBuilder();
    // Act
    const out = joinTrackSegments(g, [seg('a', 3 * S), seg('b', 3 * S, S)], []);
    // Assert
    expect(g.toGraph()).toBe('[a][b]xfade=transition=fade:duration=1.000000:offset=2.000000[l0]');
    expect(out).toBe('l0');
  });

  it('test_joinTrack_concat_xfade_concat_folds_xfade_then_one_concat', () => {
    // Arrange: X, then the pair A+B (crossfade), then Y: the offset counts from the start of the pair, not of the segment
    const g = createGraphBuilder();
    // Act
    const out = joinTrackSegments(g, [seg('x', 2 * S), seg('a', 3 * S), seg('b', 3 * S, S), seg('y', 2 * S)], []);
    // Assert
    expect(g.toGraph()).toBe('[a][b]xfade=transition=fade:duration=1.000000:offset=2.000000[l0];[x][l0][y]concat=n=3:v=1:a=0[l1]');
    expect(out).toBe('l1');
  });

  it('test_joinTrack_three_pieces_chained_second_offset_is_block_length_minus_d', () => {
    // Arrange: A 3 s, B 3 s (1 s over A), C 2 s (0.5 s over B)
    const g = createGraphBuilder();
    // Act
    joinTrackSegments(g, [seg('a', 3 * S), seg('b', 3 * S, S), seg('c', 2 * S, 500_000)], []);
    // Assert: the first xfade is 5 s long, so the second one starts at 5 - 0.5
    expect(g.toGraph()).toBe('[a][b]xfade=transition=fade:duration=1.000000:offset=2.000000[l0];[l0][c]xfade=transition=fade:duration=0.500000:offset=4.500000[l1]');
  });

  it('test_joinTrack_without_crossfade_stays_a_plain_concat', () => {
    // Arrange
    const g = createGraphBuilder();
    // Act
    const out = joinTrackSegments(g, [seg('a', 3 * S), seg('b', 3 * S)], []);
    // Assert
    expect(g.toGraph()).toBe('[a][b]concat=n=2:v=1:a=0[l0]');
    expect(out).toBe('l0');
  });

  it('test_joinTrack_single_segment_returns_its_label', () => {
    // Arrange
    const g = createGraphBuilder();
    // Act + Assert
    expect(joinTrackSegments(g, [seg('only', 3 * S)], [])).toBe('only');
    expect(g.toGraph()).toBe('');
  });

  it('test_joinTrack_graph_passes_validateFilterScript', () => {
    // Arrange: a graph with a fade chain, a crossfade and a concat
    const g = createGraphBuilder();
    const faded = g.chain(['0:v'], clipFadeFilters(clip, [fadeIn(S), fadeOut(S)], 30, { frames: 90, atClipStart: true, atClipEnd: true }));
    // Act
    joinTrackSegments(g, [seg('x', 2 * S), seg(faded, 3 * S), seg('b', 3 * S, S)], []);
    // Assert
    expect(validateFilterScript(g.toGraph()).ok).toBe(true);
  });
});
