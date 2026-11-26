// Public shape of the job runner (job-runner.ts implements it).
import type { JobId, JobKind, Result } from '@shared/ipc-contract';

/** One ffmpeg process of a multi-step job (export: audio, one per video segment, mux). `weight` shares the job's progress bar between steps. */
export interface JobStep {
  args: string[];
  durationUs: number; // what this process's `-progress out_time_us` counts up to
  weight: number;
  timeoutMs?: number; // default defaultJobTimeoutMs(durationUs), per process
  /** After this step exited 0, ffprobe counts the video frames of `path`; another number ends the job (`segment-frame-count`). Nothing is padded. */
  verifyFrames?: { path: string; frames: number };
}

export interface JobSpec {
  kind: JobKind;
  assetId?: string;
  bin: 'ffmpeg' | 'ffprobe';
  args: string[]; // must be [] when `steps` is set
  /** Processes run one after the other inside this one job (one jobId, one `job:done`, `onSettled` once); `bin` must be 'ffmpeg' and the list not empty. */
  steps?: JobStep[];
  durationUs: number;
  timeoutMs?: number; // default defaultJobTimeoutMs(durationUs)
  partPath?: string; // ffmpeg writes here; renamed to outputPath on success, deleted on failure/cancel
  outputPath?: string;
  tempPaths?: string[]; // always deleted when the job ends
  /** The `-fs` ceiling given to ffmpeg for `path`: a run that stopped AT the ceiling was truncated, so it fails (audit S-03). */
  outputCap?: { path: string; bytes: number };
  /** Free bytes the cache volume must have when the job STARTS (asked again then, not only at enqueue); less => `DISK_FULL`, nothing spawned. */
  needsFreeBytes?: number;
  onSuccess?: () => Promise<{ outputPath?: string }>;
  onSettled?: () => void; // runs once when the job ends for any reason (release locks)
}
export interface JobRunner {
  /** Throws JobQueueFullError when too many jobs wait, JobRunnerClosedError after cancelAll(), and Error when the args break the spawn policy. */
  enqueue(s: JobSpec): JobId;
  cancel(id: JobId): Result<Record<string, never>>;
  list(): { jobId: JobId; kind: JobKind; assetId?: string; ratio: number }[];
  cancelAll(): Promise<void>;
}
