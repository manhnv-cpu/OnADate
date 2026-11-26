// "What the last export used" as an undoable edit, like every other change of the project (the export dialog starts from it next time).
import type { Draft } from 'immer';
import type { LastExport, ProjectV1 } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';

export function setLastExportCommand(l: LastExport): EditCommand {
  return {
    label: 'set last export',
    run(d: Draft<ProjectV1>): void {
      d.lastExport = { presetId: l.presetId, quality: l.quality, burnSubtitles: l.burnSubtitles };
    },
  };
}
