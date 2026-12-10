// What the subtitle buttons do. Dependencies are injected (like export/export-flow.ts) so the flow is unit tested with a fake window.api
// and the real project store; subtitle-actions.ts wires the real ones.
//   Import SRT: open-subtitle dialog (read grant) -> subtitle:importSrt -> ONE edit command (one Cmd+Z) -> select the track so the inspector
//   shows the result. Export SRT: the track's cues in time order -> save dialog (write grant) -> subtitle:exportSrt (not an edit).
// One import or export at a time: a click while one runs is ignored (UI review M6), so a second dialog never opens. The target track is
// selected first, so the inspector shows "Đang nhập…" / "Đang xuất…" and then the result, scoped to that track (H1).
// A rejection before main answered (the bridge) shows the generic message: a code only, never its text (it can hold a path).
import type { WindowApi } from '@shared/ipc-contract';
import type { Result } from '@shared/ipc-contract';
import type { ProjectV1, SubtitleCue, Track } from '@shared/project/project-types';
import type { EditCommand, ProjectState, Selection } from '../../state/project-store';
import { suggestedFileName } from '../export/export-model';
import { addCueCommand, importCuesCommand } from './subtitle-commands';
import { exportDoneNotice, exportTooManyNotice, failureNotice, importDoneNotice, MAX_EXPORT_CUES, rejectedNotice } from './subtitle-messages';
import type { SubtitleNotice, SubtitleOperation } from './subtitle-messages';
import type { SubtitleUiState } from './subtitle-ui-store';

export { MAX_EXPORT_CUES } from './subtitle-messages';

export interface SubtitleFlowDeps {
  invoke: WindowApi['invoke'];
  getState(): Pick<ProjectState, 'project' | 'selection'>;
  apply(cmd: EditCommand): Result<void>;
  select(s: Selection | null): void;
  playheadUs(): number;
  ui: { get(): Pick<SubtitleUiState, 'busy'>; set(patch: Partial<SubtitleUiState>): void };
  /** A short message outside the subtitle panel (locale key), for "there is no subtitle track". */
  toast(key: string): void;
}

/** The subtitle track an action works on: the selected one, the track of the selected cue, else the first (lowest `order`). */
export function targetSubtitleTrack(p: ProjectV1, selection: Selection | null): Track | undefined {
  const subtitleTracks = p.tracks.filter((t) => t.kind === 'subtitle').sort((a, b) => a.order - b.order);
  const wanted = selection?.kind === 'track' ? selection.id : selection?.kind === 'subtitleCue' ? p.subtitleCues.find((c) => c.id === selection.id)?.trackId : undefined;
  return subtitleTracks.find((t) => t.id === wanted) ?? subtitleTracks[0];
}

const GENERIC: SubtitleNotice = { kind: 'error', key: 'subtitles.error.generic' };

export function createSubtitleFlow(d: SubtitleFlowDeps) {
  /** project + target track, or a toast and null. */
  function target(): { project: ProjectV1; track: Track } | null {
    const { project, selection } = d.getState();
    if (project === null) return null;
    const track = targetSubtitleTrack(project, selection);
    if (track === undefined) {
      d.toast('subtitles.notice.noTrack');
      return null;
    }
    return { project, track };
  }

  /** Runs `work` on the target track unless an import/export is already running; `show` puts a notice on that track. */
  async function exclusive(op: SubtitleOperation, work: (t: { project: ProjectV1; track: Track }, show: (n: SubtitleNotice) => void) => Promise<void>): Promise<void> {
    if (d.ui.get().busy !== null) return;
    const t = target();
    if (t === null) return;
    const show = (notice: SubtitleNotice): void => {
      d.select({ kind: 'track', id: t.track.id }); // the inspector shows the notice for the selected subtitle track
      d.ui.set({ notice: { ...notice, scope: { projectId: t.project.id, trackId: t.track.id }, source: 'io' } });
    };
    d.select({ kind: 'track', id: t.track.id });
    d.ui.set({ busy: op });
    try {
      await work(t, show);
    } catch {
      show(GENERIC);
    } finally {
      d.ui.set({ busy: null });
    }
  }

  const importSrt = (): Promise<void> =>
    exclusive('import', async (t, show) => {
      const picked = await d.invoke('dialog:openSubtitle', {});
      if (!picked.ok) return show(failureNotice(picked.error, 'import'));
      if (picked.data.path === null) return; // cancelled
      const read = await d.invoke('subtitle:importSrt', { path: picked.data.path });
      if (!read.ok) return show(failureNotice(read.error, 'import'));
      const applied = d.apply(importCuesCommand(t.track.id, read.data.cues));
      if (!applied.ok) return show(rejectedNotice(applied.error));
      show(importDoneNotice(read.data.cues.length, read.data.warnings));
    });

  const exportSrt = (): Promise<void> =>
    exclusive('export', async (t, show) => {
      const cues: SubtitleCue[] = t.project.subtitleCues.filter((c) => c.trackId === t.track.id).sort((a, b) => a.startUs - b.startUs);
      if (cues.length === 0) return show({ kind: 'error', key: 'subtitles.export.empty' });
      if (cues.length > MAX_EXPORT_CUES) return show(exportTooManyNotice(cues.length));
      const picked = await d.invoke('dialog:saveExport', { suggestedName: suggestedFileName(t.project), ext: 'srt' });
      if (!picked.ok) return show(failureNotice(picked.error, 'export'));
      if (picked.data.path === null) return;
      const written = await d.invoke('subtitle:exportSrt', { path: picked.data.path, cues });
      show(written.ok ? exportDoneNotice(cues.length) : failureNotice(written.error, 'export'));
    });

  /** One new cue (2 s) at the playhead on the target track; it becomes the selection. Returns its id (the list focuses it), or null. */
  function addCue(defaultText: string): string | null {
    const t = target();
    if (t === null) return null;
    const applied = d.apply(addCueCommand(t.track.id, d.playheadUs(), defaultText));
    if (!applied.ok) {
      d.ui.set({ notice: { ...rejectedNotice(applied.error), scope: { projectId: t.project.id, trackId: t.track.id }, source: 'edit' } });
      return null;
    }
    const added = d.getState().project?.subtitleCues.at(-1);
    if (!added) return null;
    d.select({ kind: 'subtitleCue', id: added.id });
    return added.id;
  }

  return { importSrt, exportSrt, addCue };
}
export type SubtitleFlow = ReturnType<typeof createSubtitleFlow>;
