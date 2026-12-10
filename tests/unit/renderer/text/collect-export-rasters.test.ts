// What the renderer sends with `export:start` (S-01 rule 3: main never draws text): one PNG per item that shows in the export, drawn at the
// preset size, one at a time. `rasterize-text` is replaced by a fake canvas whose PNG bytes are the text itself.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EXPORT_PRESETS } from '@shared/export-presets';
import type { ProjectV1, TextStyle } from '@shared/project/project-types';
import { requiredRasterIds } from '@shared/text-overlay/overlay-spans';
import { collectExportRasters } from '../../../../src/renderer/features/export/collect-export-rasters';
import { rasterizeText } from '../../../../src/renderer/text-rasterizer/rasterize-text';
import { makeCue, makeProject, makeTextOverlay, makeTrack } from '../../../support/project-builder';

let inFlight = 0;
let maxInFlight = 0;
vi.mock('../../../../src/renderer/text-rasterizer/rasterize-text', () => ({ rasterizeText: vi.fn() }));
beforeEach(() => {
  inFlight = 0;
  maxInFlight = 0;
  vi.mocked(rasterizeText).mockReset();
  vi.mocked(rasterizeText).mockImplementation(async (i) => {
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    await new Promise((resolve) => setTimeout(resolve, 1));
    inFlight -= 1;
    const bytes = new TextEncoder().encode(i.text);
    const canvas: Pick<OffscreenCanvas, 'width' | 'height' | 'convertToBlob'> = { width: 100 + i.text.length, height: 20, convertToBlob: async () => new Blob([bytes]) };
    return canvas as OffscreenCanvas; // only what collectExportRasters reads (no canvas in a node test)
  });
});

const S = 1_000_000;
function scene(): { project: ProjectV1; ids: { text: [string, string]; cue: [string, string] } } {
  const text = makeTrack('text', { order: 0 });
  const sub = makeTrack('subtitle', { order: 1 });
  const t = [makeTextOverlay({ trackId: text.id, text: 'title', timelineStartUs: 0, durationUs: 2 * S }), makeTextOverlay({ trackId: text.id, text: 'lower third', timelineStartUs: 3 * S, durationUs: 1 * S })];
  const c = [makeCue({ trackId: sub.id, text: 'cue one', startUs: 0, endUs: 1 * S }), makeCue({ trackId: sub.id, text: 'cue two', startUs: 1 * S, endUs: 2 * S })];
  const ids = { text: [t[0]?.id ?? '', t[1]?.id ?? ''] as [string, string], cue: [c[0]?.id ?? '', c[1]?.id ?? ''] as [string, string] };
  return { project: makeProject({ tracks: [text, sub], textOverlays: t, subtitleCues: c }), ids };
}
const decode = (png: Uint8Array): string => new TextDecoder().decode(png);

describe('collectExportRasters', () => {
  it('test_collectExportRasters_one_png_per_required_id_at_preset_size', async () => {
    // Arrange: two texts and two cues, burned in, to a 720p export
    const { project } = scene();
    // Act
    const rasters = await collectExportRasters(project, '720p', true);
    // Assert: exactly the ids the main process will ask for, each PNG the picture of its own item, drawn for the preset frame
    expect(rasters.map((r) => r.refId).sort()).toEqual(requiredRasterIds(project, true).sort());
    expect(rasters).toHaveLength(4);
    expect(rasters.map((r) => [decode(r.png), r.width, r.height]).sort()).toEqual([['cue one', 107, 20], ['cue two', 107, 20], ['lower third', 111, 20], ['title', 105, 20]]);
    expect(vi.mocked(rasterizeText).mock.calls.every(([i]) => i.frameWidth === EXPORT_PRESETS['720p'].width && i.frameHeight === EXPORT_PRESETS['720p'].height)).toBe(true);
  });

  it('test_collectExportRasters_pictures_are_drawn_one_at_a_time', async () => {
    // Arrange + Act
    await collectExportRasters(scene().project, '1080p', true);
    // Assert: a 100-cue export must not hold 100 canvases at once
    expect(vi.mocked(rasterizeText)).toHaveBeenCalledTimes(4);
    expect(maxInFlight).toBe(1);
  });

  it('test_collectExportRasters_burn_off_sends_no_cue', async () => {
    // Arrange
    const { project, ids } = scene();
    // Act
    const rasters = await collectExportRasters(project, '1080p', false);
    // Assert: texts only
    expect(rasters.map((r) => r.refId).sort()).toEqual([...ids.text].sort());
  });

  it('test_collectExportRasters_blank_text_sends_nothing', async () => {
    // Arrange: a text of spaces and a cue of zero-width characters
    const text = makeTrack('text', { order: 0 });
    const sub = makeTrack('subtitle', { order: 1 });
    const project = makeProject({ tracks: [text, sub], textOverlays: [makeTextOverlay({ trackId: text.id, text: '   ' })], subtitleCues: [makeCue({ trackId: sub.id, text: '​' })] });
    // Act + Assert
    expect(await collectExportRasters(project, '1080p', true)).toEqual([]);
    expect(rasterizeText).not.toHaveBeenCalled();
  });

  it('test_collectExportRasters_a_cue_that_never_shows_is_not_drawn', async () => {
    // Arrange: two cues with the same start; the one listed later shows and covers the other for its whole length
    const sub = makeTrack('subtitle', { order: 0 });
    const covered = makeCue({ trackId: sub.id, text: 'hidden', startUs: 0, endUs: 1 * S });
    const covering = makeCue({ trackId: sub.id, text: 'shown', startUs: 0, endUs: 1 * S });
    const project = makeProject({ tracks: [sub], subtitleCues: [covered, covering] });
    // Act
    const rasters = await collectExportRasters(project, '1080p', true);
    // Assert: main would refuse a picture for the hidden one (raster-unknown-ref), so none is made
    expect(rasters.map((r) => decode(r.png))).toEqual(['shown']);
  });

  it('test_collectExportRasters_cue_is_drawn_with_the_style_of_its_track', async () => {
    // Arrange
    const style: TextStyle = { fontId: 'noto-sans', sizeRel: 0.04, color: '#00FF00FF', background: null, align: 'right', bold: true, outlinePx: 2 };
    const sub = makeTrack('subtitle', { order: 0, subtitleStyle: style });
    const project = makeProject({ tracks: [sub], subtitleCues: [makeCue({ trackId: sub.id, text: 'cue' })] });
    // Act
    await collectExportRasters(project, '1080p', true);
    // Assert
    expect(vi.mocked(rasterizeText).mock.calls[0]?.[0].style).toEqual(style);
  });

  it('test_collectExportRasters_a_drawing_failure_rejects_so_the_export_does_not_start_without_text', async () => {
    // Arrange: a font that cannot load
    vi.mocked(rasterizeText).mockRejectedValue(new Error('font'));
    // Act + Assert
    await expect(collectExportRasters(scene().project, '1080p', true)).rejects.toThrow();
  });

  it('test_collectExportRasters_an_item_that_draws_nothing_but_was_required_rejects', async () => {
    // Arrange: the rasterizer answers null for visible text (would end as raster-missing in main, later and less clearly)
    vi.mocked(rasterizeText).mockResolvedValue(null);
    // Act + Assert
    await expect(collectExportRasters(scene().project, '1080p', true)).rejects.toThrow('RASTER_EMPTY');
  });
});
