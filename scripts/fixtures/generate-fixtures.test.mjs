// generate-fixtures.mjs must not leave a stale verified manifest behind when a run fails (review M8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'generate-fixtures.mjs');

test('test_generateFixtures_failed_run_deletes_the_old_manifest', () => {
  // Arrange: an out dir holding a stale manifest, and no usable ffmpeg (BETO_FFMPEG_DIR points nowhere).
  const out = mkdtempSync(path.join(tmpdir(), 'beto-fixtures-'));
  writeFileSync(path.join(out, 'manifest.json'), JSON.stringify({ files: [{ name: 'x.mp4', verified: true }] }));
  try {
    // Act
    const res = spawnSync(process.execPath, [SCRIPT, '--out', out], { encoding: 'utf8', env: { ...process.env, BETO_FFMPEG_DIR: '/nonexistent/ffmpeg-dir' } });
    // Assert
    assert.equal(res.status, 1, res.stderr);
    assert.match(res.stderr, /ffmpeg\/ffprobe not found/);
    assert.equal(existsSync(path.join(out, 'manifest.json')), false);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test('test_generateFixtures_bad_argument_exits_1_with_usage', () => {
  const res = spawnSync(process.execPath, [SCRIPT, '--bogus'], { encoding: 'utf8' });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /usage/i);
});
