// M2 (review 2026-12-07): the export draws a clip fade only when the whole fade sits in ONE segment piece (transition-stage.ts); the preview always
// draws it. They agree only while planSegments never cuts strictly inside the fade's frames [S, S+N) / [E-N, E), N = fadeFrames(d).
// planSegments forbids (f(m-d), f(m+d)) around the seam, f rounding each end of the zone; N = round(d) is taken on its own, so when d is a half
// frame (0.25 s = 7.5 frames at 30 fps) the zone and the fade differ by one frame and a cut can land one frame inside the fade.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { planSegments } from '@shared/export-compiler/segment-plan';
import type { ProjectV1, Transition } from '@shared/project/project-types';
import { frameToUs, usToFrame } from '@shared/time';
import type { Fps } from '@shared/time';
import { fadeFrames } from '@shared/transition-geometry';
import { makeAsset, makeClip, makeProject, makeTrack, makeTransition } from '../../../support/project-builder';

type Fades = (aId: string, bId: string, trackId: string) => Transition[];
const fadeOut = (d: number): Fades => (a, _b, t) => [makeTransition({ trackId: t, kind: 'fadeToBlack', fromClipId: a, toClipId: null, durationUs: d })];
const fadeIn = (d: number): Fades => (_a, b, t) => [makeTransition({ trackId: t, kind: 'fadeFromBlack', fromClipId: null, toClipId: b, durationUs: d })];

/** A (frames 0..aEndF) then B (500 frames) on one video track. Longer than the 30 s cap, so planSegments has to cut near 25 s. */
function twoClips(aEndF: number, fps: Fps, fades: Fades): ProjectV1 {
  const asset = makeAsset();
  const v = makeTrack('video');
  const a = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: 0, sourceOutUs: frameToUs(aEndF, fps) });
  const b = makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: frameToUs(aEndF, fps), sourceOutUs: frameToUs(500, fps) });
  return makeProject({ settings: { aspect: '16:9', width: 1920, height: 1080, fps, sampleRate: 48000 }, assets: [asset], tracks: [v], clips: [a, b], transitions: fades(a.id, b.id, v.id) });
}

function graphsOf(project: ProjectV1): string[] {
  const r = compileExport({
    project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [],
    assetPaths: Object.fromEntries(project.assets.map((a) => [a.id, `/media/${a.id}.mp4`])), outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf',
  });
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data.segments.map((s) => s.filterGraph ?? '');
}

describe('export fade vs segment cuts', () => {
  it('test_compileExport_fade_out_of_half_frame_duration_across_the_natural_cut_is_drawn_once_in_full', () => {
    // Arrange: A ends at frame 750 (25 s, the natural cut). Fade-out 0.15 s = 4.5 frames, N = 5: frames 745..749
    const p = twoClips(750, 30, fadeOut(150_000));
    // Act
    const graphs = graphsOf(p);
    // Assert: the preview draws this fade, so the export draws it too: once, on the piece that holds A's last frames, all N frames (nb_frames = N - 1)
    expect(graphs.filter((g) => g.includes('fade=t=out'))).toHaveLength(1);
    expect(graphs.join('\n')).toMatch(/fade=t=out:start_frame=\d+:nb_frames=4:color=black/);
  });

  it('test_compileExport_fade_in_of_half_frame_duration_across_the_natural_cut_is_drawn_once_in_full', () => {
    // Arrange: B starts at frame 745; fade-in 0.25 s = 7.5 frames, N = 8: frames 745..752
    const p = twoClips(745, 30, fadeIn(250_000));
    // Act
    const graphs = graphsOf(p);
    // Assert
    expect(graphs.filter((g) => g.includes('fade=t=in'))).toHaveLength(1);
    expect(graphs.join('\n')).toContain('fade=t=in:start_frame=0:nb_frames=7:color=black');
  });

  it.each<Fps>([30, 60])('test_planSegments_cut_never_falls_inside_fade_frames_fps_%i', (fps) => {
    // Arrange: sweep the fade length (2..40 frames in half-frame steps) and the end of A around the natural cut (25 s)
    const target = usToFrame(25_000_000, fps);
    const bad: string[] = [];
    let wholeFrameBad = 0; // d an exact number of frames: the zone and the fade then agree, so this must stay 0 even before any fix
    for (let endF = target - 6; endF <= target + 40; endF++) {
      for (let halfFrames = 4; halfFrames <= 80; halfFrames++) {
        const d = Math.round((halfFrames * 500_000) / fps);
        const n = fadeFrames(d, fps);
        // Act: where does planSegments cut with a fade-out on A, and with a fade-in on B?
        const cutsOut = planSegments(twoClips(endF, fps, fadeOut(d)), fps).slice(1).map((w) => w.startF);
        const cutsIn = planSegments(twoClips(endF, fps, fadeIn(d)), fps).slice(1).map((w) => w.startF);
        // Assert (collected): no cut strictly inside [E-N, E) or [S, S+N)
        const insideOut = cutsOut.some((c) => c > endF - n && c < endF);
        const insideIn = cutsIn.some((c) => c > endF && c < endF + n);
        if (insideOut) bad.push(`fade-out d=${d} N=${n} A ends ${endF}: cuts ${cutsOut.join(',')}`);
        if (insideIn) bad.push(`fade-in d=${d} N=${n} B starts ${endF}: cuts ${cutsIn.join(',')}`);
        if ((insideOut || insideIn) && halfFrames % 2 === 0) wholeFrameBad++;
      }
    }
    expect({ count: bad.length, wholeFrameBad, first: bad.slice(0, 3) }).toEqual({ count: 0, wholeFrameBad: 0, first: [] });
  });
});
