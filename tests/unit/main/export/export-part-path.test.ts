// uniquePartPath (audit S-01): the app-owned `.part` name. Pure: `taken` is injected, no file system.
import { describe, expect, it } from 'vitest';
import { uniquePartPath } from '../../../../src/main/export/export-publish';

describe('uniquePartPath', () => {
  it('test_uniquePartPath_hidden_name_next_to_output_with_suffix', async () => {
    // Arrange + Act
    const p = await uniquePartPath('/Users/u/Movies/Trip.MP4', () => 'abcdef012345', async () => false);
    // Assert
    expect(p).toBe('/Users/u/Movies/.Trip.beto-abcdef012345.part.mp4');
  });

  it('test_uniquePartPath_taken_names_are_skipped_in_order', async () => {
    // Arrange
    const draws = ['a', 'b', 'c'];
    const used = new Set(['/d/.x.beto-a.part.mp4', '/d/.x.beto-b.part.mp4']);
    // Act
    const p = await uniquePartPath('/d/x.mp4', () => draws.shift() ?? 'z', async (c) => used.has(c));
    // Assert
    expect(p).toBe('/d/.x.beto-c.part.mp4');
  });

  it('test_uniquePartPath_every_name_taken_returns_null_instead_of_reusing_one', async () => {
    // Arrange + Act
    const p = await uniquePartPath('/d/x.mp4', () => 'same', async () => true);
    // Assert
    expect(p).toBeNull();
  });

  it('test_uniquePartPath_very_long_output_name_stays_below_the_255_byte_file_name_limit', async () => {
    // Arrange + Act
    const p = await uniquePartPath(`/d/${'n'.repeat(250)}.mp4`, () => 'abcdef012345', async () => false);
    // Assert
    expect(Buffer.byteLength((p ?? '').split('/').pop() ?? '')).toBeLessThan(255);
  });
});
