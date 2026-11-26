// ffprobe a user file. The file is untrusted: only ffprobe reads it, with the demuxer whitelist (S-05) and a wall-clock
// limit (S-04). Errors carry a code + fixed message + details.reason; ffprobe's stderr stays in main (redacted tail in the log).
import { fail } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS, assertAbsoluteInputPath, buildInputArgs, redactFfmpegStderrTail } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import { log } from '../logging/logger';
import { parseProbeJson } from './probe-parser';
import type { ProbedMedia } from './probe-parser';

export { parseProbeJson };
const MAX_JSON_BYTES = 4 * 1024 * 1024;

/** `path` must be a canonical path the path guard allowed. */
export async function probeFile(path: string): Promise<Result<ProbedMedia>> {
  try {
    assertAbsoluteInputPath(path);
  } catch {
    return fail('MEDIA_NOT_FOUND', 'The file could not be found', { reason: 'no-such-file' });
  }
  const bins = resolveFfmpegPaths();
  if (!bins.ok) return bins;
  const args = [...buildInputArgs(path), '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams'];
  const outcome = await runProcess({ bin: 'ffprobe', binPath: bins.data.ffprobe, args, timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: MAX_JSON_BYTES }).done;
  switch (outcome.kind) {
    case 'ok':
      try {
        return parseProbeJson(JSON.parse(outcome.stdout));
      } catch {
        return fail('MEDIA_PROBE_FAILED', 'This file could not be read as media', { reason: 'invalid-data' });
      }
    case 'timeout':
    case 'stalled':
      log.warn('ffprobe exceeded its time limit');
      return fail('MEDIA_PROBE_FAILED', 'Reading this file took too long', { reason: 'timeout' });
    case 'cancelled':
      return fail('MEDIA_PROBE_FAILED', 'Reading this file was cancelled', { reason: 'unknown' });
    case 'spawn-error':
      return fail('FFMPEG_NOT_FOUND', 'The bundled ffprobe is missing or not executable');
    case 'signal':
      log.error('ffprobe was terminated by a signal', { signal: outcome.signal, stderrTail: redactFfmpegStderrTail(outcome.tail) });
      return fail('MEDIA_PROBE_FAILED', 'This file could not be read as media', { reason: 'unknown' });
    case 'exit': {
      log.warn('ffprobe exited with a non-zero code', { exitCode: outcome.code, reason: outcome.reason, stderrTail: redactFfmpegStderrTail(outcome.tail) });
      const details = { reason: outcome.reason };
      if (outcome.reason === 'format-not-whitelisted') return fail('MEDIA_UNSUPPORTED', 'This file format is not supported', details);
      if (outcome.reason === 'no-such-file' || outcome.reason === 'permission-denied') return fail('MEDIA_NOT_FOUND', 'The file could not be opened', details);
      return fail('MEDIA_PROBE_FAILED', 'This file could not be read as media', details);
    }
  }
}
