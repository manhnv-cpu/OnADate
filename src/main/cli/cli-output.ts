// beto-cli output: stdout carries exactly one JSON object (or JSON lines for render progress), stderr carries JSON error lines.
// ESLint forbids console.*; everything goes through these helpers on process.stdout / process.stderr.
export const CLI_EXIT = { OK: 0, FAILED: 1, USAGE: 2, INTERRUPTED: 130 } as const;

export function writeJsonLine(stream: NodeJS.WritableStream, value: unknown): void {
  stream.write(`${JSON.stringify(value)}\n`);
}

/** An error line is always `{code, message}` (plus whatever the command adds) so an agent can switch on `code`. */
export function writeErrorLine(code: string, message: string, extra: Record<string, unknown> = {}): void {
  writeJsonLine(process.stderr, { code, message, ...extra });
}

/** What a command hands back: an exit code, an optional stdout JSON value, an optional stderr error line. cli-main writes it, tests read it. */
export interface CliResult {
  exit: number;
  out?: unknown;
  err?: { code: string; message: string };
}

const flush = (stream: NodeJS.WritableStream): Promise<void> => new Promise((resolve) => void stream.write('', () => resolve()));

/** Writes the result, then waits until both pipes have taken it: the caller exits the process right after, and a pipe may still hold bytes. */
export async function emitCliResult(r: CliResult): Promise<void> {
  if (r.out !== undefined) writeJsonLine(process.stdout, r.out);
  if (r.err) writeErrorLine(r.err.code, r.err.message);
  await Promise.all([flush(process.stdout), flush(process.stderr)]);
}

export const usageResult = (message: string): CliResult => ({ exit: CLI_EXIT.USAGE, err: { code: 'USAGE', message } });
