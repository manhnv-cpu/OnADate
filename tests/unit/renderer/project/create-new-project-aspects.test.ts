import { describe, expect, it } from 'vitest';
import { createNewProject } from '../../../../src/renderer/features/project/create-new-project';
import { PROJECT_ASPECTS } from '../../../../src/shared/project/project-aspects';
import type { ProjectAspect } from '../../../../src/shared/project/project-aspects';
import { validateProjectV1 } from '../../../../src/shared/project/project-schema';

describe('createNewProject aspects', () => {
  it('test_createNewProject_each_aspect_gets_its_table_size', () => {
    for (const aspect of Object.keys(PROJECT_ASPECTS) as ProjectAspect[]) {
      for (const fps of [30, 60] as const) {
        // Arrange + Act
        const p = createNewProject({ name: 'A', aspect, fps });
        // Assert: size from the table, and the document is valid for the schema
        expect(p.settings).toEqual({ aspect, ...PROJECT_ASPECTS[aspect], fps, sampleRate: 48000 });
        expect(validateProjectV1(JSON.parse(JSON.stringify(p))).ok, `${aspect} ${fps}`).toBe(true);
      }
    }
  });

  it('test_createNewProject_4x3_is_1440x1080', () => {
    // Arrange + Act
    const p = createNewProject({ name: 'Quad', aspect: '4:3', fps: 30 });
    // Assert
    expect(p.settings).toMatchObject({ aspect: '4:3', width: 1440, height: 1080 });
  });
});
