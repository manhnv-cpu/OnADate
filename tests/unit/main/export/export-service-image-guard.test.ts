// Audit T-111 p04 S-01: export:start re-checks every picture of the project in main before ANY spawn. The project file is untrusted (its
// asset `kind` and probe can be forged, and a file can be swapped after import): kind and extension must agree, and a picture must pass the
// same 64 MiB + header (magic, <= 50 MP) check as import. No ffmpeg `-max_pixels` on the export input (a refused decode loops until the watchdog).
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { IMAGE_SOURCE_DURATION_US } from '@shared/project/asset-kinds';
import type { MediaAsset } from '@shared/project/project-types';
import { allowRead } from '../../../../src/main/security/path-guard';
import { makeAsset, makeClip, makeTrack } from '../../../support/project-builder';
import { solidPng } from '../../../support/png-fixture';
import { ctx, errorOf, request, S, service, stubRunner, tmpEntries, useServiceDirs } from './export-service-harness';

useServiceDirs();

/** PNG signature + IHDR only: enough for the header check, a decompression bomb for a decoder. */
function pngHeader(width: number, height: number): Buffer {
  const b = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]).copy(b, 0);
  b.write('IHDR', 12, 'latin1');
  b.writeUInt32BE(width, 16);
  b.writeUInt32BE(height, 20);
  return b;
}
const granted = (name: string, bytes: Uint8Array): string => {
  const path = allowRead(join(ctx.dir, name));
  writeFileSync(path, bytes);
  return path;
};
/** A project whose one clip uses `asset` (its probe says a harmless 16x16 picture, whatever the file holds). */
function requestWith(asset: MediaAsset) {
  const v = makeTrack('video');
  return request({}, { assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 3 * S })] });
}
const image = (originalPath: string): MediaAsset =>
  makeAsset({ kind: 'image', originalPath, probe: { durationUs: IMAGE_SOURCE_DURATION_US, width: 16, height: 16, isVfr: false, rotation: 0, videoCodec: 'png', hasAudio: false } });

describe('exportService.start image guard', () => {
  it('test_exportStart_image_asset_bomb_header_is_image_too_large_without_spawn', async () => {
    // Arrange: the auditor's case, a 12000x12000 PNG named in a project as a 16x16 image
    const { runner, specs } = stubRunner();
    const bomb = granted('bomb.png', pngHeader(12_000, 12_000));
    // Act
    const r = await service(runner).start(requestWith(image(bomb)));
    // Assert
    expect(errorOf(r)).toMatchObject({ code: 'MEDIA_UNSUPPORTED', details: { reason: 'image-too-large' } });
    expect(specs).toHaveLength(0);
    expect(tmpEntries()).toEqual([]);
  });

  it('test_exportStart_kind_and_extension_disagree_is_kind_mismatch_without_spawn', async () => {
    // Arrange: kind image on the .mp4 of the harness, kind video on a real PNG
    const { runner, specs } = stubRunner();
    const png = granted('pic.png', solidPng(2, 2, [255, 0, 0, 255]));
    // Act
    const imageOnMp4 = await service(runner).start(requestWith(image(ctx.media)));
    const videoOnPng = await service(runner).start(requestWith(makeAsset({ originalPath: png })));
    // Assert
    for (const r of [imageOnMp4, videoOnPng]) expect(errorOf(r)).toMatchObject({ code: 'MEDIA_UNSUPPORTED', details: { reason: 'kind-mismatch' } });
    expect(specs).toHaveLength(0);
  });

  it('test_exportStart_valid_picture_header_is_enqueued', async () => {
    // Arrange: control, a real 2x2 PNG passes the check and the job is queued
    const { runner, specs } = stubRunner();
    const png = granted('ok.png', solidPng(2, 2, [255, 0, 0, 255]));
    // Act
    const r = await service(runner).start(requestWith(image(png)));
    // Assert
    expect(r.ok).toBe(true);
    expect(specs).toHaveLength(1);
  });
});
