// Half-frame ties of overlaySpansIn: an edge exactly between two frames rounds up, like usToFrame (30 fps: 1_150_000 us = frame 34.5).
// One microsecond either side must land on its own frame. Covers the start of a cue and the start and end of a text overlay.
import { describe, expect, it } from 'vitest';
import { buildTimelineIndex } from '@shared/project/timeline-index';
import { overlaySpansIn } from '@shared/text-overlay/overlay-spans';
import { usToFrame } from '@shared/time';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

const TIE_US = 1_150_000; // 34.5 frames at 30 fps
const spans = (p: ReturnType<typeof makeProject>) => overlaySpansIn(buildTimelineIndex(p), 30, 0, 1000, true);
// edge in microseconds -> first/last frame expected: 1 us before the tie rounds down, the tie and 1 us after round up
const EDGES: [number, number][] = [[TIE_US - 1, 34], [TIE_US, 35], [TIE_US + 1, 35]];

describe('overlaySpans half-frame ties', () => {
  it('test_overlaySpans_tie_frames_match_usToFrame', () => {
    // Arrange + Act + Assert: the premise of the tests below
    expect(EDGES.map(([us]) => usToFrame(us, 30))).toEqual([34, 35, 35]);
  });

  it.each(EDGES)('test_overlaySpans_cue_start_at_%d_us_first_frame_%d', (startUs, firstFrame) => {
    // Arrange
    const t = makeTrack('subtitle');
    const p = makeProject({ tracks: [t], subtitleCues: [makeCue({ trackId: t.id, startUs, endUs: 5_000_000 })] });
    // Act
    const [s] = spans(p);
    // Assert
    expect([s?.f0, s?.f1]).toEqual([firstFrame, 150]);
  });

  it.each(EDGES)('test_overlaySpans_text_start_at_%d_us_first_frame_%d', (startUs, firstFrame) => {
    // Arrange: ends on the grid at 5 s
    const t = makeTrack('text');
    const p = makeProject({ tracks: [t], textOverlays: [makeTextOverlay({ trackId: t.id, timelineStartUs: startUs, durationUs: 5_000_000 - startUs })] });
    // Act
    const [s] = spans(p);
    // Assert
    expect([s?.f0, s?.f1]).toEqual([firstFrame, 150]);
  });

  it.each(EDGES)('test_overlaySpans_text_end_at_%d_us_end_frame_%d', (endUs, endFrame) => {
    // Arrange: starts on the grid at 1 s
    const t = makeTrack('text');
    const p = makeProject({ tracks: [t], textOverlays: [makeTextOverlay({ trackId: t.id, timelineStartUs: 1_000_000, durationUs: endUs - 1_000_000 })] });
    // Act
    const [s] = spans(p);
    // Assert
    expect([s?.f0, s?.f1]).toEqual([30, endFrame]);
  });

  it.each(EDGES)('test_overlaySpans_cue_end_at_%d_us_end_frame_%d', (endUs, endFrame) => {
    // Arrange: starts on the grid at 1 s
    const t = makeTrack('subtitle');
    const p = makeProject({ tracks: [t], subtitleCues: [makeCue({ trackId: t.id, startUs: 1_000_000, endUs })] });
    // Act
    const [s] = spans(p);
    // Assert
    expect([s?.f0, s?.f1]).toEqual([30, endFrame]);
  });
});
