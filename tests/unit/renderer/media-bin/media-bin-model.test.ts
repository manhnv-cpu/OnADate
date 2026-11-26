import { describe, expect, it } from 'vitest';
import { assetBadges, assetProgress, baseName, formatDuration, reduceJobEvent } from '../../../../src/renderer/features/media-bin/media-bin-model';
import type { JobView } from '../../../../src/renderer/features/media-bin/media-bin-model';
import { makeAsset } from '../../../support/project-builder';

const none = new Map<string, JobView>();

describe('mediaBinModel', () => {
  it('test_mediaBinModel_formatDuration_minutes_seconds_and_hours', () => {
    // Arrange + Act + Assert
    expect(formatDuration(0)).toBe('0:00');
    expect(formatDuration(59_999_999)).toBe('0:59');
    expect(formatDuration(61_000_000)).toBe('1:01');
    expect(formatDuration(3_725_000_000)).toBe('1:02:05');
    expect(formatDuration(Number.NaN)).toBe('0:00');
  });

  it('test_mediaBinModel_baseName_takes_last_segment', () => {
    // Arrange + Act + Assert
    expect(baseName('/Users/u/My Clips/IMG 1.mov')).toBe('IMG 1.mov');
    expect(baseName('/a/b/')).toBe('b');
    expect(baseName('x.mp4')).toBe('x.mp4');
  });

  it('test_mediaBinModel_badges_vfr_4k_and_audio', () => {
    // Arrange
    const vfr4k = makeAsset({ probe: { ...makeAsset().probe, width: 3840, height: 2160, isVfr: true } });
    const portrait4k = makeAsset({ probe: { ...makeAsset().probe, width: 2160, height: 3840, isVfr: false } });
    const hd = makeAsset();
    const audio = makeAsset({ kind: 'audio' });
    // Act + Assert
    expect(assetBadges(vfr4k)).toEqual(['4K', 'VFR']);
    expect(assetBadges(portrait4k)).toEqual(['4K']);
    expect(assetBadges(hd)).toEqual([]);
    expect(assetBadges(audio)).toEqual(['AUDIO']);
  });

  it('test_mediaBinModel_job_events_track_progress_and_remove_on_done', () => {
    // Arrange + Act
    const started = reduceJobEvent(none, 'job:progress', { jobId: 'j1', kind: 'proxy', assetId: 'a1', ratio: 0.25, outTimeUs: 1 });
    const later = reduceJobEvent(started.jobs, 'job:progress', { jobId: 'j1', kind: 'proxy', assetId: 'a1', ratio: 0.5, outTimeUs: 2 });
    const done = reduceJobEvent(later.jobs, 'job:done', { jobId: 'j1', kind: 'proxy', assetId: 'a1', result: {} });
    // Assert
    expect(assetProgress(started.jobs, 'a1')).toMatchObject({ jobId: 'j1', kind: 'proxy', ratio: 0.25 });
    expect(assetProgress(later.jobs, 'a1')?.ratio).toBe(0.5);
    expect(assetProgress(done.jobs, 'a1')).toBeUndefined();
    expect(done.notice).toBeUndefined();
  });

  it('test_mediaBinModel_failed_job_yields_a_notice_but_cancel_does_not', () => {
    // Arrange
    const running = reduceJobEvent(none, 'job:progress', { jobId: 'j2', kind: 'thumbnails', assetId: 'a2', ratio: 0.1, outTimeUs: 1 }).jobs;
    const error = (code: 'FFMPEG_EXIT_NONZERO' | 'JOB_CANCELLED') => ({ code, message: 'm', retryable: false });
    // Act
    const failed = reduceJobEvent(running, 'job:failed', { jobId: 'j2', kind: 'thumbnails', assetId: 'a2', error: error('FFMPEG_EXIT_NONZERO') });
    const cancelled = reduceJobEvent(running, 'job:failed', { jobId: 'j2', kind: 'thumbnails', assetId: 'a2', error: error('JOB_CANCELLED') });
    // Assert
    expect(failed.jobs.size).toBe(0);
    expect(failed.notice).toEqual({ kind: 'job-failed', assetId: 'a2', code: 'FFMPEG_EXIT_NONZERO', jobKind: 'thumbnails' });
    expect(cancelled.jobs.size).toBe(0);
    expect(cancelled.notice).toBeUndefined();
  });

  it('test_mediaBinModel_export_jobs_are_ignored_by_the_bin', () => {
    // Arrange + Act
    const r = reduceJobEvent(none, 'job:progress', { jobId: 'e1', kind: 'export', ratio: 0.5, outTimeUs: 1 });
    // Assert
    expect(r.jobs.size).toBe(0);
  });
});
