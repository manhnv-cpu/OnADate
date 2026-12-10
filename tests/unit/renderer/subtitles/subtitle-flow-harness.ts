// Shared setup of the subtitle-flow tests: a fake window.api that answers by channel name, and the real project store.
import type { AppError, ErrorCode, Result, WindowApi } from '@shared/ipc-contract';
import type { ProjectV1, SubtitleCue } from '@shared/project/project-types';
import { createSubtitleFlow } from '../../../../src/renderer/features/subtitles/subtitle-flow';
import type { SubtitleNotice } from '../../../../src/renderer/features/subtitles/subtitle-messages';
import { createProjectStore } from '../../../../src/renderer/state/project-store';
import { makeProject, makeTrack } from '../../../support/project-builder';

export const failure = (code: ErrorCode, reason?: string): Result<never> => ({ ok: false, error: { code, message: 'x', retryable: false, ...(reason ? { details: { reason } } : {}) } satisfies AppError });
export const cuesFor = (n: number): SubtitleCue[] => Array.from({ length: n }, (_, k) => ({ id: `m${k}`, trackId: '', startUs: k * 2_000_000, endUs: k * 2_000_000 + 1_500_000, text: `cue ${k}` }));

export type Reply = Record<string, Result<unknown> | (() => Result<unknown> | Promise<Result<unknown>>)>;
export function setup(o: { project?: ProjectV1; reply?: Reply; selection?: { kind: 'track' | 'subtitleCue'; id: string } } = {}) {
  const sub1 = makeTrack('subtitle', { order: 1, name: 'S1' });
  const sub0 = makeTrack('subtitle', { order: 0, name: 'S0' });
  const project = o.project ?? makeProject({ name: 'My: video', tracks: [sub1, sub0, makeTrack('text', { order: 2 })] });
  const store = createProjectStore();
  store.load(project, null);
  if (o.selection) store.select(o.selection);
  const calls: [string, unknown][] = [];
  const reply: Reply = { 'dialog:openSubtitle': { ok: true, data: { path: '/tmp/a.srt' } }, 'dialog:saveExport': { ok: true, data: { path: '/tmp/out.srt' } }, 'subtitle:exportSrt': { ok: true, data: {} }, ...o.reply };
  const fakeInvoke = async (channel: string, req: unknown): Promise<unknown> => {
    calls.push([channel, req]);
    const r = reply[channel];
    if (r === undefined) throw new Error(`unexpected ${channel}`);
    return typeof r === 'function' ? r() : r;
  };
  const invoke = fakeInvoke as WindowApi['invoke']; // the fake answers by channel name; the typed overloads are the real bridge's job
  /** Notices without their scope/source (most tests check the message); `scoped` keeps them whole; `busy` lists every busy change. */
  const notices: (SubtitleNotice | null)[] = [];
  const scoped: (SubtitleNotice | null)[] = [];
  const busy: (string | null)[] = [];
  let ui: { notice: SubtitleNotice | null; busy: 'import' | 'export' | null } = { notice: null, busy: null };
  const toasts: string[] = [];
  const flow = createSubtitleFlow({
    invoke,
    getState: () => store.getState(),
    apply: (cmd) => store.apply(cmd),
    select: (s) => store.select(s),
    playheadUs: () => 5_000_000,
    ui: {
      get: () => ui,
      set: (patch) => {
        ui = { ...ui, ...patch };
        if (patch.notice !== undefined) {
          scoped.push(patch.notice);
          if (patch.notice === null) notices.push(null);
          else {
            const { scope: _scope, source: _source, ...message } = patch.notice;
            notices.push(message);
          }
        }
        if (patch.busy !== undefined) busy.push(patch.busy);
      },
    },
    toast: (key) => void toasts.push(key),
  });
  return { flow, store, calls, notices, scoped, busy, toasts, sub0, sub1, project };
}
export const imported = (n: number, warnings: { line: number; reason: string }[] = []): Reply => ({ 'subtitle:importSrt': { ok: true, data: { cues: cuesFor(n), warnings } } });

