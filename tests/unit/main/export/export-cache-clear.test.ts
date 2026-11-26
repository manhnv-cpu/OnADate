// Audit S-05: cache:clear is refused while an export is between `mkdtemp` and `enqueue` (the runner lists no job yet).
// Audit R-02: a clear accepted FIRST must not delete the temp dir of an export that starts during the clear (clear never touches export-tmp).
// Real export service, real cache manager, real temp folders; the clear is attempted from inside `enqueue`, the exact window.
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCacheManager } from '../../../../src/main/cache/cache-manager';
import { hasRunningJobsOrExport } from '../../../../src/main/export/export-activity';
import { createExportService } from '../../../../src/main/export/export-service';
import type { JobRunner } from '../../../../src/main/jobs/job-runner';
import { fail } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import { blocker, ctx, request, stubRunner, useServiceDirs } from './export-service-harness';

useServiceDirs();

function setup() {
  const results: Promise<Result<{ freedBytes: number }>>[] = [];
  let busy: () => boolean = () => false;
  const paths = { cache: ctx.dir, proxies: join(ctx.dir, 'proxies'), thumbs: join(ctx.dir, 'thumbs'), waveforms: join(ctx.dir, 'waveforms') };
  const runner: JobRunner = {
    enqueue: () => {
      // Act (in the window): the temp dir exists, the job is not listed yet
      writeFileSync(join(ctx.exportTmp, readdirSync(ctx.exportTmp)[0] ?? '', 'segments.probe'), 'x');
      results.push(cache.tryClear('all'));
      return 'job-1';
    },
    cancel: () => fail('JOB_NOT_FOUND', 'x') as never,
    list: () => [],
    cancelAll: async () => undefined,
  };
  const service = createExportService({ runner, blocker: blocker(), exportTmp: ctx.exportTmp });
  busy = service.hasRunningExport;
  const cache = createCacheManager({ paths, limitBytes: () => 1e12, hasRunningJobs: () => hasRunningJobsOrExport(runner, busy) });
  return { service, results };
}

describe('cache:clear and a starting export', () => {
  it('test_cacheClear_while_an_export_is_between_temp_dir_and_enqueue_is_refused_JOB_RUNNING', async () => {
    // Arrange
    const { service, results } = setup();
    // Act
    const started = await service.start(request());
    const cleared = await results[0];
    // Assert: refused, and the export's temp dir (and the file in it) is still there
    expect(started.ok).toBe(true);
    expect(cleared).toMatchObject({ ok: false, error: { code: 'JOB_RUNNING' } });
    const dirs = readdirSync(ctx.exportTmp);
    expect(dirs).toHaveLength(1);
    expect(existsSync(join(ctx.exportTmp, dirs[0] ?? '', 'segments.probe'))).toBe(true);
  });

  it('test_cacheClear_accepted_first_then_export_starts_during_clear_keeps_the_export_temp_dir', async () => {
    // Arrange: many cached keys so the clear spans many fs awaits; the export starts right after the clear was accepted
    const paths = { cache: ctx.dir, proxies: join(ctx.dir, 'proxies'), thumbs: join(ctx.dir, 'thumbs'), waveforms: join(ctx.dir, 'waveforms') };
    for (let i = 0; i < 40; i++) {
      const dir = join(paths.proxies, i.toString(16).padStart(64, '0'));
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'p.mp4'), 'x');
    }
    const { runner } = stubRunner();
    const service = createExportService({ runner, blocker: blocker(), exportTmp: ctx.exportTmp });
    const cache = createCacheManager({ paths, limitBytes: () => 1e12, hasRunningJobs: () => hasRunningJobsOrExport(runner, service.hasRunningExport) });
    // Act: the clear is accepted (nothing runs yet), then the export starts while the clear is still running
    const clearing = cache.tryClear('all');
    const started = await service.start(request());
    const cleared = await clearing;
    // Assert: both accepted, every cached key is gone, the export's temp dir survived
    expect(started.ok).toBe(true);
    expect(cleared).toMatchObject({ ok: true, data: { freedBytes: 40 } });
    expect(readdirSync(paths.proxies)).toEqual([]);
    expect(readdirSync(ctx.exportTmp)).toHaveLength(1);
  });

  it('test_cacheClear_when_no_export_is_starting_leaves_export_tmp_to_the_startup_sweep', async () => {
    // Arrange: a leftover entry, nothing running
    writeFileSync(join(ctx.exportTmp, 'stray.txt'), 'x');
    const idle = createCacheManager({ paths: { cache: ctx.dir, proxies: join(ctx.dir, 'p'), thumbs: join(ctx.dir, 't'), waveforms: join(ctx.dir, 'w') }, limitBytes: () => 1e12, hasRunningJobs: () => hasRunningJobsOrExport({ list: () => [] }) });
    // Act
    const cleared = await idle.tryClear('all');
    // Assert: nothing freed from export-tmp (export-tmp-sweep.ts owns it at startup)
    expect(cleared).toEqual({ ok: true, data: { freedBytes: 0 } });
    expect(readdirSync(ctx.exportTmp)).toEqual(['stray.txt']);
  });
});
