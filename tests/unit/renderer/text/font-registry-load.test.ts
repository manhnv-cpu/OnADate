// ensureFontsLoaded (code review L7): when one of the six files fails to load, nothing is added to `document.fonts`, and the retry adds
// each face exactly once. FontFace and document.fonts are fakes; the module is re-imported per test so its "loading" state is fresh.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let failNext = 0;
const added: string[] = [];
class FakeFontFace {
  constructor(public family: string, public source: string, public descriptors: { weight: string }) {}
  async load(): Promise<this> {
    if (failNext > 0) {
      failNext -= 1;
      throw new Error('network');
    }
    return this;
  }
}
beforeEach(() => {
  failNext = 0;
  added.length = 0;
  vi.resetModules();
  vi.stubGlobal('FontFace', FakeFontFace);
  vi.stubGlobal('document', { fonts: { add: (f: FakeFontFace) => void added.push(`${f.family}/${f.descriptors.weight}`) } });
});
afterEach(() => vi.unstubAllGlobals());

const load = async () => (await import('../../../../src/renderer/text-rasterizer/font-registry')).ensureFontsLoaded;

describe('ensureFontsLoaded', () => {
  it('test_fontRegistry_one_failed_file_adds_no_face_and_the_retry_adds_each_face_once', async () => {
    // Arrange: the first of the six loads fails once
    const ensureFontsLoaded = await load();
    failNext = 1;
    // Act
    const first = await ensureFontsLoaded().then(() => 'ok', () => 'rejected');
    const afterFailure = [...added];
    await ensureFontsLoaded();
    // Assert: the failed attempt rejected and left document.fonts alone; the retry added the six faces, none twice
    expect(first).toBe('rejected');
    expect(afterFailure).toEqual([]);
    expect(added).toHaveLength(6);
    expect(new Set(added).size).toBe(6);
  });

  it('test_fontRegistry_loads_once_and_later_calls_share_it', async () => {
    // Arrange
    const ensureFontsLoaded = await load();
    // Act
    await Promise.all([ensureFontsLoaded(), ensureFontsLoaded()]);
    await ensureFontsLoaded();
    // Assert
    expect(added).toHaveLength(6);
  });
});
