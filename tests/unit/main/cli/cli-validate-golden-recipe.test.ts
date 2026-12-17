// FR-001 golden recipe, `validate` half: 9:16 project, 3 clips of the 10 s fixture, 1 crossfade, 1 text overlay, SRT cues, colour on
// clip 2. `render` (phase 02) reuses the builder in cli-golden-recipe.ts. A deliberate overlap must come back as CLIP_OVERLAP on the moved clip.
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeAsset } from '../../../support/project-builder';
import { validateProjectDocument } from '../../../../src/main/cli/cli-validate';
import { buildCliGoldenRecipe } from './cli-golden-recipe';

const fixturePath = resolve(__dirname, '../../../fixtures/media/generated/coded-1080p30-h264-10s.mp4');
const recipe = () => buildCliGoldenRecipe({ clip: makeAsset({ originalPath: fixturePath }) });
const json = (p: unknown): unknown => JSON.parse(JSON.stringify(p));

describe('cliValidate golden recipe', () => {
  it('test_cliValidate_goldenRecipe_passes', () => {
    // Arrange
    const project = recipe();
    // Act
    const r = validateProjectDocument(json(project));
    // Assert: the recipe really has every ingredient FR-001 lists
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    expect(project.settings.aspect).toBe('9:16');
    expect(project.clips).toHaveLength(3);
    expect(project.transitions.map((t) => t.kind)).toEqual(['crossfade']);
    expect(project.textOverlays).toHaveLength(1);
    expect(project.subtitleCues.length).toBeGreaterThan(0);
    expect(project.clips[1]?.effects.map((e) => e.kind)).toEqual(['colorAdjust']);
  });

  it('test_cliValidate_goldenRecipe_with_overlap_reports_CLIP_OVERLAP_on_moved_clip_id', () => {
    // Arrange: move clip 3 back into clip 2
    const project = recipe();
    const [, second, third] = project.clips;
    if (!second || !third) throw new Error('recipe needs 3 clips');
    const moved = { ...third, timelineStartUs: second.timelineStartUs + 1_000_000 };
    // Act
    const r = validateProjectDocument(json({ ...project, clips: [project.clips[0], second, moved] }));
    // Assert: exactly one CLIP_OVERLAP, on the moved clip, pointing at its start field
    const overlaps = r.errors.filter((e) => e.code === 'CLIP_OVERLAP');
    expect(r.ok).toBe(false);
    expect(overlaps).toEqual([{ code: 'CLIP_OVERLAP', entityId: third.id, path: '/clips/2/timelineStartUs', message: expect.any(String) as string }]);
  });
});
