// The renderer end of media:stillFrame (phase 09a, review Low 5): what comes back is checked against what was asked before it becomes
// a bitmap, so a reply of another size can never be drawn full-frame as if it were the right picture.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { makeAsset } from '../../../support/project-builder';

const invoke = vi.fn();
vi.mock('../../../../src/renderer/api', () => ({ api: { invoke: (...a: unknown[]) => invoke(...a) } }));

const created: { width: number; height: number; options: unknown }[] = [];
class FakeImageData {
  constructor(readonly data: Uint8ClampedArray, readonly width: number, readonly height: number) {}
}
beforeEach(() => {
  invoke.mockReset();
  created.length = 0;
  vi.stubGlobal('ImageData', FakeImageData);
  vi.stubGlobal('createImageBitmap', async (img: FakeImageData, options: unknown) => (created.push({ width: img.width, height: img.height, options }), { width: img.width, height: img.height, close: () => undefined }));
});

const asked = (width: number, height: number): StillRequest => ({ asset: makeAsset(), sourceUs: 1_000_000, fps: 30, width, height });
const reply = (width: number, height: number, bytes = width * height * 4) => ({ ok: true, data: { width, height, rgba: new Uint8Array(bytes) } });

describe('fetchStill (renderer end of media:stillFrame)', () => {
  it('test_fetchStill_reply_of_the_size_asked_becomes_an_unpremultiplied_unconverted_bitmap', async () => {
    // Arrange
    const { fetchStill } = await import('../../../../src/renderer/features/preview/use-preview-engine');
    invoke.mockResolvedValue(reply(4, 2));
    // Act
    const bitmap = await fetchStill(asked(4, 2));
    // Assert: the export's own pixels, as they are
    expect([bitmap.width, bitmap.height]).toEqual([4, 2]);
    expect(created[0]?.options).toEqual({ premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
  });

  it('test_fetchStill_reply_of_another_size_than_asked_is_refused_even_when_its_bytes_add_up', async () => {
    // Arrange: 4 x 2 was asked, main (or a bug) answers 2 x 4: the same 32 bytes
    const { fetchStill } = await import('../../../../src/renderer/features/preview/use-preview-engine');
    invoke.mockResolvedValue(reply(2, 4));
    // Act
    const outcome = fetchStill(asked(4, 2)).then(() => 'bitmap', (e: Error) => e.message);
    // Assert
    expect(await outcome).toBe('PREVIEW_STILL_BAD_PAYLOAD');
    expect(created).toEqual([]);
  });

  it('test_fetchStill_reply_with_the_wrong_byte_count_is_refused', async () => {
    // Arrange
    const { fetchStill } = await import('../../../../src/renderer/features/preview/use-preview-engine');
    invoke.mockResolvedValue(reply(4, 2, 31));
    // Act
    const outcome = fetchStill(asked(4, 2)).then(() => 'bitmap', (e: Error) => e.message);
    // Assert
    expect(await outcome).toBe('PREVIEW_STILL_BAD_PAYLOAD');
  });

  it('test_fetchStill_typed_error_reply_throws_its_code_only', async () => {
    // Arrange
    const { fetchStill } = await import('../../../../src/renderer/features/preview/use-preview-engine');
    invoke.mockResolvedValue({ ok: false, error: { code: 'MEDIA_NOT_FOUND', message: 'A media file of the project is not available', details: { reason: 'missing' } } });
    // Act
    const outcome = fetchStill(asked(4, 2)).then(() => 'bitmap', (e: Error) => e.message);
    // Assert
    expect(await outcome).toBe('MEDIA_NOT_FOUND');
  });
});
