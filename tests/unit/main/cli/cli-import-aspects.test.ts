// Forward guard for `beto-cli import --aspect` (review M3): every aspect the project schema lists must create a valid project of exactly that
// aspect. createNewProject lives in the renderer folder and only knows the aspects it was written for; when a schema change adds one
// (T-110: 4:3, 1:1, 4:5) without updating it, this test goes red instead of the CLI silently writing a wrong project.
import { describe, expect, it } from 'vitest';
import { createNewProject } from '../../../../src/renderer/features/project/create-new-project';
import { settingsAspects } from '../../../../src/main/cli/cli-capabilities';
import { parseAspect } from '../../../../src/main/cli/cli-import';
import { validateProjectDocument } from '../../../../src/main/cli/cli-validate';

describe('cliImport aspects', () => {
  it('test_cliImport_every_schema_aspect_round_trips_through_createNewProject_and_validates', () => {
    // Arrange
    const aspects = settingsAspects();
    expect(aspects.length).toBeGreaterThan(0);
    for (const name of aspects) {
      // Act
      const aspect = parseAspect(name);
      if (aspect === null) throw new Error(`parseAspect refused ${name}`);
      const project = createNewProject({ name: 'guard', aspect, fps: 30 });
      // Assert: same aspect back, a size that matches it, and the CLI validator (schema + constraints) accepts the document
      expect(project.settings.aspect, name).toBe(name);
      const [w, h] = name.split(':').map(Number);
      expect(project.settings.width * (h ?? 0), name).toBe(project.settings.height * (w ?? 0));
      expect(validateProjectDocument(JSON.parse(JSON.stringify(project))), name).toMatchObject({ ok: true, errors: [] });
    }
  });

  it('test_cliImport_unknown_aspect_is_refused_by_parseAspect', () => {
    // Act + Assert
    expect(parseAspect('2:1')).toBeNull();
    expect(parseAspect('')).toBeNull();
  });
});
