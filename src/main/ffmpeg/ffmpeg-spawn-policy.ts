// Rules for every ffprobe/ffmpeg process BETO starts (security audits P01, T-014: S-01 rule 3, S-04, S-05). Pure, no I/O.
// Untrusted media is only ever decoded by the vendored ffprobe/ffmpeg, with a closed list of demuxers and protocols, a
// wall-clock timeout, and without its stderr reaching the renderer (stderr can echo file content: S-01).
import { isAbsolute, normalize } from 'node:path';

export type FfmpegFailureReason =
  | 'format-not-whitelisted'
  | 'invalid-data'
  | 'no-such-file'
  | 'permission-denied'
  | 'filter-graph-error'
  | 'encoder-error'
  | 'timeout'
  | 'unknown';

export const PROBE_TIMEOUT_MS = 30_000;
export const KILL_GRACE_MS = 2_000; // SIGTERM, then SIGKILL after this long
export const STALL_WATCHDOG_MS = 60_000; // no `-progress` update for this long
export const STDERR_TAIL_LINES = 20;
/** No derived job may run longer than this, whatever duration the file declares (audit S-03). */
export const JOB_TIMEOUT_CAP_MS = 6 * 3600 * 1000;
/** setTimeout turns anything above 2^31-1 ms into 1 ms; every timer is clamped to this. */
export const MAX_TIMER_MS = 2 ** 31 - 1;
const MAX_LOG_LINE = 300;

/** Demuxers allowed for user media. The build only contains these (scripts/ffmpeg/configure-flags.txt); the whitelist stops content probing (S-05). */
export const FFMPEG_DEMUX_WHITELIST = 'mov,mp3,aac,wav';
export const FFMPEG_PROTOCOL_WHITELIST = 'file,pipe';
/** `-format_whitelist` values the app may use: media, PNG overlays, concat list written by the app (phase-04 Security Considerations). */
const ALLOWED_FORMAT_WHITELISTS: ReadonlySet<string> = new Set([FFMPEG_DEMUX_WHITELIST, 'image2', 'concat,mov']);
const ALLOWED_PROTOCOL_WHITELISTS: ReadonlySet<string> = new Set([FFMPEG_PROTOCOL_WHITELIST, 'file']);

/** max(120 s, 4 x media duration), never more than JOB_TIMEOUT_CAP_MS (the duration comes from the untrusted file). Non-finite or negative durations fall back to the floor. */
export function defaultJobTimeoutMs(durationUs: number): number {
  const scaled = Number.isFinite(durationUs) && durationUs > 0 ? Math.ceil((4 * durationUs) / 1000) : 0;
  return Math.min(JOB_TIMEOUT_CAP_MS, Math.max(120_000, scaled));
}

const RULES: [RegExp, FfmpegFailureReason][] = [
  [/not on whitelist/i, 'format-not-whitelisted'],
  [/No such file or directory/i, 'no-such-file'],
  [/Permission denied/i, 'permission-denied'],
  [/Error when parsing|Error (?:parsing|initializing|reinitializing|binding) (?:a )?filter|Error loading value for option|Option not found|No such filter|Invalid chars? .* filter/i, 'filter-graph-error'],
  [/Error while opening encoder|Could not open encoder|Cannot open encoder|Unknown encoder|Encoder .* not found|Error initializing output stream/i, 'encoder-error'],
  [/Invalid data found when processing input|moov atom not found/i, 'invalid-data'],
];

/** Fixed-vocabulary reason for a failed run. Never returns text taken from the stderr. 'timeout' is decided by the runner, not here. */
export function classifyFfmpegStderr(lines: string[]): FfmpegFailureReason {
  for (const [pattern, reason] of RULES) if (lines.some((l) => pattern.test(l))) return reason;
  return 'unknown';
}

/** ffmpeg's indented `key : value` dump of the input's metadata (title, comment, GPS location): user content, never logged (audit S-02). */
const METADATA_LINE = /^\s+[\w.-]+\s*:\s/;

/** Last 20 lines for the main log: metadata dump lines dropped, quoted spans and absolute paths replaced by <redacted>, long lines cut. Never sent to the renderer. */
export function redactFfmpegStderrTail(lines: string[]): string[] {
  return lines.filter((line) => !METADATA_LINE.test(line)).slice(-STDERR_TAIL_LINES).map((line) => {
    const noQuoted = line.replace(/'[^']*(?:'|$)/g, '<redacted>'); // an echoed expression (S-01) runs from ' to the next ' or the end of line
    const noPaths = noQuoted.replace(/(^|[\s=([,])\/(?:[^:]|:(?!\s))*/g, '$1<redacted>'); // a path runs to ": " or the end of line (spaces allowed)
    return noPaths.slice(0, MAX_LOG_LINE);
  });
}

/** Inputs are absolute, normalised paths: a name like "-y" or "http:x" can then never be read as an option or a protocol. */
export function assertAbsoluteInputPath(path: string): void {
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\u0000') || normalize(path) !== path) {
    throw new Error('ffmpeg input must be an absolute, normalised path');
  }
}

/** `-protocol_whitelist ... -format_whitelist ... -i <path>`: the only way the app names a media input. */
export function buildInputArgs(path: string, formatWhitelist: string = FFMPEG_DEMUX_WHITELIST): string[] {
  assertAbsoluteInputPath(path);
  return ['-protocol_whitelist', FFMPEG_PROTOCOL_WHITELIST, '-format_whitelist', formatWhitelist, '-i', path];
}

/**
 * Last line of defence at the spawn site: every `-i` carries both whitelists, an image2 input carries `-pattern_type none` (a name
 * holding `%d` would otherwise read OTHER files; audit T-111 S-03), and no option loads its value or graph from a file.
 */
export function validateFfmpegArgs(args: string[]): { ok: true } | { ok: false; reason: string } {
  let protocols: string | undefined;
  let formats: string | undefined;
  let pattern: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i] ?? '';
    if (arg.startsWith('-/')) return { ok: false, reason: `option "${arg}" loads its value from a file` };
    if (/^-(?:filter_complex_script|filter_script)(?::|$)/.test(arg)) return { ok: false, reason: `option "${arg}" reads a script file` };
    if (arg === '-protocol_whitelist') protocols = args[i + 1];
    else if (arg === '-format_whitelist') formats = args[i + 1];
    else if (arg === '-pattern_type') pattern = args[i + 1];
    else if (arg === '-i') {
      if (protocols === undefined || !ALLOWED_PROTOCOL_WHITELISTS.has(protocols)) return { ok: false, reason: 'input without an allowed -protocol_whitelist' };
      if (formats === undefined || !ALLOWED_FORMAT_WHITELISTS.has(formats)) return { ok: false, reason: 'input without an allowed -format_whitelist' };
      if (formats === 'image2' && pattern !== 'none') return { ok: false, reason: 'image2 input without -pattern_type none' };
      protocols = undefined;
      formats = undefined;
      pattern = undefined;
    }
  }
  return { ok: true };
}
