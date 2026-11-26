// logs/main.log rotated across 5 files x 5 MB (main.log, main.1.log ... main.4.log). Never log user text (titles, captions).
import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { errnoShaped } from './errno-shape';

export interface LoggerOptions {
  dir: string;
  maxBytes?: number;
  maxFiles?: number;
}
type Meta = Record<string, unknown>;
type Level = 'INFO' | 'WARN' | 'ERROR';

// An Error is written as its name and an errno-shaped code only: message and stack of a system error carry the user's paths
// and file names (review 261115 M5). This is the structural guard; the source scan in tests/unit/main/logging is the early signal.
function serialise(meta: Meta): string {
  return JSON.stringify(meta, (_k, v: unknown) => {
    if (!(v instanceof Error)) return v;
    const code = errnoShaped((v as NodeJS.ErrnoException).code);
    return code === undefined ? { name: v.name } : { name: v.name, code };
  });
}

export function createLogger({ dir, maxBytes = 5 * 1024 * 1024, maxFiles = 5 }: LoggerOptions) {
  const file = (n: number): string => join(dir, n === 0 ? 'main.log' : `main.${n}.log`);

  function rotate(): void {
    rmSync(file(maxFiles - 1), { force: true });
    for (let n = maxFiles - 2; n >= 0; n--) if (existsSync(file(n))) renameSync(file(n), file(n + 1));
  }

  function write(level: Level, msg: string, meta?: Meta): void {
    const line = `${new Date().toISOString()} ${level} ${msg}${meta ? ` ${serialise(meta)}` : ''}\n`;
    try {
      mkdirSync(dir, { recursive: true });
      if (existsSync(file(0)) && statSync(file(0)).size + Buffer.byteLength(line) > maxBytes) rotate();
      appendFileSync(file(0), line);
    } catch {
      process.stderr.write(line); // logging must never take the app down
    }
  }

  return {
    info: (msg: string, meta?: Meta): void => write('INFO', msg, meta),
    warn: (msg: string, meta?: Meta): void => write('WARN', msg, meta),
    error: (msg: string, meta?: Meta): void => write('ERROR', msg, meta),
  };
}

export type Logger = ReturnType<typeof createLogger>;

let active: Logger | null = null;
/** Called once at startup with appPaths().logs; before that, log lines go to stderr. */
export function initLogger(dir: string): void {
  active = createLogger({ dir });
}
const toStderr = (level: Level, msg: string, meta?: Meta): void => void process.stderr.write(`${level} ${msg}${meta ? ` ${serialise(meta)}` : ''}\n`);
export const log = {
  info: (msg: string, meta?: Meta): void => (active ? active.info(msg, meta) : toStderr('INFO', msg, meta)),
  warn: (msg: string, meta?: Meta): void => (active ? active.warn(msg, meta) : toStderr('WARN', msg, meta)),
  error: (msg: string, meta?: Meta): void => (active ? active.error(msg, meta) : toStderr('ERROR', msg, meta)),
};
