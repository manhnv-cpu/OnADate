// The preset/aspect rule for beto-cli `render` (phase 02 calls it before it starts an export). The rule itself is the shared presetMatchesAspect; the
// reason string `preset-aspect` is the one `export:start` returns (VALIDATION_ERROR details.reason), so an agent sees the same word in both.
import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS } from '@shared/export-presets';
import { PROJECT_ASPECT_LIST } from '@shared/project/project-aspects';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import { makeProject } from '../../../support/project-builder';
import { checkPresetForProject } from '../../../../src/main/cli/cli-preset-check';

const projectOf = (aspect: (typeof PROJECT_ASPECT_LIST)[number]) => makeProject({ schemaVersion: CURRENT_SCHEMA_VERSION, settings: { aspect, ...PROJECT_ASPECTS[aspect], fps: 30, sampleRate: 48000 } });

describe('cliPresetCheck', () => {
  it('test_cliPresetCheck_every_preset_is_accepted_for_its_own_aspect_and_refused_for_every_other', () => {
    for (const preset of Object.values(EXPORT_PRESETS)) {
      for (const aspect of PROJECT_ASPECT_LIST) {
        // Act
        const r = checkPresetForProject(projectOf(aspect), preset.id);
        // Assert
        if (aspect === preset.aspect) expect(r, `${preset.id} on ${aspect}`).toBeNull();
        else expect(r, `${preset.id} on ${aspect}`).toMatchObject({ code: 'preset-aspect', entityId: null, path: '/settings/aspect' });
      }
    }
  });

  it('test_cliPresetCheck_unknown_preset_id_reports_PRESET_UNKNOWN', () => {
    // Act + Assert
    expect(checkPresetForProject(projectOf('16:9'), '4k-8x3')).toMatchObject({ code: 'PRESET_UNKNOWN', path: '/' });
  });

  it('test_cliPresetCheck_every_aspect_has_at_least_one_preset', () => {
    // Assert: an aspect with no preset could be created by the CLI but never rendered
    for (const aspect of PROJECT_ASPECT_LIST) expect(Object.values(EXPORT_PRESETS).some((p) => p.aspect === aspect), aspect).toBe(true);
  });

  it('test_cliPresetCheck_prototype_keys_are_not_preset_ids', () => {
    // Act + Assert: `constructor` and `__proto__` exist on every object but are not presets
    for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) expect(checkPresetForProject(projectOf('16:9'), id), id).toMatchObject({ code: 'PRESET_UNKNOWN' });
  });
});
