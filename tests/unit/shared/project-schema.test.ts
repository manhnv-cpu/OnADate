import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import { validateProjectV1 } from '@shared/project/project-schema';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../../support/project-builder';

function fullProject() {
  const video = makeTrack('video');
  const audio = makeTrack('audio');
  const text = makeTrack('text');
  const sub = makeTrack('subtitle');
  const asset = makeAsset();
  const a = makeClip({ trackId: video.id, assetId: asset.id });
  const b = makeClip({ trackId: video.id, assetId: asset.id, timelineStartUs: 4_000_000 });
  return makeProject({
    assets: [asset],
    tracks: [video, audio, text, sub],
    clips: [a, b],
    textOverlays: [makeTextOverlay({ trackId: text.id })],
    subtitleCues: [makeCue({ trackId: sub.id })],
    transitions: [makeTransition({ trackId: video.id, fromClipId: a.id, toClipId: b.id })],
    lastExport: { presetId: '1080p', quality: 1, burnSubtitles: true },
  });
}

describe('projectSchema', () => {
  it('test_projectSchema_valid_builder_project_passes', () => {
    // Arrange
    const project = fullProject();
    // Act
    const result = validateProjectV1(project);
    // Assert
    expect(result).toEqual({ ok: true, project });
    expect(project.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
  });

  it('test_projectSchema_empty_builder_project_passes', () => {
    expect(validateProjectV1(makeProject()).ok).toBe(true);
  });

  it('test_projectSchema_float_time_field_rejected', () => {
    // Arrange: microseconds must be integers (ADR-003)
    const project = fullProject();
    const clip = project.clips[0];
    if (!clip) throw new Error('fixture has no clip');
    clip.timelineStartUs = 1.5;
    // Act
    const result = validateProjectV1(project);
    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join('\n')).toContain('/clips/0/timelineStartUs');
  });

  it('test_projectSchema_missing_schemaVersion_rejected', () => {
    // Arrange
    const { schemaVersion: _removed, ...withoutVersion } = makeProject();
    // Act
    const result = validateProjectV1(withoutVersion);
    // Assert
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.join('\n')).toContain('schemaVersion');
  });

  it('test_projectSchema_newer_schemaVersion_rejected', () => {
    expect(validateProjectV1({ ...makeProject(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 }).ok).toBe(false);
  });

  it('test_projectSchema_aspect_dimension_mismatch_rejected', () => {
    const project = makeProject();
    const bad = { ...project, settings: { ...project.settings, aspect: '9:16' } };
    expect(validateProjectV1(bad).ok).toBe(false);
  });

  it('test_projectSchema_unknown_field_rejected', () => {
    expect(validateProjectV1({ ...makeProject(), surprise: true }).ok).toBe(false);
  });

  it('test_projectSchema_non_object_rejected_with_errors', () => {
    const result = validateProjectV1('not a project');
    expect(result.ok).toBe(false);
  });
});
