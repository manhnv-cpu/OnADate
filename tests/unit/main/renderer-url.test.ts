import { describe, expect, it } from 'vitest';
import { resolveRendererDevUrl } from '../../../src/main/window/renderer-url';

describe('rendererUrl', () => {
  it('test_rendererUrl_unpackaged_honours_ELECTRON_RENDERER_URL', () => {
    expect(resolveRendererDevUrl(false, { ELECTRON_RENDERER_URL: 'http://localhost:5173' })).toBe('http://localhost:5173');
  });

  it('test_rendererUrl_packaged_ignores_ELECTRON_RENDERER_URL', () => {
    expect(resolveRendererDevUrl(true, { ELECTRON_RENDERER_URL: 'https://evil.example/' })).toBeUndefined();
  });

  it('test_rendererUrl_unset_or_empty_returns_undefined', () => {
    expect(resolveRendererDevUrl(false, {})).toBeUndefined();
    expect(resolveRendererDevUrl(false, { ELECTRON_RENDERER_URL: '' })).toBeUndefined();
  });
});
