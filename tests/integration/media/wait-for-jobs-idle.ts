// Waits until the job runner lists no jobs. Clock and sleep are injectable so the wait is testable without real minutes.
import type { JobKind } from '@shared/ipc-contract';

export interface ListedJob {
  kind: JobKind;
  ratio: number;
}

export interface IdleClock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

export const realIdleClock: IdleClock = { now: () => Date.now(), sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)) };

const POLL_MS = 50;
/** A gap this long between two polls (50 ms apart) is a host suspend, not a slow test: the wall clock and every timer jumped. */
export const SUSPEND_GAP_MS = 5_000;

/** Kinds and progress only: messages carry no file paths. */
function describeJobs(jobs: readonly ListedJob[]): string {
  return jobs.map((j) => `${j.kind} ${Math.round(j.ratio * 100)}%`).join(', ');
}

export async function waitForJobsIdle(list: () => readonly ListedJob[], timeoutMs: number, clock: IdleClock = realIdleClock): Promise<void> {
  let lastPoll = clock.now();
  let deadline = lastPoll + timeoutMs;
  for (;;) {
    const jobs = list();
    if (jobs.length === 0) return;
    const now = clock.now();
    if (now - lastPoll > SUSPEND_GAP_MS) deadline += now - lastPoll; // sleep time is not budget
    lastPoll = now;
    if (now > deadline) throw new Error(`jobs did not finish in time: ${describeJobs(jobs)}`);
    await clock.sleep(POLL_MS);
  }
}
