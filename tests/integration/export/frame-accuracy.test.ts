// AC-012/013/014: the exported frames are exactly the frames the timeline shows, +-0, also when an edge is 1 us off the grid.
// Source: coded-1080p30-h264-10s.mp4 (frame n paints code n). Timeline <= 30 s, so one segment.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { frameToUs } from '@shared/time';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { frameCodes, setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());
const f = (n: number): number => frameToUs(n, 30);
const range = (a: number, b: number): number[] => Array.from({ length: b - a }, (_, i) => a + i);

interface Piece { startUs: number; inUs: number; outUs: number }
async function exportPieces(pieces: Piece[]): Promise<number[]> {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v = makeTrack('video');
  const clips = pieces.map((p) => makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: p.startUs, sourceInUs: p.inUs, sourceOutUs: p.outUs, audioEnabled: false }));
  const { outcome, output } = await h.run(makeProject({ assets: [asset], tracks: [v], clips }), { out: `acc-${Math.random().toString(36).slice(2)}.mp4` });
  expect(outcome).toMatchObject({ done: true });
  return frameCodes(output);
}

describe('export frame accuracy', () => {
  it('test_export_trim_head15_tail10_first_last_frame_codes_exact', async () => {
    // Arrange: source frames 15..289 (head 15 and tail 10 cut)
    // Act
    const codes = await exportPieces([{ startUs: 0, inUs: f(15), outUs: f(290) }]);
    // Assert
    expect(codes[0]).toBe(15);
    expect(codes.at(-1)).toBe(289);
    expect(codes).toEqual(range(15, 290));
  }, 120_000);

  it('test_export_split_at_playhead_codes_strictly_consecutive_no_dup_no_gap', async () => {
    // Arrange: one clip split at frame 150 into two neighbours
    // Act
    const codes = await exportPieces([{ startUs: 0, inUs: 0, outUs: f(150) }, { startUs: f(150), inUs: f(150), outUs: f(300) }]);
    // Assert
    expect(codes).toEqual(range(0, 300));
  }, 120_000);

  it('test_export_ripple_delete_B_no_black_frame_between_A_and_C', async () => {
    // Arrange: A = 0..99, B (100..199) removed, C = 200..299 closes the gap
    // Act
    const codes = await exportPieces([{ startUs: 0, inUs: 0, outUs: f(100) }, { startUs: f(100), inUs: f(200), outUs: f(300) }]);
    // Assert: a black frame would decode as code 0 in the middle
    expect(codes).toEqual([...range(0, 100), ...range(200, 300)]);
  }, 120_000);

  it('test_export_clip_edges_1us_off_grid_codes_exact', async () => {
    // Arrange: the second clip starts, and its source-in sits, 1 us after frame 150; the first one ends 1 us after it
    // Act
    const codes = await exportPieces([{ startUs: 0, inUs: 0, outUs: f(150) + 1 }, { startUs: f(150) + 1, inUs: f(150) + 1, outUs: f(300) }]);
    // Assert
    expect(codes).toEqual(range(0, 300));
  }, 120_000);

  it('test_export_gap_between_clips_is_black_and_keeps_the_frame_count', async () => {
    // Arrange: 0..59, 30 black frames, 100..159
    // Act
    const codes = await exportPieces([{ startUs: 0, inUs: 0, outUs: f(60) }, { startUs: f(90), inUs: f(100), outUs: f(160) }]);
    // Assert: 150 frames; the gap decodes as code 0 (all black)
    expect(codes).toHaveLength(150);
    expect(codes.slice(0, 60)).toEqual(range(0, 60));
    expect(codes.slice(60, 90).every((c) => c === 0)).toBe(true);
    expect(codes.slice(90)).toEqual(range(100, 160));
  }, 120_000);

  it('test_export_odd_length_gaps_off_a_multiple_of_30_keep_every_code_exact', async () => {
    // Arrange (H-1): a 1-frame gap at frame 1 and a 3-frame gap at frame 5. Their lengths in microseconds are not exact (33 334 us
    // for one frame), and a `color` source one microsecond too long gives one frame more, which moves everything after it.
    // Source codes: 10 | gap | 100..102 | gap x3 | 200, 201
    // Act
    const codes = await exportPieces([
      { startUs: 0, inUs: f(10), outUs: f(11) },
      { startUs: f(2), inUs: f(100), outUs: f(103) },
      { startUs: f(8), inUs: f(200), outUs: f(202) },
    ]);
    // Assert
    expect(codes).toEqual([10, 0, 100, 101, 102, 0, 0, 0, 200, 201]);
  }, 120_000);
});
