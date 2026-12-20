// Tests for the pure ffmpeg argument builders used by generate-fixtures.mjs (no binary, no disk).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listFixtureSpecs, VFR_SETPTS_EXPR } from './fixture-specs.mjs';
import { buildFixtureArgs } from './fixture-builders.mjs';

const ALLOWED_CODECS = new Set(['h264_videotoolbox', 'hevc_videotoolbox', 'aac', 'pcm_s16le']);
const byName = (name) => listFixtureSpecs({ long: true }).find((s) => s.name === name);
const argsFor = (name) => buildFixtureArgs(byName(name), `/out/${name}`);
const codecsOf = (args) => args.flatMap((a, i) => (a === '-c:v' || a === '-c:a' ? [args[i + 1]] : []));

// Still pictures (T-111) are drawn by image-fixtures.mjs, not by buildFixtureArgs (image-fixtures.test.mjs covers them).
const NOT_ENCODED_HERE = ['corrupt', 'not-media', 'image', 'not-image'];

test('test_fixtureBuilders_every_encoded_fixture_uses_only_lgpl_codecs', () => {
  // Arrange + Act
  const specs = listFixtureSpecs({ long: true }).filter((s) => !NOT_ENCODED_HERE.includes(s.kind));
  // Assert
  for (const spec of specs) {
    const codecs = codecsOf(buildFixtureArgs(spec, `/out/${spec.name}`));
    assert.ok(codecs.length > 0, spec.name);
    for (const codec of codecs) assert.ok(ALLOWED_CODECS.has(codec), `${spec.name} uses ${codec}`);
  }
});

test('test_fixtureBuilders_every_encoded_fixture_is_bitexact_without_metadata', () => {
  // Arrange + Act
  const specs = listFixtureSpecs({ long: true }).filter((s) => !NOT_ENCODED_HERE.includes(s.kind));
  // Assert: no creation_time / encoder tag, so the same params give the same bytes.
  for (const spec of specs) {
    const joined = buildFixtureArgs(spec, `/out/${spec.name}`).join(' ');
    assert.match(joined, /-fflags \+bitexact/, spec.name);
    assert.match(joined, /-map_metadata -1/, spec.name);
  }
});

test('test_fixtureBuilders_vfr_fixtures_use_setpts_expr_and_fps_mode_vfr_cfr_ones_do_not', () => {
  // Arrange + Act
  const vfrNames = ['coded-2160p30-hevc-vfr-60s.mp4', 'beepflash-1080p30-vfr-5min.mp4'];
  const cfrNames = ['coded-1080p30-h264-10s.mp4', 'coded-1080p60-h264-10s.mp4', 'beepflash-1080p30-30s.mp4'];
  // Assert
  for (const name of vfrNames) {
    const joined = argsFor(name).join(' ');
    assert.ok(joined.includes(VFR_SETPTS_EXPR), name);
    assert.match(joined, /-fps_mode vfr/, name);
    // Regression: without a 90 kHz encoder timebase ffmpeg rounds the jitter away and the file is plain CFR.
    assert.match(joined, /-enc_time_base filter/, name);
  }
  for (const name of cfrNames) {
    const joined = argsFor(name).join(' ');
    assert.ok(!joined.includes('setpts'), name);
    assert.doesNotMatch(joined, /-fps_mode vfr/, name);
  }
});

test('test_fixtureBuilders_beepflash_flash_every_10_seconds_of_frames', () => {
  // Arrange + Act
  const joined = argsFor('beepflash-1080p30-30s.mp4').join(' ');
  // Assert: FPS*10 = 300 frames between flashes, beep window is the first 0.1 s of every 10 s.
  assert.ok(joined.includes("overlay=enable='lt(mod(n,300),1)'"), joined);
  assert.ok(joined.includes("volume=0:enable='gte(mod(t,10),0.1)'"), joined);
});

test('test_fixtureBuilders_coded_1080p30_carries_minus_20_dbfs_sine_audio_others_none', () => {
  // Arrange + Act
  const withAudio = argsFor('coded-1080p30-h264-10s.mp4').join(' ');
  const without = argsFor('coded-1080p60-h264-10s.mp4').join(' ');
  // Assert: amplitude 0.1 = -20 dBFS peak.
  assert.ok(withAudio.includes('0.1*sin(2*PI*1000*t)'), withAudio);
  assert.match(without, /-an/);
});

test('test_fixtureBuilders_stereo_aac_fixtures_are_true_stereo_not_a_minus_3db_upmix', () => {
  // Arrange + Act: a mono source upmixed by -ac 2 loses 3 dB (measured: -22 dBFS instead of -20).
  const coded = argsFor('coded-1080p30-h264-10s.mp4').join(' ');
  const music = argsFor('music-7min.m4a').join(' ');
  const beep = argsFor('beepflash-1080p30-30s.mp4').join(' ');
  // Assert
  assert.ok(coded.includes("'0.1*sin(2*PI*1000*t)|0.1*sin(2*PI*1000*t)'"), coded);
  assert.match(music, /exprs='[^']+\|[^']+'/);
  assert.ok(beep.includes('pan=stereo|c0=c0|c1=c0'), beep);
});

test('test_fixtureBuilders_sine_wav_stays_mono_pcm', () => {
  // Arrange + Act
  const wav = argsFor('sine-1khz-10s.wav').join(' ');
  // Assert
  assert.match(wav, /-c:a pcm_s16le -ac 1/);
  assert.ok(wav.includes("exprs='0.1*sin(2*PI*1000*t)'"), wav);
});

test('test_fixtureBuilders_unknown_kind_throws', () => {
  assert.throws(() => buildFixtureArgs({ name: 'x.mp4', kind: 'mystery', params: {} }, '/out/x.mp4'), /unknown fixture kind/i);
});
