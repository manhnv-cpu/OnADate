import { execFileSync } from 'node:child_process';
import { constants, mkdtempSync, openSync, closeSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { computeFingerprint, fingerprintKey } from '../../../../src/main/media/fingerprint';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-fp-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const file = (name: string, bytes: Buffer): string => {
  const p = join(dir, name);
  writeFileSync(p, bytes);
  return p;
};
const flip = (buf: Buffer, at: number): void => void buf.writeUInt8(buf.readUInt8(at) ^ 0xff, at);
const data = (n: number, seed = 7): Buffer => Buffer.from(Array.from({ length: n }, (_, i) => (i * seed + (i >> 8)) & 0xff));

describe('fingerprint', () => {
  it('test_fingerprint_same_bytes_same_key', async () => {
    // Arrange: two different files with identical bytes (a copy in another folder)
    const a = file('a.mp4', data(3_000_000));
    const b = file('copy-of-a.mp4', data(3_000_000));
    // Act
    const fa = await computeFingerprint(a, 10_000_000);
    const fb = await computeFingerprint(b, 10_000_000);
    // Assert
    expect(fa).toEqual({ sizeBytes: 3_000_000, headTailSha256: expect.stringMatching(/^[0-9a-f]{64}$/), durationUs: 10_000_000 });
    expect(await fingerprintKey(fa)).toBe(await fingerprintKey(fb));
    expect(await fingerprintKey(fa)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('test_fingerprint_size_change_changes_key', async () => {
    // Arrange
    const original = data(3_000_000);
    const a = file('a.mp4', original);
    const grown = file('b.mp4', Buffer.concat([original, Buffer.from([1])]));
    // Act
    const keyA = await fingerprintKey(await computeFingerprint(a, 1));
    const keyB = await fingerprintKey(await computeFingerprint(grown, 1));
    // Assert
    expect(keyA).not.toBe(keyB);
  });

  it('test_fingerprint_tail_and_head_byte_changes_change_key_but_duration_does_not', async () => {
    // Arrange
    const base = data(5_000_000);
    const tail = Buffer.from(base);
    flip(tail, tail.length - 10);
    const head = Buffer.from(base);
    flip(head, 5);
    // Act
    const key = async (name: string, bytes: Buffer, durationUs: number): Promise<string> => fingerprintKey(await computeFingerprint(file(name, bytes), durationUs));
    const [k0, kTail, kHead, kDur] = [await key('0', base, 1), await key('t', tail, 1), await key('h', head, 1), await key('d', base, 999)];
    // Assert
    expect(new Set([k0, kTail, kHead]).size).toBe(3);
    expect(kDur).toBe(k0);
  });

  it('test_fingerprint_file_smaller_than_head_plus_tail_hashes_whole_file_once', async () => {
    // Arrange
    const small = file('small.m4a', data(1000));
    // Act
    const fp = await computeFingerprint(small, 5);
    // Assert
    expect(fp.sizeBytes).toBe(1000);
    expect(fp.headTailSha256).toMatch(/^[0-9a-f]{64}$/);
  });

  it('test_fingerprint_directory_or_missing_path_rejects', async () => {
    // Arrange + Act + Assert
    await expect(computeFingerprint(dir, 1)).rejects.toThrow();
    await expect(computeFingerprint(join(dir, 'nope.mp4'), 1)).rejects.toThrow();
  });

  it('test_fingerprint_fifo_is_rejected_without_blocking_a_thread', async () => {
    // Arrange: audit S-05, open() of a FIFO without O_NONBLOCK waits for a writer and pins a libuv thread (4 of them freeze main)
    const fifo = join(dir, 'pipe.mp4');
    execFileSync('mkfifo', [fifo]);
    // Act
    const verdict = await Promise.race([computeFingerprint(fifo, 1).then(() => 'resolved', () => 'rejected'), new Promise<string>((r) => setTimeout(() => r('blocked'), 1500))]);
    closeSync(openSync(fifo, constants.O_RDWR)); // releases the reader if the implementation blocked, so the test cannot leak a thread
    // Assert
    expect(verdict).toBe('rejected');
  });

  it('test_fingerprint_symlink_is_rejected_not_followed', async () => {
    // Arrange: the path guard hands out canonical paths, a symlink here means it changed after the check
    const target = file('real.mp4', data(100));
    const link = join(dir, 'link.mp4');
    symlinkSync(target, link);
    // Act + Assert
    await expect(computeFingerprint(link, 1)).rejects.toThrow();
  });
});
