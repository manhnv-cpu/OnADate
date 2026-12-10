// T-065 guard: after the job's last step the audio pass file (`audio.m4a`, still in the temp dir: the runner deletes it after onSuccess) must
// start at ~0 and be ~as long as the timeline, or the export fails and nothing is published. A sound that is early or short (FFmpeg dropping
// the leading gap, a filter regression) would otherwise be muxed silently into a file whose picture and sound disagree. Tolerance: 1 frame of
// the project plus the AAC encoder priming (1024 samples at 48 kHz = 21.3 ms). Fail closed: an unreadable probe is a refusal, not a pass; it has its
// own reason (`audio-probe-failed`) so a missing ffprobe is not reported as an offset.
import type { ExportPass } from '@shared/export-compiler/export-compiler-types';
import { resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS, buildInputArgs } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import { log } from '../logging/logger';
import { JobResultError, appError } from '../jobs/job-errors';

export interface AudioPassFacts {
  startUs: number;
  durationUs: number;
}
export type ProbeAudioPass = (path: string) => Promise<AudioPassFacts | null>;

const AAC_PRIMING_US = 21_334; // 1024 samples / 48 kHz
const PROBE_ARGS = ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=start_time,duration', '-of', 'json'];
const MAX_PROBE_BYTES = 4096;

const seconds = (v: unknown): number | null => {
  const n = typeof v === 'string' && /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? Math.round(n * 1_000_000) : null;
};

/** ffprobe of the audio stream of `path`; null when it cannot be run or prints no usable start and duration. */
export const probeAudioPass: ProbeAudioPass = async (path) => {
  const bins = resolveFfmpegPaths();
  if (!bins.ok) return null;
  const outcome = await runProcess({ bin: 'ffprobe', binPath: bins.data.ffprobe, args: [...buildInputArgs(path), ...PROBE_ARGS], timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: MAX_PROBE_BYTES }).done;
  if (outcome.kind !== 'ok') return null;
  try {
    const stream = (JSON.parse(outcome.stdout) as { streams?: { start_time?: unknown; duration?: unknown }[] }).streams?.[0];
    const startUs = seconds(stream?.start_time);
    const durationUs = seconds(stream?.duration);
    return startUs === null || durationUs === null ? null : { startUs, durationUs };
  } catch {
    return null;
  }
};

/** Resolves when there is no audio pass or its file is on the timeline; throws the typed error the export ends with otherwise. `jobId` only goes to the log line. */
export async function guardAudioPass(audio: ExportPass | null, o: { frameUs: number; probe?: ProbeAudioPass; jobId?: string }): Promise<void> {
  if (audio === null) return;
  const facts = await (o.probe ?? probeAudioPass)(audio.outputPath);
  const tolerance = o.frameUs + AAC_PRIMING_US;
  const onTime = facts !== null && Math.abs(facts.startUs) <= tolerance && Math.abs(facts.durationUs - audio.durationUs) <= tolerance;
  if (onTime) return;
  // Numbers and the job id only: what ffprobe read and what the plan said. The renderer gets a fixed text and reason, no number, no path.
  const ids = o.jobId === undefined ? {} : { jobId: o.jobId };
  if (facts === null) log.error('export audio pass could not be probed', { ...ids, expectedUs: audio.durationUs });
  else log.error('export audio pass is not on the timeline', { ...ids, expectedUs: audio.durationUs, startUs: facts.startUs, durationUs: facts.durationUs });
  throw new JobResultError(appError('FFMPEG_EXIT_NONZERO', 'ffmpeg could not process this media', facts === null ? 'audio-probe-failed' : 'audio-offset'));
}
