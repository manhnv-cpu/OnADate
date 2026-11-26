// Manifest provenance (review M8): host description + encoders used. Pure functions, no binary.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describeHost, encodersUsed } from './fixture-host.mjs';
import { listFixtureSpecs } from './fixture-specs.mjs';

test('test_fixtureHost_describe_maps_darwin_fields_to_readable_host', () => {
  // Arrange + Act
  const host = describeHost({ platform: 'darwin', release: '24.6.0', arch: 'arm64', cpuModel: 'Apple M2', macosVersion: '15.7.4' });
  // Assert
  assert.deepEqual(host, { os: 'macOS 15.7.4', kernel: 'darwin 24.6.0', arch: 'arm64', chip: 'Apple M2' });
});
test('test_fixtureHost_describe_unknown_values_become_unknown_not_throw', () => {
  const host = describeHost({ platform: 'linux', release: '6.1', arch: 'x64' });
  assert.equal(host.chip, 'unknown');
  assert.equal(host.os, 'linux');
});
test('test_fixtureHost_encoders_used_lists_distinct_sorted_codecs_of_all_specs', () => {
  // Arrange + Act
  const encoders = encodersUsed(listFixtureSpecs({ long: false }));
  // Assert
  assert.deepEqual(encoders, ['aac', 'h264_videotoolbox', 'hevc_videotoolbox', 'pcm_s16le']);
});
