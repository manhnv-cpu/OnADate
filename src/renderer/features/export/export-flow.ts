// What the export dialog's buttons do. Dependencies are injected (like relink/relink-flow.ts) so the flow is tested with a fake
// window.api and the real project store; export-actions.ts wires the real ones.
//   open -> choices -> "Xuất" -> save dialog -> export:start (-> "replace it?" when the file exists) -> job events -> done / failed / cancelled.
// The project changes only when a job finishes (`lastExport`, one undo step); a failed or cancelled export leaves it untouched (AC-033).
import type { AppError, ExportRequest, Result, WindowApi } from '@shared/ipc-contract';
import type { LastExport, ProjectV1 } from '@shared/project/project-types';
import type { EditCommand } from '../../state/project-store';
import { setLastExportCommand } from './export-commands';
import { IDLE_RUN, initialSettings, reduceExportRun, suggestedFileName } from './export-model';
import type { ExportJobEvent, ExportRun } from './export-model';
import type { ExportUi } from './export-ui-store';

export interface ExportFlowDeps {
  invoke: WindowApi['invoke'];
  getProject(): ProjectV1 | null;
  apply(cmd: EditCommand): Result<void>;
  collectRasters(project: ProjectV1, presetId: ExportRequest['presetId'], burnSubtitles: boolean): Promise<ExportRequest['rasters']>;
  ui: Pick<ExportUi, 'get' | 'set'>;
}

/** A rejection before main answered (the bridge, the raster step): a code only, never the message (it can hold a path). */
const INTERNAL_FAILURE: AppError = { code: 'INTERNAL', message: 'The export could not be started', retryable: false };
const failedRun = (e: AppError): ExportRun => ({ ...IDLE_RUN, phase: 'failed', error: e.code, reason: typeof e.details?.['reason'] === 'string' ? e.details['reason'] : null });
/** L4: the raster step throws code-shaped messages ("RASTER_NO_2D_CONTEXT"); those are kept, any other text becomes the stage's code. */
const startFailureReason = (err: unknown, stage: 'raster' | 'start'): string =>
  err instanceof Error && /^RASTER_[A-Z0-9_]+$/.test(err.message) ? err.message : stage === 'raster' ? 'raster-failed' : 'start-failed';
type Rasters = ExportRequest['rasters'];

export function createExportFlow(d: ExportFlowDeps) {
  const { ui } = d;
  // job:* events can arrive before export:start has answered with the jobId (a process that fails at once): keep them, replay after.
  let early: ExportJobEvent[] = [];
  // L5: rasters drawn for a start that main answered "file exists"; a confirmed overwrite of the same project + settings reuses them.
  let drawn: { project: ProjectV1; key: string; rasters: Rasters } | null = null;

  function open(): void {
    const project = d.getProject();
    if (project === null) return;
    const running = ui.get().run.phase === 'running';
    ui.set(running ? { open: true } : { open: true, settings: initialSettings(project), run: IDLE_RUN, confirmOverwrite: null });
  }
  const close = (): void => {
    drawn = null;
    ui.set({ open: false, confirmOverwrite: null });
  };

  async function rastersFor(project: ProjectV1, settings: LastExport, overwrite: boolean): Promise<Rasters> {
    const key = `${settings.presetId}|${settings.burnSubtitles}`;
    const reuse = overwrite && drawn !== null && drawn.project === project && drawn.key === key ? drawn.rasters : null;
    drawn = null;
    const rasters = reuse ?? (await d.collectRasters(project, settings.presetId, settings.burnSubtitles));
    drawn = { project, key, rasters };
    return rasters;
  }

  async function begin(outputPath: string, overwrite: boolean): Promise<void> {
    const project = d.getProject();
    if (project === null) return;
    const settings = { ...ui.get().settings };
    ui.set({ starting: true, confirmOverwrite: null, run: IDLE_RUN });
    early = [];
    try {
      let started: Result<{ jobId: string }>;
      let stage: 'raster' | 'start' = 'raster';
      try {
        const rasters = await rastersFor(project, settings, overwrite);
        stage = 'start';
        started = await d.invoke('export:start', { project, ...settings, outputPath, overwrite, rasters });
      } catch (err) {
        drawn = null;
        const reason = startFailureReason(err, stage);
        // eslint-disable-next-line no-console -- review L1: the code only (never the message, which can hold a path), so support has something
        console.warn(`[export] start failed: ${INTERNAL_FAILURE.code} ${reason}`);
        // L-1: without this the click did nothing visible and the rejection went unhandled
        return ui.set({ run: { ...failedRun(INTERNAL_FAILURE), reason } });
      }
      if (!started.ok) {
        const { code, details } = started.error;
        if (code === 'EXPORT_OUTPUT_EXISTS' && details?.['reason'] === 'exists') return ui.set({ confirmOverwrite: outputPath });
        drawn = null;
        ui.set({ run: failedRun(started.error) });
        return;
      }
      drawn = null;
      const run: ExportRun = { ...IDLE_RUN, phase: 'running', jobId: started.data.jobId, outputPath, projectId: project.id };
      ui.set({ run, startedWith: settings });
      for (const e of early) onEvent(e);
    } finally {
      early = [];
      ui.set({ starting: false });
    }
  }

  /** "Xuất": the user picks the file name, then the export starts. Cancelling the save dialog changes nothing. */
  async function start(): Promise<void> {
    const project = d.getProject();
    if (project === null || ui.get().starting || ui.get().run.phase === 'running') return;
    const picked = await d.invoke('dialog:saveExport', { suggestedName: suggestedFileName(project), ext: 'mp4' });
    if (!picked.ok) return ui.set({ run: failedRun(picked.error) });
    if (picked.data.path === null) return;
    await begin(picked.data.path, false);
  }

  async function confirmOverwrite(): Promise<void> {
    const path = ui.get().confirmOverwrite;
    if (path !== null) await begin(path, true);
  }
  const declineOverwrite = (): void => {
    drawn = null;
    ui.set({ confirmOverwrite: null });
  };

  async function cancel(): Promise<void> {
    const { run } = ui.get();
    if (run.phase === 'running' && run.jobId !== null) await d.invoke('job:cancel', { jobId: run.jobId });
  }

  function onEvent(e: ExportJobEvent): void {
    const before = ui.get().run;
    if (ui.get().starting && before.jobId === null) {
      early.push(e);
      return;
    }
    const next = reduceExportRun(before, e);
    if (next === before) return;
    ui.set({ run: next });
    const used = ui.get().startedWith;
    if (before.phase === 'running' && next.phase === 'done' && used !== null && d.getProject()?.id === before.projectId) d.apply(setLastExportCommand(used));
  }

  return { open, close, start, confirmOverwrite, declineOverwrite, cancel, onEvent };
}
export type ExportFlow = ReturnType<typeof createExportFlow>;
