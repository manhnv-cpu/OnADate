// media:stillFrame service (phase 09a): path only from the grant, size and time checks before any spawn, one ffmpeg at a time,
// the exact byte count back. ffmpeg is the fake shim of the job tests; the real decode is tests/integration/media/still-frame.test.ts.
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MediaAsset } from '@shared/project/project-types';
import { createStillFrameService } from '../../../../src/main/media/still-frame-service';
import { allowRead, clearGrants } from '../../../../src/main/security/path-guard';
import { makeAsset } from '../../../support/project-builder';
import { makeFakeBin } from '../jobs/fake-bin';
import type { FakeBin } from '../jobs/fake-bin';
import { killLeftovers, livePids } from './live-fake-processes';

const S = 1_000_000;
let dir = '';
let bin: FakeBin | null = null;
const tag = `still-${process.pid}-${Date.now()}`;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-still-')))));
afterEach(() => {
  killLeftovers(tag); // a failing test must not leave a hanging shim behind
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
function service(extra: string[]) {
  bin = makeFakeBin({ ffmpeg: [...extra, `--tag=${tag}`] });
  return createStillFrameService({ binPath: () => bin?.ffmpeg ?? '' });
}
const req = (asset: MediaAsset, o: Partial<{ sourceUs: number; width: number; height: number }> = {}) => ({ asset, sourceUs: 1 * S, fps: 30 as const, width: o.width ?? 2, height: o.height ?? 2, ...o });
const waitFor = async (cond: () => boolean): Promise<void> => {
  for (let i = 0; i < 200 && !cond(); i++) await new Promise((r) => setTimeout(r, 25));
  expect(cond()).toBe(true);
};

describe('stillFrameService', () => {
  it('test_stillFrame_decodes_through_the_policy_args_and_returns_exact_rgba_bytes', async () => {
    // Arrange: the shim answers with 2 x 2 x 4 bytes
    const argvOut = join(dir, 'argv.json');
    const s = service(['--mode=stdout-bytes', '--bytes=16', `--argvOut=${argvOut}`]);
    const asset = granted();
    // Act
    const r = await s.render(req(asset));
    // Assert
    expect(r.ok && r.data.width).toBe(2);
    expect(r.ok && Array.from(r.data.rgba)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    const argv = JSON.parse(readFileSync(argvOut, 'utf8')) as string[];
    expect(argv[argv.indexOf('-v') + 1]).toBe('error'); // audit S-02: the input's metadata must not reach stderr and the log
    expect(argv).toEqual(expect.arrayContaining(['-protocol_whitelist', 'file,pipe', '-format_whitelist', '-i', asset.originalPath, '-filter_complex', '-frames:v', 'rgba', 'pipe:1']));
    expect(s.runs()).toBe(1);
  });

  it('test_stillFrame_ungranted_asset_returns_media_not_found_not_granted', async () => {
    // Arrange: a real file nobody granted
    const s = service(['--mode=stdout-bytes', '--bytes=16']);
    const path = join(dir, 'other.mp4');
    writeFileSync(path, 'x');
    // Act
    const r = await s.render(req(makeAsset({ originalPath: path })));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND', details: { reason: 'not-granted' } } });
    expect(s.runs()).toBe(0);
  });

  it.each([[1919, 1080], [1920, 1081], [3840, 2160], [1080, 1921]])('test_stillFrame_odd_or_oversized_size_%s_x_%s_returns_validation_error', async (width, height) => {
    // Arrange
    const s = service(['--mode=stdout-bytes', '--bytes=16']);
    // Act
    const r = await s.render(req(granted(), { width, height }));
    // Assert: nothing was started
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'size' } } });
    expect(s.runs()).toBe(0);
  });

  it('test_stillFrame_source_time_past_duration_returns_validation_error', async () => {
    // Arrange: the asset is 10 s long
    const s = service(['--mode=stdout-bytes', '--bytes=16']);
    // Act
    const r = await s.render(req(granted(), { sourceUs: 10 * S }));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'VALIDATION_ERROR', details: { reason: 'source-time' } } });
    expect(s.runs()).toBe(0);
  });

  it('test_stillFrame_new_request_cancels_running_one_with_job_cancelled', async () => {
    // Arrange: ffmpeg never answers
    const s = service(['--mode=hang-silent']);
    const asset = granted();
    const first = s.render(req(asset));
    await waitFor(() => s.runs() === 1);
    // Act
    const second = s.render(req(asset, { sourceUs: 2 * S }));
    // Assert: the first ends as cancelled, the second is the one running now
    expect(await first).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
    await waitFor(() => s.runs() === 2);
    await s.cancelAll();
    expect(await second).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
  });

  it('test_stillFrame_short_stdout_returns_ffmpeg_exit_nonzero', async () => {
    // Arrange: 2 x 2 needs 16 bytes, the process exits 0 after 10 (no frame at that time)
    const s = service(['--mode=stdout-bytes', '--bytes=10']);
    // Act
    const r = await s.render(req(granted()));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'short-output' } } });
  });

  it('test_stillFrame_more_bytes_than_the_frame_returns_ffmpeg_exit_nonzero_not_cancelled', async () => {
    // Arrange: 2 x 2 needs 16 bytes, the process writes 64
    const s = service(['--mode=stdout-bytes', '--bytes=64']);
    // Act
    const r = await s.render(req(granted()));
    // Assert: the over-cap stop is the service's own doing, not a supersede
    expect(r).toMatchObject({ ok: false, error: { code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'long-output' } } });
  });
  it('test_stillFrame_concurrent_requests_spawn_at_most_one_ffmpeg', async () => {
    // Arrange: ffmpeg never answers; five requests arrive in the same tick (audit S-01)
    const s = service(['--mode=hang-silent']);
    const asset = granted();
    // Act
    const all = Array.from({ length: 5 }, (_, i) => s.render(req(asset, { sourceUs: (i + 1) * S })));
    await waitFor(() => livePids(tag).length >= 1); // the first shim has exec'd; a second one would be up within the same window
    let maxLive = 0;
    const until = Date.now() + 400;
    while (Date.now() < until) {
      maxLive = Math.max(maxLive, livePids(tag).length);
      await new Promise((r) => setTimeout(r, 5));
    }
    await s.cancelAll();
    const results = await Promise.all(all);
    // Assert: one process ever, never two alive, and every request ends as cancelled (the last by quit, the others superseded)
    expect(maxLive).toBe(1);
    expect(s.runs()).toBe(1);
    expect(results.map((r) => !r.ok && r.error.code)).toEqual(Array(5).fill('JOB_CANCELLED'));
    expect(livePids(tag)).toEqual([]);
  });

  it('test_stillFrame_request_replaced_before_its_ffmpeg_starts_gives_up_without_spawning', async () => {
    // Arrange: R1 is running; R2 and R3 arrive back to back and both wait for R1 to be stopped
    const s = service(['--mode=hang-silent']);
    const asset = granted();
    const r1 = s.render(req(asset));
    await waitFor(() => s.runs() === 1);
    // Act
    const r2 = s.render(req(asset, { sourceUs: 2 * S }));
    const r3 = s.render(req(asset, { sourceUs: 3 * S }));
    expect(await r1).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
    expect(await r2).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
    await waitFor(() => s.runs() === 2);
    // Assert: R2 never spawned (runs = R1 + R3) and R3 is the one process alive
    expect(s.runs()).toBe(2);
    await waitFor(() => livePids(tag).length === 1); // the shim needs a moment to exec
    await s.cancelAll();
    expect(await r3).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
  });

  it('test_stillFrame_cancel_all_while_a_request_waits_for_the_old_one_gives_up_without_spawning', async () => {
    // Arrange: R1 is running; R2 waits for R1 to stop when quit comes
    const s = service(['--mode=hang-silent']);
    const asset = granted();
    const r1 = s.render(req(asset));
    await waitFor(() => s.runs() === 1);
    const r2 = s.render(req(asset, { sourceUs: 2 * S }));
    // Act
    await s.cancelAll();
    // Assert: nothing new was started on the way out
    expect(await r1).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
    expect(await r2).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
    expect(s.runs()).toBe(1);
    expect(livePids(tag)).toEqual([]);
  });

  it('test_stillFrame_request_after_cancelAll_does_not_spawn', async () => {
    // Arrange: the app is quitting (audit S-02)
    const s = service(['--mode=stdout-bytes', '--bytes=16']);
    await s.cancelAll();
    // Act
    const r = await s.render(req(granted()));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'JOB_CANCELLED' } });
    expect(s.runs()).toBe(0);
  });
});
