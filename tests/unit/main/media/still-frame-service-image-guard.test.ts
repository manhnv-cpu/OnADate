// Audit T-111 p04 S-01: media:stillFrame takes the asset (kind included) from the renderer. Before any ffmpeg starts, main checks that the
// kind agrees with the file's extension and that a picture passes the import's 64 MiB + header check. The fake ffmpeg would answer with
// bytes, so a spawn would show up in runs().
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IMAGE_SOURCE_DURATION_US } from '@shared/project/asset-kinds';
import type { MediaAsset } from '@shared/project/project-types';
import { createStillFrameService } from '../../../../src/main/media/still-frame-service';
import { allowRead, clearGrants } from '../../../../src/main/security/path-guard';
import { makeAsset } from '../../../support/project-builder';
import { makeFakeBin } from '../jobs/fake-bin';
import type { FakeBin } from '../jobs/fake-bin';

let dir = '';
let bin: FakeBin | null = null;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-still-img-')))));
afterEach(() => {
  clearGrants();
  bin?.cleanup();
  bin = null;
  rmSync(dir, { recursive: true, force: true });
});

const granted = (name: string, bytes: Uint8Array | string): string => {
  const path = allowRead(join(dir, name));
  writeFileSync(path, bytes);
  return path;
};
const image = (originalPath: string): MediaAsset =>
  makeAsset({ kind: 'image', originalPath, probe: { durationUs: IMAGE_SOURCE_DURATION_US, width: 16, height: 16, isVfr: false, rotation: 0, videoCodec: 'png', hasAudio: false } });
function service() {
  bin = makeFakeBin({ ffmpeg: ['--mode=stdout-bytes', '--bytes=16'] });
  return createStillFrameService({ binPath: () => bin?.ffmpeg ?? '' });
}
const req = (asset: MediaAsset) => ({ asset, sourceUs: 1_000_000, fps: 30 as const, width: 2, height: 2 });

describe('stillFrameService image guard', () => {
  it('test_stillFrame_image_kind_on_mp4_path_is_refused_without_spawn', async () => {
    // Arrange: a renderer (or a crafted project) calls a granted .mp4 an image, and a .jpg a video
    const s = service();
    const mp4 = granted('clip.mp4', 'not really media');
    const jpg = granted('pic.jpg', Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
    // Act
    const imageOnMp4 = await s.render(req(image(mp4)));
    const videoOnJpg = await s.render(req(makeAsset({ originalPath: jpg })));
    // Assert
    for (const r of [imageOnMp4, videoOnJpg]) expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'kind-mismatch' } } });
    expect(s.runs()).toBe(0);
  });

  it('test_stillFrame_image_bomb_header_is_image_too_large_without_spawn', async () => {
    // Arrange: PNG signature + IHDR declaring 30000x30000
    const s = service();
    const head = Buffer.alloc(33);
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(head, 0);
    head.write('IHDR', 12, 'latin1');
    head.writeUInt32BE(30_000, 16);
    head.writeUInt32BE(30_000, 20);
    // Act
    const r = await s.render(req(image(granted('bomb.png', head))));
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'MEDIA_UNSUPPORTED', details: { reason: 'image-too-large' } } });
    expect(s.runs()).toBe(0);
  });
});
