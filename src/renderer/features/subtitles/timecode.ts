// hh:mm:ss,mmm for the cue list: what the user reads and types. Data stays integer microseconds (ADR-003); the text has the
// millisecond precision of an SRT file. A field commits only when its text changed, so showing a cue never rounds its stored time.
const pad = (n: number, width: number): string => String(n).padStart(width, '0');

export function formatTimecode(us: number): string {
  const totalMs = Math.round(Math.max(0, us) / 1000);
  const ms = totalMs % 1000;
  const totalS = (totalMs - ms) / 1000;
  return `${pad(Math.floor(totalS / 3600), 2)}:${pad(Math.floor(totalS / 60) % 60, 2)}:${pad(totalS % 60, 2)},${pad(ms, 3)}`;
}

const FORM = /^(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[,.](\d{1,3}))?$/;

/** Microseconds of `[h:]mm:ss[,mmm]` (a `.` works as the separator, a short fraction is a fraction), or null when it is not a time. */
export function parseTimecode(text: string): number | null {
  const m = FORM.exec(text.trim());
  if (!m) return null;
  const [h, min, s] = [Number(m[1] ?? 0), Number(m[2]), Number(m[3])];
  if (min > 59 || s > 59) return null;
  const ms = Number((m[4] ?? '').padEnd(3, '0') || 0);
  return (((h * 60 + min) * 60 + s) * 1000 + ms) * 1000;
}
