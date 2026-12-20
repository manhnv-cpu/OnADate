// Picture checks main runs before ANY ffmpeg/ffprobe reads a file (T-111; audit p04 S-01). Shared by the import probe, export:start
// and media:stillFrame: the project file and the renderer's request are untrusted (an asset `kind` can be forged, a file swapped
// after import), so the kind must agree with the extension and a picture must pass the 64 MiB + header (magic, <= 50 MP) check
// again on the bytes on disk now. The export/still-frame input has no `-max_pixels` (a refused decode loops until the watchdog).
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { MediaAsset } from '@shared/project/project-types';
import { logCode } from '../jobs/error-code';
import { log } from '../logging/logger';
import { IMAGE_HEAD_BYTES, IMAGE_MAX_BYTES, checkImageHeader, imageCodecOf, imageTooLarge } from './image-probe';
import type { ImageCodec } from './image-probe';

/** NOFOLLOW: no symlink swap after the path check; NONBLOCK: a FIFO never pins a thread (as fingerprint.ts). */
const OPEN_FLAGS = constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK;

/** Size cap and the first IMAGE_HEAD_BYTES of a picture, checked by checkImageHeader. Nothing is spawned for a refused file. */
export async function checkImageFile(path: string, codec: ImageCodec): Promise<Result<unknown>> {
  try {
    const handle = await open(path, OPEN_FLAGS);
    try {
      const stat = await handle.stat();
      if (!stat.isFile()) return fail('MEDIA_PROBE_FAILED', 'This file could not be read as a picture', { reason: 'invalid-data' });
      if (stat.size > IMAGE_MAX_BYTES) return imageTooLarge();
      const head = Buffer.alloc(Math.min(stat.size, IMAGE_HEAD_BYTES));
      const { bytesRead } = await handle.read(head, 0, head.length, 0);
      return checkImageHeader(head.subarray(0, bytesRead), codec);
    } finally {
      await handle.close();
    }
  } catch (err) {
    const code = logCode(err);
    if (code === 'ENOENT' || code === 'ENOTDIR') return fail('MEDIA_NOT_FOUND', 'The file could not be found', { reason: 'no-such-file' });
    if (code === 'EACCES' || code === 'EPERM') return fail('MEDIA_NOT_FOUND', 'The file could not be opened', { reason: 'permission-denied' });
    log.warn('picture could not be opened', { code }); // ELOOP (a symlink, O_NOFOLLOW), EMFILE...: review L-1, the cause is kept
    return fail('MEDIA_NOT_FOUND', 'The file could not be opened', { reason: 'open-failed' });
  }
}

/**
 * Before a stored asset reaches ffmpeg: `kind === 'image'` exactly when the extension is a picture BETO imports (image2 picks the
 * decoder from the extension, so a mismatch is a forged project), then checkImageFile for a picture. Video/audio pass unchanged.
 */
export async function checkAssetFile(kind: MediaAsset['kind'], path: string): Promise<Result<unknown>> {
  const codec = imageCodecOf(path);
  if ((kind === 'image') !== (codec !== null)) return fail('MEDIA_UNSUPPORTED', 'A media file does not match its kind in the project', { reason: 'kind-mismatch' });
  return codec ? checkImageFile(path, codec) : ok(null);
}
