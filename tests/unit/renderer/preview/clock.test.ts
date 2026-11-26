// Preview clock (P07): the audio clock maps AudioContext time to timeline microseconds; <video> is only corrected when it
// drifts by more than one frame (TECHNICAL_DESIGN "Preview playback"; no playbackRate nudging, P00 spike).
import { describe, expect, it } from 'vitest';
import { createPlaybackClock, videoResyncDecision } from '../../../../src/renderer/preview-engine/clock';

describe('clock', () => {
  it('test_clock_drift_over_1_frame_requests_video_resync', () => {
    // Arrange: 30 fps => one frame is 33 333 us; the video is 40 ms ahead of, then 40 ms behind, the audio clock
    const expectedUs = 2_000_000;
    // Act
    const ahead = videoResyncDecision(expectedUs + 40_000, expectedUs, 30);
    const behind = videoResyncDecision(expectedUs - 40_000, expectedUs, 30);
    // Assert
    expect(ahead).toBe('resync');
    expect(behind).toBe('resync');
  });

  it('test_clock_drift_under_1_frame_no_resync', () => {
    // Arrange: 30 ms is less than one 30 fps frame; exactly one frame is still tolerated
    const expectedUs = 2_000_000;
    // Act
    const inside = videoResyncDecision(expectedUs + 30_000, expectedUs, 30);
    const exactlyOne = videoResyncDecision(expectedUs + 33_333, expectedUs, 30);
    // Assert
    expect(inside).toBe('none');
    expect(exactlyOne).toBe('none');
  });

  it('test_clock_drift_threshold_follows_project_fps', () => {
    // Arrange: 20 ms is under one frame at 30 fps but over one frame at 60 fps (16 667 us)
    // Act + Assert
    expect(videoResyncDecision(20_000, 0, 30)).toBe('none');
    expect(videoResyncDecision(20_000, 0, 60)).toBe('resync');
  });

  it('test_clock_nowUs_advances_with_source_while_running_and_freezes_when_stopped', () => {
    // Arrange: a fake audio clock in seconds
    let audioSeconds = 10;
    const clock = createPlaybackClock(() => audioSeconds);
    // Act
    clock.start(1_000_000);
    audioSeconds = 10.5;
    const running = clock.nowUs();
    const stoppedAt = clock.stop();
    audioSeconds = 12;
    // Assert
    expect(running).toBe(1_500_000);
    expect(stoppedAt).toBe(1_500_000);
    expect(clock.nowUs()).toBe(1_500_000);
    expect(clock.isRunning()).toBe(false);
  });

  it('test_clock_seek_while_running_re_anchors_to_the_new_position', () => {
    // Arrange
    let audioSeconds = 0;
    const clock = createPlaybackClock(() => audioSeconds);
    clock.start(0);
    audioSeconds = 2;
    // Act
    clock.seek(9_000_000);
    audioSeconds = 2.25;
    // Assert
    expect(clock.nowUs()).toBe(9_250_000);
  });

  it('test_clock_nowUs_is_integer_microseconds', () => {
    // Arrange: a source with sub-microsecond noise
    let audioSeconds = 0;
    const clock = createPlaybackClock(() => audioSeconds);
    clock.start(0);
    // Act
    audioSeconds = 1 / 3;
    // Assert
    expect(Number.isInteger(clock.nowUs())).toBe(true);
  });
});
