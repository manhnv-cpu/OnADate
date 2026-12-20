// Tests for the declarative fixture table (names are a contract: later phases open these files by name).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listFixtureSpecs, vfrPts, VFR_JITTER_TICKS, VFR_TICKS_PER_FRAME } from './fixture-specs.mjs';

const DEFAULT_NAMES = [
  'coded-1080p30-h264-10s.mp4',
  'coded-1080p60-h264-10s.mp4',
  'coded-960x720p30-h264-5s.mp4',
  'coded-2160p30-hevc-vfr-60s.mp4',
  'beepflash-1080p30-30s.mp4',
  'beepflash-1080p30-vfr-5min.mp4',
  'music-7min.m4a',
  'sine-1khz-10s.wav',
  'audio-only-30s.m4a',
  'silent-video-1080p30-5s.mp4',
  'corrupt-truncated.mp4',
  'not-media.mp4',
  'img-landscape-4000x3000.jpg',
  'img-portrait-exif6-4000x3000.jpg',
  'img-portrait-3000x4000.jpg',
  'img-square-alpha.png',
  'img-a%03d.jpg',
  'img-too-large-9000x6000.jpg',
  'not-image.jpg',
  'img-double-sof-16x16.jpg',
  'img-jpegls-sof55-16x16.jpg',
];

test('test_fixtureSpecs_default_lists_every_table_file_without_60min', () => {
  // Arrange + Act
  const names = listFixtureSpecs({ long: false }).map((s) => s.name);
  // Assert
  assert.deepEqual(names, DEFAULT_NAMES);
});

test('test_fixtureSpecs_long_flag_adds_beepflash_60min_last', () => {
  // Arrange + Act
  const names = listFixtureSpecs({ long: true }).map((s) => s.name);
  // Assert
  assert.deepEqual(names, [...DEFAULT_NAMES, 'beepflash-1080p30-60min.mp4']);
});

test('test_fixtureSpecs_names_unique_and_each_spec_has_kind_and_params', () => {
  // Arrange + Act
  const specs = listFixtureSpecs({ long: true });
  // Assert
  assert.equal(new Set(specs.map((s) => s.name)).size, specs.length);
  for (const s of specs) {
    assert.equal(typeof s.kind, 'string', s.name);
    assert.equal(typeof s.params, 'object', s.name);
  }
});

test('test_fixtureSpecs_vfr_pts_strictly_increasing_and_jitter_bounded', () => {
  // Arrange
  let previous = vfrPts(0) - 1;
  // Act + Assert: 5 min of 30 fps = 9000 frames, 60 s of 4K = 1800 frames; test well beyond both.
  for (let n = 0; n < 20000; n += 1) {
    const pts = vfrPts(n);
    assert.ok(pts > previous, `pts not increasing at frame ${n}`);
    assert.ok(Math.abs(pts - n * VFR_TICKS_PER_FRAME) <= VFR_JITTER_TICKS, `jitter too large at frame ${n}`);
    previous = pts;
  }
});

test('test_fixtureSpecs_vfr_has_unequal_frame_gaps', () => {
  // Arrange + Act
  const gaps = new Set();
  for (let n = 1; n < 60; n += 1) gaps.add(vfrPts(n) - vfrPts(n - 1));
  // Assert: a constant gap would be CFR, not VFR.
  assert.ok(gaps.size > 3, `gaps: ${[...gaps]}`);
});

test('test_fixtureSpecs_4x3_fixture_is_960x720_30fps_5s_coded_video_without_audio', () => {
  // Arrange + Act
  const spec = listFixtureSpecs().find((s) => s.name === 'coded-960x720p30-h264-5s.mp4');
  // Assert: a 4:3 source for the T-110 golden (the other fixtures are 16:9), same builder as coded-1080p30-h264-10s
  assert.equal(spec?.kind, 'coded-video');
  assert.deepEqual({ width: spec?.params.width, height: spec?.params.height, fps: spec?.params.fps, seconds: spec?.params.seconds, audio: spec?.params.audio, vfr: spec?.params.vfr }, { width: 960, height: 720, fps: 30, seconds: 5, audio: false, vfr: false });
});

test('test_fixtureSpecs_image_fixtures_have_expected_orientation', () => {
  // Arrange
  const byName = new Map(listFixtureSpecs().map((s) => [s.name, s]));
  const image = (name) => byName.get(name)?.params;
  // Act + Assert: T-111 (FR-005). Stored size is width x height; only the EXIF-6 file is turned when shown (displayed 3000x4000, marker top-left)
  assert.deepEqual(image('img-portrait-exif6-4000x3000.jpg'), { width: 4000, height: 3000, codec: 'mjpeg', orientation: 6, displayed: { width: 3000, height: 4000 }, content: 'grey, red marker in the displayed top-left' });
  for (const name of ['img-landscape-4000x3000.jpg', 'img-portrait-3000x4000.jpg', 'img-square-alpha.png', 'img-a%03d.jpg', 'img-too-large-9000x6000.jpg']) {
    assert.equal(byName.get(name)?.kind, 'image', name);
    assert.equal(image(name)?.orientation, 1, name);
    assert.deepEqual(image(name)?.displayed, { width: image(name)?.width, height: image(name)?.height }, name);
  }
  assert.equal(image('img-square-alpha.png')?.codec, 'png');
  assert.ok(image('img-too-large-9000x6000.jpg').width * image('img-too-large-9000x6000.jpg').height > 50_000_000, 'over the 50 MP cap');
  assert.equal(byName.get('not-image.jpg')?.kind, 'not-image');
});

test('test_fixtureSpecs_undecodable_jpegs_carry_a_second_sof_after_a_16x16_sof0', () => {
  // Arrange
  const byName = new Map(listFixtureSpecs().map((s) => [s.name, s]));
  // Act + Assert: audit T-111 S-02. The header check sees the first SOF0 (16x16); the decoder then fails, so ffprobe shows no frame
  assert.deepEqual(byName.get('img-double-sof-16x16.jpg')?.params.secondSof, { marker: 0xc0, width: 16000, height: 16000 });
  assert.deepEqual(byName.get('img-jpegls-sof55-16x16.jpg')?.params.secondSof, { marker: 0xf7, width: 16, height: 16 });
  for (const name of ['img-double-sof-16x16.jpg', 'img-jpegls-sof55-16x16.jpg']) assert.deepEqual([byName.get(name)?.kind, byName.get(name)?.params.width, byName.get(name)?.params.height], ['image', 16, 16], name);
});
