// SRT text <-> cues (FR-017, FR-018). Pure: bytes and strings in, data out; the file system lives in main/subtitle.
// Encodings (OQ-012, decided 2026-11-27): UTF-8 with or without BOM, UTF-16 LE/BE with BOM. Anything else is SRT_ENCODING_UNSUPPORTED,
// never guessed. A bad cue is skipped and reported as { line, reason }; the caller decides what zero good cues means.
// Subtitle text is user content: nothing here logs it.
import { fail, ok } from '../app-error';
import type { Result } from '../ipc-contract';
import type { SubtitleCue } from '../project/project-types';
import { hasVisibleText } from '../text-overlay/overlay-spans';

export type SrtCue = Pick<SubtitleCue, 'startUs' | 'endUs' | 'text'>;
export type SrtWarningReason = 'bad-timestamp' | 'end-not-after-start' | 'empty-text';
export interface SrtWarning {
  line: number;
  reason: SrtWarningReason;
}

/** A damaged file can hold millions of bad blocks: only the first ones are reported, the rest are skipped silently (review M1). */
export const MAX_SRT_WARNINGS = 200;

const unsupported = (): Result<never> => fail('SRT_ENCODING_UNSUPPORTED', 'The subtitle file must be UTF-8, or UTF-16 with a byte order mark');

/** BOM decides; with no BOM the bytes must be valid UTF-8. A NUL means UTF-16 without BOM (it would otherwise pass as UTF-8). */
export function decodeSrtBytes(b: Uint8Array): Result<string> {
  try {
    let text: string;
    if (b[0] === 0xff && b[1] === 0xfe) text = new TextDecoder('utf-16le', { fatal: true }).decode(b.subarray(2));
    else if (b[0] === 0xfe && b[1] === 0xff) text = new TextDecoder('utf-16be', { fatal: true }).decode(b.subarray(2));
    else text = new TextDecoder('utf-8', { fatal: true }).decode(b); // strips an EF BB BF mark
    return text.includes('\u0000') ? unsupported() : ok(text);
  } catch {
    return unsupported();
  }
}

const TIME = /^(\d{1,3}):(\d{2}):(\d{2})[,.](\d{1,3})$/;
const TIME_LINE = /^\s*(\S+)\s*-->\s*(\S+)(?:\s.*)?$/; // anything after the end time (X1:.. position tail of some editors) is ignored

/** Milliseconds of `hh:mm:ss,mmm`, or null. A short fraction is a fraction ("1,5" = 1.5 s). */
function timeMs(token: string): number | null {
  const m = TIME.exec(token);
  if (!m) return null;
  const [h, min, s] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (min > 59 || s > 59) return null;
  return ((h * 60 + min) * 60 + s) * 1000 + Number((m[4] ?? '').padEnd(3, '0'));
}

function parseBlock(lines: string[], first: number): { cue: SrtCue } | { warning: SrtWarning } {
  const k = lines.findIndex((l) => l.includes('-->'));
  const hasIndexLine = k === 1 && /^\d+$/.test((lines[0] ?? '').trim());
  if (k < 0 || (k > 0 && !hasIndexLine)) return { warning: { line: first, reason: 'bad-timestamp' } };
  const line = first + k;
  const m = TIME_LINE.exec(lines[k] ?? '');
  const start = m ? timeMs(m[1] ?? '') : null;
  const end = m ? timeMs(m[2] ?? '') : null;
  if (start === null || end === null) return { warning: { line, reason: 'bad-timestamp' } };
  if (end <= start) return { warning: { line, reason: 'end-not-after-start' } };
  const text = lines.slice(k + 1).map((l) => l.replace(/\s+$/, '')).join('\n').trim();
  if (!hasVisibleText(text)) return { warning: { line, reason: 'empty-text' } };
  return { cue: { startUs: start * 1000, endUs: end * 1000, text } };
}

export function parseSrt(text: string): { cues: SrtCue[]; warnings: SrtWarning[] } {
  const cues: SrtCue[] = [];
  const warnings: SrtWarning[] = [];
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  let block: string[] = [];
  let first = 1;
  const flush = (): void => {
    if (block.length === 0) return;
    const r = parseBlock(block, first);
    if ('cue' in r) cues.push(r.cue);
    else if (warnings.length < MAX_SRT_WARNINGS) warnings.push(r.warning);
    block = [];
  };
  lines.forEach((l, i) => {
    if (l.trim() === '') return flush();
    if (block.length === 0) first = i + 1;
    block.push(l);
  });
  flush();
  return { cues, warnings };
}

const pad = (n: number, width: number): string => String(n).padStart(width, '0');
function timeText(us: number): string {
  const ms = Math.max(0, Math.round(us / 1000));
  return `${pad(Math.floor(ms / 3_600_000), 2)}:${pad(Math.floor(ms / 60_000) % 60, 2)}:${pad(Math.floor(ms / 1000) % 60, 2)},${pad(ms % 1000, 3)}`;
}

/** LF line ends. Blank lines inside a cue are dropped: a blank line would end the cue when the file is read back. */
export function serializeSrt(cues: SrtCue[]): string {
  return cues
    .map((c, i) => {
      const body = c.text.split(/\r\n|\r|\n/).filter((l) => l.trim() !== '').join('\n');
      return `${i + 1}\n${timeText(c.startUs)} --> ${timeText(c.endUs)}\n${body}\n`;
    })
    .join('\n');
}
