// An ffmpeg stand-in for the beto-cli signal tests (BETO_FFMPEG_DIR, honoured only when the app is not packaged). Why not the real ffmpeg:
// a real ffmpeg whose parent died writes its progress into a closed pipe and dies of SIGPIPE by itself, so "the CLI stopped ffmpeg" and "ffmpeg was
// orphaned" look the same (docs/DEVELOPMENT_GUIDELINES.md, e2e rule). This shim leaves the process group (setsid), ignores SIGPIPE and exits only
// on SIGTERM, which only the runner's cancelAll() sends. `stopDelayMs` makes it slow to stop, which holds the CLI in its wind-down for a while (the window in
// which a second signal can arrive). ffprobe stays the real one. Needs /usr/bin/perl and `ps`.
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

export interface SigtermOnlyFfmpeg {
  dir: string;
  /** Pids of the shim processes still running. */
  alive(): number[];
  /** Kills what is left (a failing test must not leave the shim looping) and removes the folder. */
  cleanup(): void;
}

export function makeSigtermOnlyFfmpeg(stopDelayMs = 0): SigtermOnlyFfmpeg {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-shim-')));
  const realProbe = resolve(__dirname, '../../../vendor/ffmpeg/bin/ffprobe');
  writeFileSync(join(dir, 'ffprobe'), `#!/bin/sh\nexec "${realProbe}" "$@"\n`);
  const shim = ['#!/usr/bin/perl', 'use POSIX;', 'POSIX::setsid();', "$SIG{PIPE} = 'IGNORE';", `$SIG{TERM} = sub { select(undef, undef, undef, ${stopDelayMs / 1000}); exit 143 };`, '$| = 1;', 'while (1) { print "out_time_us=1000\\nprogress=continue\\n"; select(undef, undef, undef, 0.2); }', ''].join('\n');
  writeFileSync(join(dir, 'ffmpeg'), shim);
  for (const name of ['ffmpeg', 'ffprobe']) chmodSync(join(dir, name), 0o755);
  const alive = (): number[] =>
    execFileSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8' })
      .split('\n')
      .filter((line) => line.includes(`${dir}/ffmpeg`))
      .map((line) => Number(line.trim().split(/\s+/)[0]));
  return {
    dir,
    alive,
    cleanup: () => {
      for (const pid of alive()) process.kill(pid, 'SIGKILL');
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
