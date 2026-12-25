import { describe, expect, it } from 'vitest';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import type { ProjectAspect } from '@shared/project/project-aspects';
import { validateProjectV1 } from '@shared/project/project-schema';
import { EXPORT_PRESETS } from '@shared/export-presets';
import type { ExportPresetId } from '@shared/project/project-types';
import { makeProject } from '../../support/project-builder';

const ASPECTS = Object.keys(PROJECT_ASPECTS) as ProjectAspect[];

describe('project schema v2 aspects', () => {
  it('test_projectSchema_accepts_each_aspect_with_its_size', () => {
    for (const aspect of ASPECTS) {
      // Arrange
      const { width, height } = PROJECT_ASPECTS[aspect];
      const project = makeProject({ settings: { aspect, width, height, fps: 30, sampleRate: 48000 } });
      // Act
      const result = validateProjectV1(JSON.parse(JSON.stringify(project)));
      // Assert
      expect(result.ok, `${aspect} ${JSON.stringify(result)}`).toBe(true);
    }
  });

  it('test_projectSchema_rejects_4x3_with_1920x1080', () => {
    // Arrange
    const project = makeProject({ settings: { aspect: '4:3', width: 1920, height: 1080, fps: 30, sampleRate: 48000 } });
    // Act
    const result = validateProjectV1(JSON.parse(JSON.stringify(project)));
    // Assert
    expect(result.ok).toBe(false);
  });

  it('test_projectSchema_rejects_each_aspect_with_another_aspects_size', () => {
    for (const aspect of ASPECTS) {
      const other = ASPECTS.find((a) => a !== aspect && PROJECT_ASPECTS[a].height !== PROJECT_ASPECTS[aspect].height) ?? '16:9';
      const project = makeProject({ settings: { aspect, ...PROJECT_ASPECTS[other], fps: 30, sampleRate: 48000 } });
      expect(validateProjectV1(JSON.parse(JSON.stringify(project))).ok, aspect).toBe(false);
    }
  });

  it('test_projectSchema_lastExport_accepts_new_preset_ids', () => {
    for (const presetId of Object.keys(EXPORT_PRESETS) as ExportPresetId[]) {
      // Arrange
      const project = makeProject({ lastExport: { presetId, quality: 1, burnSubtitles: true } });
      // Act + Assert
      expect(validateProjectV1(JSON.parse(JSON.stringify(project))).ok, presetId).toBe(true);
    }
    expect(validateProjectV1({ ...makeProject({ lastExport: { presetId: '1080p', quality: 1, burnSubtitles: true } }), lastExport: { presetId: '720p-1x1', quality: 1, burnSubtitles: true } }).ok).toBe(false);
  });

  it('test_projectSchema_schemaVersion_is_3', () => {
    // Arrange + Act + Assert: v2 (T-110) still carries every aspect; the current version is 3 since T-111 (image assets)
    expect(makeProject().schemaVersion).toBe(3);
    expect(validateProjectV1({ ...makeProject(), schemaVersion: 2 }).ok).toBe(false);
    expect(validateProjectV1({ ...makeProject(), schemaVersion: 4 }).ok).toBe(false);
  });
});
