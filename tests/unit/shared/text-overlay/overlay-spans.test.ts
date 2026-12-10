// Which text overlay / subtitle cue is on screen in which frames (ADR-005 D3). The export compiler and (10b) the preview both call these.
import { describe, expect, it } from 'vitest';
import { activeItemsAt, buildTimelineIndex } from '@shared/project/timeline-index';
import { frameToUs, usToFrame } from '@shared/time';
import { hasVisibleText, overlaySpansIn, requiredRasterIds } from '@shared/text-overlay/overlay-spans';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

const F = (frame: number): number => frameToUs(frame, 30);
const spansOf = (p: ReturnType<typeof makeProject>, startF: number, endF: number, withCues = true) => overlaySpansIn(buildTimelineIndex(p), 30, startF, endF, withCues);

describe('overlaySpans', () => {
  it('test_overlaySpans_offgrid_cue_edges_round_like_usToFrame', () => {
    // Arrange: edges that fall between frames at 30 fps (34.5 rounds up, 30.48 down, 30.51 up, 34.49997 down)
    const t = makeTrack('subtitle');
    const a = makeCue({ trackId: t.id, startUs: 1_016_000, endUs: 1_150_000 });
    const b = makeCue({ trackId: t.id, startUs: 1_017_000, endUs: 1_149_999 });
    // Act
    const [onlyA] = spansOf(makeProject({ tracks: [t], subtitleCues: [a] }), 0, 100);
    const [onlyB] = spansOf(makeProject({ tracks: [t], subtitleCues: [b] }), 0, 100);
    // Assert
    expect([onlyA?.f0, onlyA?.f1]).toEqual([usToFrame(1_016_000, 30), usToFrame(1_150_000, 30)]);
    expect([onlyA?.f0, onlyA?.f1]).toEqual([30, 35]);
    expect([onlyB?.f0, onlyB?.f1]).toEqual([31, 34]);
  });

  it('test_overlaySpans_overlapping_cues_latest_start_wins_every_frame', () => {
    // Arrange: A is 0-3 s, B (later start) 1-2 s inside it, C (latest start) 1.5-4 s overlapping both; edges on the frame grid
    const t = makeTrack('subtitle');
    const a = makeCue({ trackId: t.id, startUs: F(0), endUs: F(90) });
    const b = makeCue({ trackId: t.id, startUs: F(30), endUs: F(60) });
    const c = makeCue({ trackId: t.id, startUs: F(45), endUs: F(120) });
    const project = makeProject({ tracks: [t], subtitleCues: [a, b, c] });
    const idx = buildTimelineIndex(project);
    // Act
    const spans = overlaySpansIn(idx, 30, 0, 130, true);
    const winnerAt = (k: number): string | null => spans.find((s) => s.f0 <= k && k < s.f1)?.id ?? null;
    // Assert: same answer as the preview's `activeItemsAt` on every frame; C hides the rest of A
    for (let k = 0; k < 130; k++) expect(winnerAt(k)).toBe(activeItemsAt(idx, F(k)).subtitle?.id ?? null);
    expect(spans.map((s) => [s.id === a.id ? 'A' : s.id === b.id ? 'B' : 'C', s.f0, s.f1])).toEqual([['A', 0, 30], ['B', 30, 45], ['C', 45, 120]]);
  });

  it('test_overlaySpans_a_cue_shown_again_after_a_later_one_ends_gives_two_spans', () => {
    // Arrange: A 0-100, B 20-40 on top of it
    const t = makeTrack('subtitle');
    const a = makeCue({ trackId: t.id, startUs: F(0), endUs: F(100) });
    const b = makeCue({ trackId: t.id, startUs: F(20), endUs: F(40) });
    // Act
    const spans = spansOf(makeProject({ tracks: [t], subtitleCues: [a, b] }), 0, 100);
    // Assert: every visible stretch of a cue is its own span (one input each)
    expect(spans.map((s) => [s.id === a.id ? 'A' : 'B', s.f0, s.f1])).toEqual([['A', 0, 20], ['B', 20, 40], ['A', 40, 100]]);
  });

  it('test_overlaySpans_hidden_track_and_blank_text_excluded', () => {
    // Arrange: a hidden text track, a blank overlay, a blank cue, a zero-width-only cue, one real overlay and one real cue
    const hidden = makeTrack('text', { hidden: true });
    const shown = makeTrack('text', { order: 1 });
    const sub = makeTrack('subtitle');
    const real = makeTextOverlay({ trackId: shown.id, timelineStartUs: F(0), durationUs: F(30) });
    const project = makeProject({
      tracks: [hidden, shown, sub],
      textOverlays: [makeTextOverlay({ trackId: hidden.id, durationUs: F(30) }), makeTextOverlay({ trackId: shown.id, text: ' \n ', durationUs: F(30) }), real],
      subtitleCues: [makeCue({ trackId: sub.id, text: '   ', endUs: F(30) }), makeCue({ trackId: sub.id, text: '\u200B', endUs: F(30) }), makeCue({ trackId: sub.id, text: 'ok', startUs: F(5), endUs: F(10) })],
    });
    // Act
    const spans = spansOf(project, 0, 60);
    // Assert
    expect(spans.map((s) => [s.kind, s.f0, s.f1])).toEqual([['textOverlay', 0, 30], ['subtitleCue', 5, 10]]);
    expect(spans[0]?.id).toBe(real.id);
  });

  it('test_overlaySpans_text_follows_track_order_and_cues_come_last', () => {
    // Arrange: the text track with the higher order is listed after the lower one even though it comes first in the project
    const low = makeTrack('text', { order: 0 });
    const high = makeTrack('text', { order: 5 });
    const sub = makeTrack('subtitle');
    const onHigh = makeTextOverlay({ trackId: high.id, durationUs: F(30) });
    const onLow = makeTextOverlay({ trackId: low.id, durationUs: F(30) });
    const cue = makeCue({ trackId: sub.id, endUs: F(30) });
    // Act
    const spans = spansOf(makeProject({ tracks: [high, low, sub], textOverlays: [onHigh, onLow], subtitleCues: [cue] }), 0, 30);
    // Assert
    expect(spans.map((s) => s.id)).toEqual([onLow.id, onHigh.id, cue.id]);
  });

  it('test_overlaySpans_clamped_to_window', () => {
    // Arrange: overlay 10-200 and cue 0-90 against the window [30, 60)
    const tt = makeTrack('text');
    const ts = makeTrack('subtitle');
    const text = makeTextOverlay({ trackId: tt.id, timelineStartUs: F(10), durationUs: F(190) });
    const cue = makeCue({ trackId: ts.id, startUs: F(0), endUs: F(90) });
    const project = makeProject({ tracks: [tt, ts], textOverlays: [text], subtitleCues: [cue] });
    // Act
    const spans = spansOf(project, 30, 60);
    const outside = spansOf(project, 300, 330);
    // Assert
    expect(spans.map((s) => [s.kind, s.f0, s.f1])).toEqual([['textOverlay', 30, 60], ['subtitleCue', 30, 60]]);
    expect(outside).toEqual([]);
  });

  it('test_overlaySpans_item_shorter_than_half_a_frame_has_no_span', () => {
    // Arrange: 10 ms at 30 fps rounds to the same frame at both edges
    const t = makeTrack('text');
    const project = makeProject({ tracks: [t], textOverlays: [makeTextOverlay({ trackId: t.id, timelineStartUs: F(10), durationUs: 10_000 })] });
    // Act + Assert
    expect(spansOf(project, 0, 100)).toEqual([]);
  });

  it('test_overlaySpans_with_cues_false_drops_cues_but_keeps_text', () => {
    // Arrange
    const tt = makeTrack('text');
    const ts = makeTrack('subtitle');
    const project = makeProject({ tracks: [tt, ts], textOverlays: [makeTextOverlay({ trackId: tt.id, durationUs: F(30) })], subtitleCues: [makeCue({ trackId: ts.id, endUs: F(30) })] });
    // Act
    const spans = spansOf(project, 0, 30, false);
    // Assert
    expect(spans.map((s) => s.kind)).toEqual(['textOverlay']);
  });
});

describe('requiredRasterIds', () => {
  const build = () => {
    const tt = makeTrack('text');
    const ts = makeTrack('subtitle');
    const text = makeTextOverlay({ trackId: tt.id, durationUs: F(30) });
    const cue = makeCue({ trackId: ts.id, endUs: F(30) });
    return { project: makeProject({ tracks: [tt, ts], textOverlays: [text], subtitleCues: [cue] }), text, cue };
  };

  it('test_requiredRasterIds_burn_off_lists_no_cue', () => {
    // Arrange
    const { project, text, cue } = build();
    // Act
    const off = requiredRasterIds(project, false);
    const on = requiredRasterIds(project, true);
    // Assert
    expect(off).toEqual([text.id]);
    expect(on.sort()).toEqual([text.id, cue.id].sort());
  });

  it('test_requiredRasterIds_cue_fully_covered_by_a_later_cue_is_not_required', () => {
    // Arrange: two cues start together; the one listed later covers the other for its whole length
    const ts = makeTrack('subtitle');
    const hiddenBehind = makeCue({ trackId: ts.id, startUs: F(10), endUs: F(20) });
    const cover = makeCue({ trackId: ts.id, startUs: F(10), endUs: F(30) });
    const project = makeProject({ tracks: [ts], subtitleCues: [hiddenBehind, cover] });
    // Act
    const ids = requiredRasterIds(project, true);
    // Assert: the one listed later wins every frame; the other never shows
    expect(ids).toEqual([cover.id]);
  });
});

describe('hasVisibleText', () => {
  it.each([
    ['', false],
    [' \n\t ', false],
    ['\u200B\u200D\uFEFF', false],
    ['a', true],
    ['  Xin chào ', true],
  ])('test_hasVisibleText_%j_is_%s', (text, expected) => {
    // Arrange + Act + Assert
    expect(hasVisibleText(text)).toBe(expected);
  });
});
