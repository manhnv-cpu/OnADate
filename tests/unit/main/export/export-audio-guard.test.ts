// T-065 guard: after the audio pass, `audio.m4a` must start at ~0 and be ~as long as the timeline (1 frame + the 21.3 ms AAC priming), or the
// export fails with a typed error instead of muxing a sound that plays early. The probe is a fake here: no ffprobe, no file.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportPass } from '@shared/export-compiler/export-compiler-types';
import { JobResultError } from '../../../../src/main/jobs/job-errors';
import { guardAudioPass } from '../../../../src/main/export/export-audio-guard';
import { log } from '../../../../src/main/logging/logger';
import type { AudioPassFacts } from '../../../../src/main/export/export-audio-guard';

const FRAME_US = 33_333; // 30 fps
const TIMELINE_US = 21_233_333; // beepflash 255..675 @217
const audioPass: ExportPass = { inputs: [], filterGraph: 'x', outputArgs: [], outputPath: '/private/tmp/export-AbCdEf/audio.m4a', durationUs: TIMELINE_US, weight: 3 };
const guard = (facts: AudioPassFacts | null, pass: ExportPass | null = audioPass) => guardAudioPass(pass, { frameUs: FRAME_US, probe: vi.fn(async () => facts) });
const refusal = async (p: Promise<void>): Promise<JobResultError> => {
  const err: unknown = await p.then(() => null, (e: unknown) => e);
  if (!(err instanceof JobResultError)) throw new Error('the guard did not refuse');
  return err;
};

describe('guardAudioPass', () => {
  const errorLog = vi.spyOn(log, 'error');
  beforeEach(() => void errorLog.mockImplementation(() => undefined));
  afterEach(() => errorLog.mockReset());

  it('test_guardAudioPass_refusal_logs_numbers_only_no_path', async () => {
    // Arrange + Act
    await refusal(guard({ startUs: 7_211_667, durationUs: 14_021_667 }));
    // Assert: expected / start / duration in microseconds, nothing else (no file name, no ffprobe text)
    expect(errorLog).toHaveBeenCalledTimes(1);
    expect(errorLog.mock.calls[0]?.[1]).toEqual({ expectedUs: TIMELINE_US, startUs: 7_211_667, durationUs: 14_021_667 });
  });

  it('test_guardAudioPass_audio_starting_at_zero_with_the_timeline_duration_passes', async () => {
    // Arrange + Act + Assert
    await expect(guard({ startUs: 0, durationUs: TIMELINE_US })).resolves.toBeUndefined();
  });

  it('test_guardAudioPass_the_T065_symptom_start_7_2_s_and_14_0_s_long_fails_with_typed_error_and_no_numbers_or_path', async () => {
    // Arrange: what the broken export produced (debugger-261207-t065): start 7.211667 s, duration 14.021667 s
    // Act
    const err = await refusal(guard({ startUs: 7_211_667, durationUs: 14_021_667 }));
    // Assert: FFMPEG_EXIT_NONZERO + a fixed reason; the renderer gets no number and no path
    expect(err.appError).toMatchObject({ code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'audio-offset' } });
    expect(JSON.stringify(err.appError)).not.toMatch(/\/private|\d{3,}/);
  });

  it('test_guardAudioPass_sound_that_starts_on_time_but_ends_early_fails', async () => {
    // Arrange + Act + Assert: a duration 1 s short is a lost tail, the start alone would not show it
    await refusal(guard({ startUs: 0, durationUs: TIMELINE_US - 1_000_000 }));
  });

  const inside: [string, AudioPassFacts][] = [
    ['AAC_priming_before_0_start_minus_21_ms', { startUs: -21_000, durationUs: TIMELINE_US }],
    ['AAC_priming_after_the_end_plus_21_ms', { startUs: 0, durationUs: TIMELINE_US + 21_333 }],
    ['exactly_1_frame_plus_priming_late_edge', { startUs: FRAME_US + 21_334, durationUs: TIMELINE_US }],
    ['exactly_1_frame_plus_priming_short_edge', { startUs: 0, durationUs: TIMELINE_US - (FRAME_US + 21_334) }],
  ];
  for (const [name, facts] of inside) {
    it(`test_guardAudioPass_${name}_is_within_tolerance`, async () => {
      // Arrange: facts as ffprobe read them (see the table above)
      // Act
      const settled = guard(facts);
      // Assert
      await expect(settled).resolves.toBeUndefined();
    });
  }

  const outside: [string, AudioPassFacts][] = [
    ['1_us_past_the_start_tolerance', { startUs: FRAME_US + 21_334 + 1, durationUs: TIMELINE_US }],
    ['1_us_past_the_start_tolerance_negative', { startUs: -(FRAME_US + 21_334 + 1), durationUs: TIMELINE_US }],
    ['1_us_past_the_duration_tolerance_short', { startUs: 0, durationUs: TIMELINE_US - (FRAME_US + 21_334 + 1) }],
    ['1_us_past_the_duration_tolerance_long', { startUs: 0, durationUs: TIMELINE_US + FRAME_US + 21_334 + 1 }],
  ];
  for (const [name, facts] of outside) {
    it(`test_guardAudioPass_${name}_fails`, async () => {
      // Arrange: facts as ffprobe read them (see the table above)
      // Act
      const err = await refusal(guard(facts));
      // Assert: a real offset is `audio-offset`
      expect(err.appError).toMatchObject({ details: { reason: 'audio-offset' } });
    });
  }

  it('test_guardAudioPass_unreadable_probe_fails_closed_with_its_own_reason_audio_probe_failed', async () => {
    // Arrange: ffprobe printed nothing usable (or could not run): never "assume fine", and not an "offset" either (support must tell them apart)
    // Act
    const err = await refusal(guard(null));
    // Assert
    expect(err.appError).toMatchObject({ code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'audio-probe-failed' } });
    expect(JSON.stringify(err.appError)).not.toContain('audio-offset');
  });

  it('test_guardAudioPass_unreadable_probe_logs_the_expected_duration_only', async () => {
    // Arrange + Act
    await refusal(guard(null));
    // Assert: no measured numbers exist, so none are logged; the message says the probe failed
    expect(errorLog.mock.calls[0]?.[0]).toBe('export audio pass could not be probed');
    expect(errorLog.mock.calls[0]?.[1]).toEqual({ expectedUs: TIMELINE_US });
  });

  it('test_guardAudioPass_refusal_log_carries_the_job_id_when_the_caller_has_it', async () => {
    // Arrange
    const jobId = '00000000-0000-4000-8000-0000000000aa';
    // Act
    await refusal(guardAudioPass(audioPass, { frameUs: FRAME_US, jobId, probe: async () => ({ startUs: 7_211_667, durationUs: 14_021_667 }) }));
    // Assert: the id is the only extra field, so the log line can be joined to the runner's own job:failed line
    expect(errorLog.mock.calls[0]?.[1]).toEqual({ jobId, expectedUs: TIMELINE_US, startUs: 7_211_667, durationUs: 14_021_667 });
  });

  it('test_guardAudioPass_plan_without_audio_pass_does_not_probe', async () => {
    // Arrange
    const probe = vi.fn(async () => null);
    // Act
    await guardAudioPass(null, { frameUs: FRAME_US, probe });
    // Assert
    expect(probe).not.toHaveBeenCalled();
  });

  it('test_guardAudioPass_probes_the_audio_pass_output_file', async () => {
    // Arrange
    const probe = vi.fn(async () => ({ startUs: 0, durationUs: TIMELINE_US }));
    // Act
    await guardAudioPass(audioPass, { frameUs: FRAME_US, probe });
    // Assert
    expect(probe).toHaveBeenCalledWith('/private/tmp/export-AbCdEf/audio.m4a');
  });
});
