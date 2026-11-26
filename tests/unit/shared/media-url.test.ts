import { describe, expect, it } from 'vitest';
import { fromMediaUrl, toMediaUrl } from '@shared/media-url';
import { ASSET_DRAG_MIME } from '@shared/dnd-mime';

describe('mediaUrl', () => {
  it.each([
    ['/Users/an/Movies/clip.mp4'],
    ['/Users/an/My Videos/chuyến đi #1 (50%).mp4'],
    ['/tmp/a?b=c&d.mov'],
  ])('test_mediaUrl_roundtrip_%s_returns_same_path', (abs) => {
    // Arrange + Act
    const url = toMediaUrl(abs);
    // Assert
    expect(url.startsWith('beto-media://local/')).toBe(true);
    expect(url).not.toMatch(/[?#\s]/);
    expect(fromMediaUrl(url)).toBe(abs);
  });

  it('test_mediaUrl_fromMediaUrl_other_scheme_throws', () => {
    expect(() => fromMediaUrl('https://local/etc/passwd')).toThrow(/beto-media/);
  });

  it('test_mediaUrl_fromMediaUrl_other_host_throws', () => {
    expect(() => fromMediaUrl('beto-media://evil/etc/passwd')).toThrow();
  });

  it('test_mediaUrl_fromMediaUrl_dot_dot_segment_throws', () => {
    expect(() => fromMediaUrl('beto-media://local/Users/an/../../etc/passwd')).toThrow(/path/);
    expect(() => fromMediaUrl('beto-media://local/Users/an/%2e%2e/etc')).toThrow(/path/);
  });

  it('test_mediaUrl_fromMediaUrl_encoded_slash_or_backslash_in_segment_throws', () => {
    expect(() => fromMediaUrl('beto-media://local/a/..%2F..%2Fetc/passwd')).toThrow(/path/);
    expect(() => fromMediaUrl('beto-media://local/a%2Fb/c')).toThrow(/path/);
    expect(() => fromMediaUrl('beto-media://local/a%5Cb/c')).toThrow(/path/);
  });

  it('test_mediaUrl_fromMediaUrl_empty_segment_double_slash_throws', () => {
    expect(() => fromMediaUrl('beto-media://local//etc/passwd')).toThrow(/path/);
    expect(() => fromMediaUrl('beto-media://local/a//b')).toThrow(/path/);
  });

  it('test_mediaUrl_fromMediaUrl_root_only_throws', () => {
    expect(() => fromMediaUrl('beto-media://local/')).toThrow(/path/);
  });

  it('test_mediaUrl_toMediaUrl_relative_path_throws', () => {
    expect(() => toMediaUrl('relative/clip.mp4')).toThrow(/absolute/);
  });

  it('test_dndMime_asset_drag_mime_is_contract_value', () => {
    expect(ASSET_DRAG_MIME).toBe('application/x-beto-asset-id');
  });
});
