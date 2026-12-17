// beto-cli argument parsing: node:util parseArgs in strict mode (an unknown option is an error, never ignored). Pure; paths are made
// absolute against `cwd` here so no later layer sees a relative path. The launcher puts `--` before user args, so Electron itself never reads them.
import { parseArgs } from 'node:util';
import type { ParseArgsOptionsConfig } from 'node:util';
import { resolve } from 'node:path';

export type CliCommand =
  | { name: 'capabilities' }
  | { name: 'validate'; project: string }
  | { name: 'import'; files: string[]; project: string; aspect?: string; fps?: 30 | 60 }
  | { name: 'render'; project: string; output: string; presetId: string; quality: 0 | 1 | 2; burnSubtitles: boolean };
export type ParsedCli = { ok: true; command: CliCommand } | { ok: false; message: string };

/** Hint for agents, kept out of USAGE so the `usage` array stays one command grammar line per entry. */
export const USAGE_NOTE = "Run: node scripts/cli/beto-cli.mjs <command>. It does not take the out/ lock; stdout and stderr hold only the CLI's JSON.";

export const USAGE = [
  'beto-cli capabilities',
  'beto-cli validate <project.beto.json>',
  'beto-cli import <file...> --project <project.beto.json> [--aspect <aspect>] [--fps 30|60]',
  'beto-cli render <project.beto.json> <out.mp4> --preset <id> --quality 0|1|2 [--burn-subtitles]',
].join('\n');

const usage = (message: string): ParsedCli => ({ ok: false, message });

/** Strict parse of one command's argv; a bad option comes back as a message, never a throw. */
function parseOptions<const T extends ParseArgsOptionsConfig>(args: string[], options: T) {
  try {
    return { error: null, ...parseArgs({ args, options, strict: true, allowPositionals: true }) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'invalid arguments' };
  }
}

/** undefined = not passed (null = passed but not 30/60): `import` refuses an explicit --fps on an existing project. */
function parseFps(raw: string | undefined): 30 | 60 | null | undefined {
  if (raw === undefined) return undefined;
  return raw === '30' ? 30 : raw === '60' ? 60 : null;
}

export function parseCliArgs(argv: string[], cwd: string = process.cwd()): ParsedCli {
  const [name, ...rest] = argv;
  const abs = (p: string): string => resolve(cwd, p);
  switch (name) {
    case 'capabilities': {
      const r = parseOptions(rest, {});
      if (r.error !== null) return usage(r.error);
      return r.positionals.length === 0 ? { ok: true, command: { name } } : usage('capabilities takes no arguments');
    }
    case 'validate': {
      const r = parseOptions(rest, {});
      if (r.error !== null) return usage(r.error);
      const [project] = r.positionals;
      return project !== undefined && r.positionals.length === 1 ? { ok: true, command: { name, project: abs(project) } } : usage('validate needs exactly one project file');
    }
    case 'import': {
      const r = parseOptions(rest, { project: { type: 'string' }, aspect: { type: 'string' }, fps: { type: 'string' } });
      if (r.error !== null) return usage(r.error);
      const { project, aspect, fps } = r.values;
      if (project === undefined) return usage('import needs --project <project.beto.json>');
      if (r.positionals.length === 0) return usage('import needs at least one media file');
      const parsedFps = parseFps(fps);
      if (parsedFps === null) return usage('--fps must be 30 or 60');
      const command: CliCommand = { name, files: r.positionals.map(abs), project: abs(project) };
      if (aspect !== undefined) command.aspect = aspect;
      if (parsedFps !== undefined) command.fps = parsedFps;
      return { ok: true, command };
    }
    case 'render': {
      const r = parseOptions(rest, { preset: { type: 'string' }, quality: { type: 'string' }, 'burn-subtitles': { type: 'boolean' } });
      if (r.error !== null) return usage(r.error);
      const { preset, quality, 'burn-subtitles': burn } = r.values;
      const [project, output] = r.positionals;
      if (project === undefined || output === undefined || r.positionals.length !== 2) return usage('render needs <project.beto.json> <out.mp4>');
      if (preset === undefined) return usage('render needs --preset <id>');
      if (quality !== '0' && quality !== '1' && quality !== '2') return usage('render needs --quality 0, 1 or 2');
      return { ok: true, command: { name, project: abs(project), output: abs(output), presetId: preset, quality: Number(quality) as 0 | 1 | 2, burnSubtitles: burn === true } };
    }
    default:
      return usage(name === undefined ? 'no command given' : `unknown command: ${name}`);
  }
}
