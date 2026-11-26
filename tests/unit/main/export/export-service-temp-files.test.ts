// export:start without FFmpeg: the temp dir, the files written into it and the JobSpec handed to the runner.
import { existsSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createExportService } from '../../../../src/main/export/export-service';
import { allowRead, allowWrite } from '../../../../src/main/security/path-guard';
import { makeAsset, makeClip, makeTrack } from '../../../support/project-builder';
import { blocker, ctx, S, request, service, stubRunner, tmpEntries, useServiceDirs } from './export-service-harness';

useServiceDirs();

describe('exportService.start temp files', () => {
  it('test_exportService_start_writes_the_list_into_one_temp_dir_and_hands_over_the_spec', async () => {
    // Arrange
    const req = request();
    const { runner, specs } = stubRunner();
    const b = blocker();
    // Act
    const r = await service(runner, b).start(req);
    // Assert
    expect(r.ok).toBe(true);
    const spec = specs[0];
    expect(tmpEntries()).toHaveLength(1);
    const tmp = join(ctx.exportTmp, tmpEntries()[0] ?? '');
    expect(tmpEntries()[0]).toMatch(/^export-[A-Za-z0-9]{6}$/);
    expect(readdirSync(tmp)).toEqual(['segments.ffconcat']);
    expect(readFileSync(join(tmp, 'segments.ffconcat'), 'utf8')).toBe('ffconcat version 1.0\nfile seg-0000.mp4\n');
    expect(spec).toMatchObject({ kind: 'export' });
    expect(spec?.partPath).toMatch(/\.out\.beto-[0-9a-f]{12}\.part\.mp4$/);
    expect(spec?.outputPath).toBeUndefined();
    expect(spec?.tempPaths).toEqual(expect.arrayContaining([join(tmp, 'segments.ffconcat')]));
    expect(b.start).toHaveBeenCalledTimes(1);
    // the runner calls onSettled after the files are gone: the (then empty) directory is removed
    for (const p of spec?.tempPaths ?? []) rmSync(p, { force: true });
    spec?.onSettled?.();
    expect(existsSync(tmp)).toBe(false);
    expect(b.stop).toHaveBeenCalledTimes(1);
  });

  it('test_exportService_start_leaves_a_stale_name_part_file_alone_and_writes_to_an_own_hidden_part', async () => {
    // Arrange: a file next to the output that the app did not create in this export
    const stale = join(ctx.dir, 'out.part.mp4');
    writeFileSync(stale, 'not ours');
    const { runner, specs } = stubRunner();
    // Act
    const r = await service(runner).start(request());
    // Assert: untouched, and the job writes to an app-owned name
    expect(r.ok).toBe(true);
    expect(readFileSync(stale, 'utf8')).toBe('not ours');
    expect(specs[0]?.partPath).not.toBe(stale);
    expect(dirname(specs[0]?.partPath ?? '')).toBe(ctx.dir);
    expect(basename(specs[0]?.partPath ?? '')).toMatch(/^\.out\.beto-[0-9a-f]{12}\.part\.mp4$/);
  });

  it.each(['trip.part.mp4', 'Trip.part.mp4'])('test_exportService_start_source_clip_named_like_the_part_survives_the_start (%s)', async (sourceName) => {
    // Arrange: the project's own clip is called trip.part.mp4 (or Trip.part.mp4: APFS ignores case) and the user exports to trip.mp4
    const source = allowRead(join(ctx.dir, sourceName));
    writeFileSync(source, 'precious source media');
    const asset = makeAsset({ originalPath: source });
    const v = makeTrack('video');
    const { runner, specs } = stubRunner();
    const req = request({ outputPath: allowWrite(join(ctx.dir, 'trip.mp4')) }, { assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 3 * S })] });
    // Act
    const r = await service(runner).start(req);
    // Assert
    expect(r.ok).toBe(true);
    expect(readFileSync(source, 'utf8')).toBe('precious source media');
    expect(specs[0]?.partPath?.toLowerCase()).not.toBe(source.toLowerCase());
  });

  it('test_exportService_start_part_name_taken_by_a_file_picks_another_name_and_never_touches_the_file', async () => {
    // Arrange: the first random suffix is already a file (lstat finds it), the second is free
    const taken = join(ctx.dir, '.out.beto-aaaaaaaaaaaa.part.mp4');
    writeFileSync(taken, 'someone else');
    const suffixes = ['aaaaaaaaaaaa', 'bbbbbbbbbbbb'];
    const { runner, specs } = stubRunner();
    const svc = createExportService({ runner, blocker: blocker(), exportTmp: ctx.exportTmp, partSuffix: () => suffixes.shift() ?? 'cccccccccccc' });
    // Act
    const r = await svc.start(request());
    // Assert
    expect(r.ok).toBe(true);
    expect(specs[0]?.partPath).toBe(join(ctx.dir, '.out.beto-bbbbbbbbbbbb.part.mp4'));
    expect(readFileSync(taken, 'utf8')).toBe('someone else');
  });
});
