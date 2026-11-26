// Shared set-up of the export flow tests: a fake window.api and the REAL project store.
import { ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { createExportFlow } from '../../../src/renderer/features/export/export-flow';
import type { ExportFlowDeps } from '../../../src/renderer/features/export/export-flow';
import { createExportUi } from '../../../src/renderer/features/export/export-ui-store';
import { createProjectStore } from '../../../src/renderer/state/project-store';
import { makeProject } from '../../support/project-builder';

export type Reply = Result<unknown> | ((req: unknown) => Result<unknown>);
export function setup(replies: Record<string, Reply> = {}, over: Partial<ExportFlowDeps> = {}) {
  const store = createProjectStore();
  store.load(makeProject(), '/work/p.beto.json');
  const ui = createExportUi();
  const calls: { channel: string; req: Record<string, unknown> }[] = [];
  const deps: ExportFlowDeps = {
    invoke: (async (channel: string, req: Record<string, unknown>) => {
      calls.push({ channel, req });
      const reply = replies[channel];
      return typeof reply === 'function' ? reply(req) : (reply ?? ok({}));
    }) as ExportFlowDeps['invoke'],
    getProject: () => store.getState().project,
    apply: (cmd) => store.apply(cmd),
    collectRasters: async () => [],
    ui,
    ...over,
  };
  return { flow: createExportFlow(deps), store, ui, calls };
}
export const saved = (path: string | null): Result<unknown> => ok({ path });
export const base = { jobId: 'job-1', kind: 'export' as const };
export const done = { name: 'job:done' as const, payload: { ...base, result: { outputPath: '/out/a.mp4' } } };
