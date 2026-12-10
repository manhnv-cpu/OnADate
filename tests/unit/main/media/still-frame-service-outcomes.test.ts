// media:stillFrame service (phase 09a, review M3): how every way a decode can end maps to a typed error, and what reaches the log.
// Replies carry codes and fixed reasons only; the main log carries the numbers that tie a report to a request (asset id, source time),
// never the path and never raw stderr (audit S-01/S-02).
import { chmodSync, mkdtempSync, realpathSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MediaAsset } from '@shared/project/project-types';
import { createStillFrameService } from '../../../../src/main/media/still-frame-service';
import { allowRead, clearGrants } from '../../../../src/main/security/path-guard';
import { makeAsset } from '../../../support/project-builder';
import { makeFakeBin } from '../jobs/fake-bin';
import type { FakeBin } from '../jobs/fake-bin';
import { killLeftovers, livePids } from './live-fake-processes';

const S = 1_000_000;
const tag = `still-out-${process.pid}-${Date.now()}`;
let dir = '';
let bin: FakeBin | null = null;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-still-out-')))));
afterEach(() => {
  killLeftovers(tag);
  clearGrants();
  bin?.cleanup();
  bin = null;
  rmSync(dir, { recursive: true, force: true });
});

function granted(): MediaAsset {
  const path = join(dir, 'clip.mp4');
  writeFileSync(path, 'not really media');
  return makeAsset({ originalPath: allowRead(path) });
}
const req = (asset: MediaAsset, size = 2) => ({ asset, sourceUs: 3 * S, fps: 30 as const, width: size, height: size });
function setup(extra: string[], o: { timeoutMs?: number; binPath?: () => string } = {}) {
  bin = makeFakeBin({ ffmpeg: [...extra, `--tag=${tag}`] });
  const log = { warn: vi.fn(), error: vi.fn() };
  const service = createStillFrameService({ binPath: o.binPath ?? (() => bin?.ffmpeg ?? ''), log, timeoutMs: o.timeoutMs });
  return { service, log };
}

describe('stillFrameService outcomes', () => {
  it('test_stillFrame_decode_that_outlives_the_timeout_returns_job_stalled_and_leaves_no_process', async () => {
    // Arrange: ffmpeg never answers, the wall clock is 300 ms
    const { service, log } = setup(['--mode=hang-silent'], { timeoutMs: 300 });
    const asset = granted();
    // Act
    const r = await service.render(req(asset));
    // Assert: a fixed reason, the log has the request's numbers, and the process is gone
    expect(r).toMatchObject({ ok: false, error: { code: 'JOB_STALLED', details: { reason: 'timeout' } } });
    expect(log.warn).toHaveBeenCalledWith('still frame took too long', { kind: 'timeout', assetId: asset.id, sourceUs: 3 * S });
    expect(livePids(tag)).toEqual([]);
  });

  it('test_stillFrame_ffmpeg_killed_by_a_signal_returns_ffmpeg_crashed', async () => {
    // Arrange: the shim kills itself with SIGKILL after its first output (a 64 x 64 frame leaves room for that output under the byte cap)
    const { service, log } = setup(['--mode=die-signal']);
    const asset = granted();
    // Act
    const r = await service.render(req(asset, 64));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'FFMPEG_CRASHED' } });
    expect(log.error).toHaveBeenCalledWith('ffmpeg was terminated by a signal (still frame)', expect.objectContaining({ signal: 'SIGKILL', assetId: asset.id, sourceUs: 3 * S }));
  });

  it('test_stillFrame_ffmpeg_exit_nonzero_returns_a_fixed_reason_and_keeps_stderr_and_paths_out_of_the_reply_and_the_log', async () => {
    // Arrange: the shim writes a private path and an expression to stderr, then exits 1
    const { service, log } = setup(['--mode=fail-exit']);
    const asset = granted();
    // Act
    const r = await service.render(req(asset));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'FFMPEG_EXIT_NONZERO' } });
    expect(JSON.stringify(r)).not.toMatch(/Users|SECRET|noise line/);
    const [message, meta] = log.error.mock.calls[0] ?? [];
    expect(message).toBe('ffmpeg exited with a non-zero code (still frame)');
    expect(meta).toMatchObject({ exitCode: 1, assetId: asset.id, sourceUs: 3 * S });
    expect(JSON.stringify(meta)).not.toContain(asset.originalPath);
    expect(JSON.stringify(meta)).not.toMatch(/SECRET_LINE_1|\/Users\/u\/private/);
  });

  it('test_stillFrame_binary_that_cannot_be_started_returns_ffmpeg_not_found', async () => {
    // Arrange: the path points at nothing (spawn ENOENT)
    const { service, log } = setup(['--mode=ok'], { binPath: () => join(dir, 'no-such-ffmpeg') });
    const asset = granted();
    // Act
    const r = await service.render(req(asset));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'FFMPEG_NOT_FOUND' } });
    expect(log.error).toHaveBeenCalledWith('ffmpeg could not be started (still frame)', expect.objectContaining({ errno: 'ENOENT', assetId: asset.id }));
  });

  it('test_stillFrame_binary_path_lookup_that_throws_returns_ffmpeg_not_found_without_a_spawn', async () => {
    // Arrange: resolveFfmpegPaths failed
    const { service, log } = setup(['--mode=ok'], {
      binPath: () => {
        throw new Error('ffmpeg not found');
      },
    });
    const asset = granted();
    // Act
    const r = await service.render(req(asset));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'FFMPEG_NOT_FOUND' } });
    expect(service.runs()).toBe(0);
    expect(log.error).toHaveBeenCalledWith('still frame could not be started', expect.objectContaining({ assetId: asset.id, sourceUs: 3 * S }));
  });

  it('test_stillFrame_granted_file_that_was_deleted_returns_media_not_found_missing', async () => {
    // Arrange
    const { service } = setup(['--mode=stdout-bytes', '--bytes=16']);
    const asset = granted();
    unlinkSync(asset.originalPath);
    // Act
    const r = await service.render(req(asset));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND', details: { reason: 'missing' } } });
    expect(service.runs()).toBe(0);
  });

  it('test_stillFrame_granted_file_without_read_permission_returns_media_not_found_unreadable', async () => {
    // Arrange
    const { service } = setup(['--mode=stdout-bytes', '--bytes=16']);
    const asset = granted();
    chmodSync(asset.originalPath, 0o000);
    // Act
    const r = await service.render(req(asset));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND', details: { reason: 'unreadable' } } });
    expect(service.runs()).toBe(0);
  });

  it('test_stillFrame_audio_asset_returns_validation_error_not_video', async () => {
    // Arrange
    const { service } = setup(['--mode=stdout-bytes', '--bytes=16']);
    const asset = { ...granted(), kind: 'audio' as const };
    // Act
    const r = await service.render(req(asset));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'not-video' } } });
    expect(service.runs()).toBe(0);
  });
});
