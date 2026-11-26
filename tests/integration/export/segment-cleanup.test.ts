// S8: an export of many segments leaves nothing behind: not after a cancel, not after a kill, not after success (AC-032/033).
// Rule {2 s, 1 s, 3 s} on a 40 s timeline = 20 segments, so segment 2 is reached long before the job could finish.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { frameToUs } from '@shared/time';
import { livePids } from '../../../src/main/ffmpeg/spawn-ffmpeg';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness({ segmentRule: { targetUs: 2_000_000, minUs: 1_000_000, maxUs: 3_000_000 } })));
afterAll(() => h.cleanup());
afterEach(async () => {
  await h.idle(60_000);
});

/** 4 x the 10 s fixture back to back, no audio needed for the seam logic but kept on: the audio pass is step 1. */
function longProject() {
  const asset = h.asset('coded-1080p30-h264-10s.mp4');
  const v = makeTrack('video');
  const clips = [0, 1, 2, 3].map((k) => makeClip({ trackId: v.id, assetId: asset.id, timelineStartUs: k * 10_000_000, sourceOutUs: frameToUs(300, 30) }));
  return makeProject({ assets: [asset], tracks: [v], clips });
}
const tmpDirs = (): string[] => readdirSync(h.exportTmp);
/** Resolves with the export's temp dir as soon as `seg-0001.mp4` exists in it (segment 2 is running). */
async function waitForSegment2(): Promise<string> {
  let found = '';
  await vi.waitFor(() => {
    const dir = tmpDirs()[0];
    if (!dir || !existsSync(join(h.exportTmp, dir, 'seg-0001.mp4'))) throw new Error('segment 2 not started');
    found = join(h.exportTmp, dir);
  }, { timeout: 60_000, interval: 5 });
  return found;
}
const settle = async (): Promise<void> => vi.waitFor(() => expect(tmpDirs()).toEqual([]), { timeout: 5_000 });

describe('export segments cleanup', () => {
  it('test_exportSegments_cancel_in_segment2_no_seg_files_no_tmp_dir_no_part', async () => {
    // Arrange
    const out = h.outPath('cancel.mp4');
    const started = await h.start(longProject(), { outputPath: out });
    if (!started.ok) throw new Error(started.error.code);
    await waitForSegment2();
    // Act
    expect(h.runner.cancel(started.data.jobId)).toEqual({ ok: true, data: {} });
    const outcome = await h.wait(started.data.jobId, 30_000);
    // Assert
    expect(outcome).toMatchObject({ done: false, error: { code: 'JOB_CANCELLED' } });
    await settle();
    expect(existsSync(out)).toBe(false);
    expect(readdirSync(join(out, '..')).filter((n) => n.startsWith('cancel'))).toEqual([]);
    expect(h.blocker.active()).toBe(0);
    expect(livePids()).toEqual([]);
  }, 120_000);

  it('test_exportSegments_sigkill_in_segment2_FFMPEG_CRASHED_tmp_cleaned', async () => {
    // Arrange
    const out = h.outPath('kill.mp4');
    const started = await h.start(longProject(), { outputPath: out });
    if (!started.ok) throw new Error(started.error.code);
    await waitForSegment2();
    // Act
    for (const pid of livePids()) process.kill(pid, 'SIGKILL');
    const outcome = await h.wait(started.data.jobId, 30_000);
    // Assert
    expect(outcome).toMatchObject({ done: false, error: { code: 'FFMPEG_CRASHED', retryable: true } });
    await settle();
    expect(existsSync(out)).toBe(false);
    expect(readdirSync(join(out, '..')).filter((n) => n.startsWith('kill'))).toEqual([]);
    expect(h.blocker.active()).toBe(0);
  }, 120_000);

  it('test_exportSegments_success_tmp_dir_removed_output_published', async () => {
    // Arrange + Act
    const { outcome, output } = await h.run(longProject(), { out: 'success.mp4' });
    // Assert
    expect(outcome).toMatchObject({ done: true, outputPath: output });
    await settle();
    expect(readdirSync(join(output, '..')).filter((n) => n.startsWith('success'))).toEqual(['success.mp4']);
    expect(h.blocker.active()).toBe(0);
  }, 300_000);
});
