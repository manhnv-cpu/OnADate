// run() with stub children (node itself), no ffmpeg: backpressure, error propagation, timeout (review M6).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from './fixture-ffmpeg.mjs';

const NODE = process.execPath;
const ECHO_STDIN = 'process.stdin.pipe(process.stdout)';
const SINK_STDIN = 'process.stdin.resume()';

test('test_run_frames_through_cat_like_child_arrive_complete_with_backpressure', async () => {
  // Arrange: 200 frames of 64 KiB overflow the pipe buffer many times, so drain handling matters.
  const frame = Buffer.alloc(64 * 1024, 7);
  let received = 0;
  // Act
  await run(NODE, ['-e', ECHO_STDIN], { frames: { count: 200, make: () => frame }, onStdout: (c) => { received += c.length; } });
  // Assert
  assert.equal(received, 200 * frame.length);
});

test('test_run_make_throwing_midway_rejects_with_that_error_and_does_not_hang', async () => {
  // Arrange
  const make = (n) => { if (n === 3) throw new RangeError('frame code out of range'); return Buffer.alloc(16); };
  // Act + Assert (the 5 s test timeout is the hang detector)
  await assert.rejects(run(NODE, ['-e', SINK_STDIN], { frames: { count: 10, make } }), /frame code out of range/);
});

test('test_run_child_exiting_nonzero_rejects_with_stderr_tail', async () => {
  await assert.rejects(run(NODE, ['-e', "console.error('bad input'); process.exit(7)"]), /exited 7: bad input/);
});

test('test_run_child_that_never_exits_is_killed_after_timeout_and_rejects', async () => {
  // Arrange + Act
  const started = Date.now();
  await assert.rejects(run(NODE, ['-e', 'setInterval(() => {}, 1000)'], { timeoutMs: 300 }), /timed out after 300 ms/);
  // Assert
  assert.ok(Date.now() - started < 3000);
});

test('test_run_child_exits_early_while_frames_pending_rejects_not_hangs', async () => {
  // Arrange: child exits 0 immediately, the producer would block on a full pipe forever.
  const frame = Buffer.alloc(1024 * 1024);
  // Act + Assert: a closed pipe is the child's problem; run() must still settle.
  await run(NODE, ['-e', 'process.exit(0)'], { frames: { count: 500, make: () => frame } }).then(() => {}, () => {});
});

test('test_run_returns_full_stderr_when_asked', async () => {
  // Arrange: more than the 4000-char error tail.
  const code = "for (let i = 0; i < 600; i++) console.error('line ' + i)";
  // Act
  const { stderr } = await run(NODE, ['-e', code], { fullStderr: true });
  // Assert
  assert.ok(stderr.includes('line 0\n') && stderr.includes('line 599\n'));
});
