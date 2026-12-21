// Shared setup of the beto-cli `render` integration tests: a throwaway folder with a copy of a generated fixture, a project file that uses it,
// and `render()` = runCliRender with real ffmpeg and the app's real export service. Nothing is pre-granted: the CLI's own grants must be enough.
// `rasterize` returns no pictures (a project without text or subtitles never asks for any), so no Electron is needed here.
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Writable } from 'node:stream';
import type { ExportRequest } from '@shared/ipc-contract';
import { PROJECT_ASPECTS } from '@shared/project/project-aspects';
import type { ProjectV1 } from '@shared/project/project-types';
import { clearGrants } from '../../../src/main/security/path-guard';
import { resolveFfmpegPaths } from '../../../src/main/ffmpeg/ffmpeg-paths';
import { createJobRunner } from '../../../src/main/jobs/job-runner';
import { runCliRender } from '../../../src/main/cli/cli-render';
import type { CliRenderDeps } from '../../../src/main/cli/cli-render';
import type { CliCommand } from '../../../src/main/cli/cli-args';
import { FIXTURES } from '../media/media-harness';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';

export const GOOD_FIXTURE = 'coded-1080p30-h264-10s.mp4';
export type RenderCommand = Extract<CliCommand, { name: 'render' }>;
export interface RenderRun {
  exit: number;
  /** stdout JSON lines */
  lines: Record<string, unknown>[];
  /** stderr JSON lines */
  errors: Record<string, unknown>[];
}

function capture(onLine?: (line: Record<string, unknown>) => void): { stream: Writable; lines: () => Record<string, unknown>[] } {
  const chunks: string[] = [];
  const parse = (text: string): Record<string, unknown>[] => text.split('\n').filter((l) => l !== '').map((l) => JSON.parse(l) as Record<string, unknown>);
  const stream = new Writable({
    write: (c: Buffer, _e, done) => {
      const text = c.toString('utf8');
      chunks.push(text);
      for (const line of onLine ? parse(text) : []) onLine?.(line);
      done();
    },
  });
  return { stream, lines: () => parse(chunks.join('')) };
}

export interface RenderRig {
  /** The test's own folder (project, media, outputs). */
  dir: string;
  /** What the CLI uses as os.tmpdir(): the test looks here for leftovers. */
  tmpRoot: string;
  /** A project file in `dir` holding `seconds` of the fixture as one clip, 9:16 by default. Returns its path. */
  writeProject(o?: { name?: string; seconds?: number; aspect?: '16:9' | '9:16'; edit?: (p: ProjectV1) => ProjectV1; assetPath?: string }): { path: string; project: ProjectV1; mediaPath: string };
  command(o: Partial<RenderCommand> & Pick<RenderCommand, 'project'>): RenderCommand;
  /** `onLine` sees every stdout line as it is written (a test can send the abort signal from it). */
  render(cmd: RenderCommand, o?: Partial<CliRenderDeps>, onLine?: (line: Record<string, unknown>) => void): Promise<RenderRun>;
  cleanup(): void;
}

export function setupRenderRig(): RenderRig {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-render-it-')));
  const tmpRoot = join(dir, 'tmp');
  mkdirSync(tmpRoot);
  mkdirSync(join(dir, 'media'));
  copyFileSync(join(FIXTURES, GOOD_FIXTURE), join(dir, 'media', GOOD_FIXTURE));
  const quiet = { info: () => undefined, warn: () => undefined, error: () => undefined };
  let seq = 0;
  return {
    dir,
    tmpRoot,
    writeProject(o = {}) {
      const mediaPath = o.assetPath ?? join(dir, 'media', GOOD_FIXTURE);
      const asset = makeAsset({ originalPath: mediaPath });
      const aspect = o.aspect ?? '9:16';
      const track = makeTrack('video');
      const clip = makeClip({ trackId: track.id, assetId: asset.id, timelineStartUs: 0, sourceInUs: 0, sourceOutUs: (o.seconds ?? 2) * 1_000_000 });
      const base = makeProject({ name: 'cli render', settings: { aspect, ...PROJECT_ASPECTS[aspect], fps: 30, sampleRate: 48000 }, assets: [asset], tracks: [track], clips: [clip] });
      const project = o.edit ? o.edit(base) : base;
      const path = join(dir, o.name ?? `p${(seq += 1)}.beto.json`);
      writeFileSync(path, JSON.stringify(project));
      return { path, project, mediaPath };
    },
    command: (o) => ({ name: 'render', output: join(dir, 'out.mp4'), presetId: 'vertical1080', quality: 0, burnSubtitles: false, ...o }),
    async render(cmd, o = {}, onLine) {
      const out = capture(onLine);
      const err = capture();
      const rasterize: CliRenderDeps['rasterize'] = async (): Promise<ExportRequest['rasters']> => [];
      const deps: CliRenderDeps = { rasterize, tmpRoot, out: out.stream, err: err.stream, resolvePaths: resolveFfmpegPaths, blocker: { start: () => 1, stop: () => undefined }, log: quiet, createRunner: createJobRunner, ...o };
      const exit = await runCliRender(cmd, deps);
      return { exit, lines: out.lines(), errors: err.lines() };
    },
    cleanup: () => {
      clearGrants();
      rmSync(dir, { recursive: true, force: true });
    },
  };
}

export const entriesOf = (dir: string): string[] => readdirSync(dir).sort();
