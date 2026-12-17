// beto-cli `render` (phase 02) checks the preset against the project before it starts an export. The rule is the shared presetMatchesAspect, and the
// reason `preset-aspect` is the word export:start returns in VALIDATION_ERROR details.reason (export-service.ts, compile-export.ts), so an agent sees
// the same code from the app and from the CLI. createExportService and compileExport still refuse it a second time; this is the early, cheap answer.
import { EXPORT_PRESETS, presetMatchesAspect } from '@shared/export-presets';
import type { ExportPreset } from '@shared/export-presets';
import type { ProjectV1 } from '@shared/project/project-types';
import type { CliError } from './cli-validate';

const isPresetId = (id: string): id is ExportPreset['id'] => Object.hasOwn(EXPORT_PRESETS, id);

export function checkPresetForProject(project: ProjectV1, presetId: string): CliError | null {
  if (!isPresetId(presetId)) return { code: 'PRESET_UNKNOWN', entityId: null, path: '/', message: 'The export preset is not one of the presets this build lists' };
  if (!presetMatchesAspect(presetId, project.settings.aspect)) {
    return { code: 'preset-aspect', entityId: null, path: '/settings/aspect', message: 'The preset does not match the project aspect' };
  }
  return null;
}
