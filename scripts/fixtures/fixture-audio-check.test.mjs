// Pure logic of the beep audio self-check (review M7): silencedetect events -> expected 100 ms beep every 10 s.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSilenceEvents, checkBeepPattern } from './fixture-audio-check.mjs';

const STDERR_30S = [
  '[silencedetect @ 0x1] silence_start: 0.107479',
  '[silencedetect @ 0x1] silence_end: 10.005 | silence_duration: 9.897521',
  '[silencedetect @ 0x1] silence_start: 10.112',
  '[silencedetect @ 0x1] silence_end: 20.011 | silence_duration: 9.9',
  '[silencedetect @ 0x1] silence_start: 20.117',
].join('\n');

test('test_audioCheck_parse_silence_events_reads_starts_and_ends', () => {
  // Arrange + Act
  const ev = parseSilenceEvents(STDERR_30S);
  // Assert
  assert.deepEqual(ev.starts, [0.107479, 10.112, 20.117]);
  assert.deepEqual(ev.ends, [10.005, 20.011]);
});

test('test_audioCheck_beep_every_10s_in_30s_clip_passes', () => {
  assert.doesNotThrow(() => checkBeepPattern(parseSilenceEvents(STDERR_30S), 30));
});

test('test_audioCheck_continuous_audio_without_silence_fails', () => {
  assert.throws(() => checkBeepPattern({ starts: [], ends: [] }, 30), /beep/i);
});

test('test_audioCheck_silent_file_one_silence_from_zero_fails', () => {
  assert.throws(() => checkBeepPattern({ starts: [0], ends: [] }, 30), /beep/i);
});

test('test_audioCheck_beep_too_long_fails', () => {
  const ev = { starts: [0.5, 10.5, 20.5], ends: [10, 20] };
  assert.throws(() => checkBeepPattern(ev, 30), /silence_start/i);
});

test('test_audioCheck_beep_at_wrong_time_fails', () => {
  const ev = { starts: [0.1, 12.1, 20.1], ends: [12, 20] };
  assert.throws(() => checkBeepPattern(ev, 30), /silence_(start|end)/i);
});

test('test_audioCheck_missing_last_beep_fails', () => {
  const ev = { starts: [0.1, 10.1], ends: [10] };
  assert.throws(() => checkBeepPattern(ev, 30), /beep/i);
});

test('test_audioCheck_5_minute_clip_expects_30_beeps', () => {
  // Arrange
  const starts = Array.from({ length: 30 }, (_, k) => k * 10 + 0.108);
  const ends = Array.from({ length: 29 }, (_, k) => (k + 1) * 10 + 0.005);
  // Act + Assert
  assert.doesNotThrow(() => checkBeepPattern({ starts, ends }, 300));
  assert.throws(() => checkBeepPattern({ starts: starts.slice(0, 29), ends: ends.slice(0, 28) }, 300), /beep/i);
});
