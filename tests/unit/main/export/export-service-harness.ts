// Shared set-up of the export-service unit tests: a real temp folder with a granted "media" file, a stub runner, a stub blocker.
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, vi } from 'vitest';
import { fail } from '@shared/app-error';
import type { ExportRequest } from '@shared/ipc-contract';
import type { ProjectV1 } from '@shared/project/project-types';
import { createExportService } from '../../../../src/main/export/export-service';
import type { JobRunner, JobSpec } from '../../../../src/main/jobs/job-runner';
import { allowRead, allowWrite, clearGrants } from '../../../../src/main/security/path-guard';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

export const S = 1_000_000;
/** Folders of the running test, filled by useServiceDirs() before each test. */
export const ctx = { dir: '', exportTmp: '', media: '' };

export function useServiceDirs(): void {
  beforeEach(() => {
    ctx.dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-export-svc-')));
    ctx.exportTmp = join(ctx.dir, 'export-tmp');
    mkdirSync(ctx.exportTmp);
    ctx.media = allowRead(join(ctx.dir, 'clip.mp4'));
    writeFileSync(ctx.media, 'not really a video');
  });
  afterEach(() => {
    clearGrants();
    rmSync(ctx.dir, { recursive: true, force: true });
  });
}

export function request(over: Partial<ExportRequest> = {}, build: Partial<ProjectV1> = {}): ExportRequest {
  const asset = makeAsset({ originalPath: ctx.media });
  const v = makeTrack('video');
  const project = makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 3 * S })], ...build });
  return { project, presetId: '1080p', quality: 1, burnSubtitles: true, outputPath: allowWrite(join(ctx.dir, 'out.mp4')), overwrite: false, rasters: [], ...over };
}
export function stubRunner(over: { enqueue?: (s: JobSpec) => string; list?: JobRunner['list'] } = {}) {
  const specs: JobSpec[] = [];
  const runner: JobRunner = {
    enqueue: over.enqueue ?? ((s) => { specs.push(s); return 'job-1'; }),
    cancel: () => fail('JOB_NOT_FOUND', 'x') as never,
    list: over.list ?? (() => []),
    cancelAll: async () => undefined,
  };
  return { runner, specs };
}
export function blocker() {
  return { start: vi.fn((_t: 'prevent-app-suspension') => 9), stop: vi.fn((_id: number): unknown => undefined) };
}
export const service = (runner: JobRunner, b = blocker(), extra: { resolvePaths?: () => ReturnType<typeof fail> | { ok: true } } = {}) => createExportService({ runner, blocker: b, exportTmp: ctx.exportTmp, ...extra });
export const tmpEntries = (): string[] => readdirSync(ctx.exportTmp);
export const errorOf = (r: { ok: boolean; error?: { code: string; details?: Record<string, unknown> } }) => (r.ok ? null : r.error);
