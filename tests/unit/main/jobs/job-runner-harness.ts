// Shared setup of the job-runner unit tests: fake ffmpeg/ffprobe shims, a throwaway work dir, an event/log recorder.
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ok } from '@shared/app-error';
import type { AppError, IpcEvents } from '@shared/ipc-contract';
import { createJobRunner } from '../../../../src/main/jobs/job-runner';
import type { JobRunner, JobRunnerDeps, JobSpec } from '../../../../src/main/jobs/job-runner';
import { makeFakeBin } from './fake-bin';
import type { FakeBin } from './fake-bin';

export type RunnerEvent = { name: 'progress' | 'done' | 'failed'; at: number; payload: IpcEvents['job:progress'] | IpcEvents['job:done'] | IpcEvents['job:failed'] };

export interface RunnerHarness {
  bin: FakeBin;
  work: string;
  events: RunnerEvent[];
  logs: { level: string; msg: string; meta?: Record<string, unknown> }[];
  makeRunner(extra?: Partial<JobRunnerDeps>): JobRunner;
  failedOf(id: string): { error: AppError } | undefined;
  settled(id: string): Promise<void>;
  cleanup(): void;
}

export function createRunnerHarness(): RunnerHarness {
  const bin = makeFakeBin();
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'beto-jobs-')));
  const events: RunnerEvent[] = [];
  const logs: RunnerHarness['logs'] = [];
  const at = (level: string) => (msg: string, meta?: Record<string, unknown>): void => void logs.push({ level, msg, meta });
  return {
    bin,
    work,
    events,
    logs,
    makeRunner: (extra = {}) =>
      createJobRunner({
        resolvePaths: () => ok({ ffmpeg: bin.ffmpeg, ffprobe: bin.ffprobe }),
        emit: (e, payload) => void events.push({ name: e === 'job:progress' ? 'progress' : e === 'job:done' ? 'done' : 'failed', at: Date.now(), payload } as RunnerEvent),
        log: { info: at('info'), warn: at('warn'), error: at('error') },
        ...extra,
      }),
    failedOf: (id) => events.find((e) => e.name === 'failed' && (e.payload as { jobId: string }).jobId === id)?.payload as { error: AppError } | undefined,
    settled: (id) =>
      new Promise((resolve) => {
        const timer = setInterval(() => {
          if (events.some((e) => e.name !== 'progress' && (e.payload as { jobId: string }).jobId === id)) {
            clearInterval(timer);
            resolve();
          }
        }, 10);
      }),
    cleanup: () => {
      bin.cleanup();
      rmSync(work, { recursive: true, force: true });
    },
  };
}

export const spec = (over: Partial<JobSpec> & { args: string[] }): JobSpec => ({ kind: 'proxy', bin: 'ffmpeg', durationUs: 10_000_000, ...over });

export const isAlive = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
