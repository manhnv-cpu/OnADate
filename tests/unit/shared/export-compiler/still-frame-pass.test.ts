// The preview's still frame (phase 09a): which source time a timeline frame shows, and the one-frame ffmpeg pass that decodes
// it from the ORIGINAL through the same seek / scale / pad as the export.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import { STILL_MAX_PIXELS, buildStillFramePass, stillSourceUs } from '@shared/export-compiler/still-frame-pass';
import { validateFilterScript } from '@shared/export-compiler/validate-filter-script';
import { frameToUs } from '@shared/time';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;
const f = (n: number): number => frameToUs(n, 30);
const clip = makeClip({ trackId: 't', assetId: 'a', timelineStartUs: f(30), sourceInUs: 3 * S, sourceOutUs: 8 * S }); // timeline frames 30..179

function exportOf(c: typeof clip) {
  const asset = makeAsset({ id: c.assetId });
  const track = makeTrack('video');
  const project = makeProject({ assets: [asset], tracks: [track], clips: [{ ...c, trackId: track.id }] });
  const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: '/media/a.mp4' }, outputPartPath: '/out/video.part.mp4', tmpDir: '/tmp/export-AbCdEf' });
  if (!r.ok) throw new Error(`compile failed: ${r.error.code}`);
  return r.data.segments[0];
}
const pass = (sourceUs = 4 * S) => buildStillFramePass({ path: '/media/a.mp4', sourceUs, fps: 30, width: 1920, height: 1080 });

describe('stillSourceUs', () => {
  it('test_stillSourceUs_frame_inside_clip_equals_export_piece_inUs', () => {
    // Arrange: the export of this clip seeks half a frame before the clip's first source frame
    const exported = exportOf(clip);
    const seek = Number(exported?.inputs[0]?.preArgs[1]);
    // Act
    const atStart = stillSourceUs(clip, 30, 30);
    const later = stillSourceUs(clip, 45, 30);
    // Assert: same source time the export piece starts from (seek + the half frame it took off), and 15 frames later = +15 frames
    expect(Math.round(seek * S) + 16_666).toBe(atStart);
    expect(atStart).toBe(3 * S);
    expect(later).toBe(3 * S + f(15));
  });

  it('test_stillSourceUs_frame_outside_clip_returns_null', () => {
    // Arrange + Act + Assert: the clip covers timeline frames 30..179
    expect([stillSourceUs(clip, 29, 30), stillSourceUs(clip, 180, 30), stillSourceUs(clip, 30, 30)]).toEqual([null, null, 3 * S]);
  });
});

describe('buildStillFramePass', () => {
  it('test_buildStillFramePass_graph_passes_validateFilterScript', () => {
    // Arrange + Act
    const p = pass();
    // Assert
    expect(validateFilterScript(p.filterGraph)).toMatchObject({ ok: true });
    expect(p.inputs).toEqual([{ path: '/media/a.mp4', preArgs: ['-ss', '3.983334', '-t', '0.033333'], kind: 'media' }]);
  });

  it('test_buildStillFramePass_outputs_one_rgba_frame_to_pipe', () => {
    // Arrange + Act
    const { outputArgs } = pass();
    // Assert
    expect(outputArgs).toEqual(['-map', '[l0]', '-an', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgba', 'pipe:1']);
  });

  it('test_buildStillFramePass_scale_pad_filters_equal_export_piece_filters', () => {
    // Arrange: the export graph of a 1080p clip
    const exported = exportOf(clip)?.filterGraph ?? '';
    const pick = (graph: string): string[] => graph.split(/[,;]/).filter((x) => /^(scale|pad|fps|setpts)=/.test(x.replace(/^\[[^\]]*\]/, '')));
    // Act
    const still = pass().filterGraph;
    // Assert: seek-grid, shrink and letterbox filters are character for character the export's
    expect(pick(still).map((x) => x.replace(/^\[[^\]]*\]/, ''))).toEqual(pick(exported).map((x) => x.replace(/^\[[^\]]*\]/, '')).filter((x) => !x.startsWith('trim')));
    expect(still).toContain('scale=w=1920:h=1080:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=w=1920:h=1080:x=(ow-iw)/2:y=(oh-ih)/2');
  });

  it('test_stillFramePass_max_pixels_is_one_1080p_frame', () => {
    // Arrange + Act + Assert
    expect(STILL_MAX_PIXELS).toBe(1920 * 1080);
  });
});
