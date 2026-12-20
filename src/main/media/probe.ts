// ffprobe a user file. The file is untrusted: only ffprobe reads it, with the demuxer whitelist (S-05) and a wall-clock
// limit (S-04). Errors carry a code + fixed message + details.reason; ffprobe's stderr stays in main (redacted tail in the log).
// Pictures (T-111): size cap and header check (image-file-check.ts) before any process; then image2 with `-pattern_type none` (a name holding
// `%d` would otherwise read OTHER files, past the path guard) and `-max_pixels` (decoder allocation cap).
import { fail } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { resolveFfmpegPaths } from '../ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS, assertAbsoluteInputPath, buildInputArgs, redactFfmpegStderrTail } from '../ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../ffmpeg/run-process';
import { log } from '../logging/logger';
import { checkImageFile } from './image-file-check';
import { IMAGE_MAX_PIXELS, imageCodecOf, isUnsupportedImage } from './image-probe';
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
  if (isUnsupportedImage(path)) return fail('MEDIA_UNSUPPORTED', 'HEIC pictures are not supported, export them as JPEG first', { reason: 'heic-not-supported' });
  const codec = imageCodecOf(path);
  if (codec) {
    const checked = await checkImageFile(path, codec);
    if (!checked.ok) return checked;
  }
  const bins = resolveFfmpegPaths();
  if (!bins.ok) return bins;
  const input = codec ? ['-max_pixels', String(IMAGE_MAX_PIXELS), '-pattern_type', 'none', ...buildInputArgs(path, 'image2')] : buildInputArgs(path);
  const frame = codec ? ['-show_frames', '-read_intervals', '%+#1'] : []; // EXIF orientation is side data of the first decoded frame
  const args = [...input, '-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', ...frame];
  const outcome = await runProcess({ bin: 'ffprobe', binPath: bins.data.ffprobe, args, timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: MAX_JSON_BYTES }).done;
  switch (outcome.kind) {
    case 'ok':
      try {
        return parseProbeJson(JSON.parse(outcome.stdout), codec ?? 'media');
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
