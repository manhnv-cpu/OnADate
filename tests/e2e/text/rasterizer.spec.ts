// The text rasterizer in the real renderer (bundled fonts, canvas, PNG), through the `textRasterize` test hook.
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { TextStyle } from '../../../src/shared/project/project-types';
import { closeApp, launchApp } from '../support/launch-app';
import type { LaunchedApp } from '../support/launch-app';

interface Raster {
  width: number;
  height: number;
  pngBase64: string;
}
const STYLE: TextStyle = { fontId: 'be-vietnam-pro', sizeRel: 0.06, color: '#FFFFFFFF', background: null, align: 'center', bold: false, outlinePx: 0 };

let launched: LaunchedApp;
test.beforeEach(async () => {
  launched = await launchApp();
  await launched.page.waitForFunction(() => typeof window.__betoTest?.textRasterize === 'function', undefined, { timeout: 15_000 });
});
test.afterEach(async () => {
  await closeApp(launched);
});

const raster = (page: Page, text: string, style: Partial<TextStyle> = {}, frame: [number, number] = [1920, 1080]): Promise<Raster | null> =>
  page.evaluate(([t, s, w, h]) => window.__betoTest?.textRasterize?.(t, s, w, h), [text, { ...STYLE, ...style }, frame[0], frame[1]] as const) as Promise<Raster | null>;

/** Width and height written in the IHDR chunk of the PNG (what main compares with the declared size). */
const ihdr = (r: Raster): { signature: string; width: number; height: number } => {
  const bytes = Buffer.from(r.pngBase64, 'base64');
  return { signature: bytes.subarray(0, 8).toString('hex'), width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

test('test_rasterizer_vietnamese_diacritic_glyph_taller_than_ascii', async () => {
  // Arrange + Act: the same font and size, a capital with stacked tone marks and a plain capital
  const tall = await raster(launched.page, 'Ặ');
  const plain = await raster(launched.page, 'A');
  // Assert: the picture is cropped to the ink, so the marks make it taller; both sizes are even
  expect(tall).not.toBeNull();
  expect(plain).not.toBeNull();
  expect(tall?.height ?? 0).toBeGreaterThan(plain?.height ?? 0);
  expect([tall?.width, tall?.height, plain?.width, plain?.height].every((n) => (n ?? 1) % 2 === 0)).toBe(true);
});

test('test_rasterizer_same_input_same_png_bytes', async () => {
  // Arrange + Act
  const a = await raster(launched.page, 'Xin chào các bạn', { outlinePx: 2, background: '#00000099' });
  const b = await raster(launched.page, 'Xin chào các bạn', { outlinePx: 2, background: '#00000099' });
  // Assert: byte for byte (a font that was not loaded yet would show up here as different bytes)
  expect(a?.pngBase64.length ?? 0).toBeGreaterThan(100);
  expect(a?.pngBase64).toBe(b?.pngBase64);
});

test('test_rasterizer_blank_text_returns_null', async () => {
  expect(await raster(launched.page, '')).toBeNull();
  expect(await raster(launched.page, '  \n ​ ')).toBeNull();
});

test('test_rasterizer_each_bundled_font_and_weight_draws_a_different_picture', async () => {
  // Arrange + Act: six styles of the same words; a font that failed to load would repeat the fallback picture
  const styles: Partial<TextStyle>[] = [
    { fontId: 'be-vietnam-pro' },
    { fontId: 'be-vietnam-pro', bold: true },
    { fontId: 'noto-sans' },
    { fontId: 'noto-sans', bold: true },
    { fontId: 'noto-serif' },
    { fontId: 'noto-serif', bold: true },
  ];
  const pictures: string[] = [];
  for (const s of styles) pictures.push((await raster(launched.page, 'Việt Nam ơi', s))?.pngBase64 ?? '');
  // Assert
  expect(new Set(pictures).size).toBe(6);
  expect(pictures.every((p) => p.length > 100)).toBe(true);
});

test('test_rasterizer_png_header_matches_the_declared_size_and_fits_the_frame', async () => {
  // Arrange + Act: a long line that has to wrap, in a 720p frame, and a font size that cannot fit a 9:16 frame in one line
  const wrapped = await raster(launched.page, 'Một dòng chữ rất dài '.repeat(12), {}, [1280, 720]);
  const huge = await raster(launched.page, 'WWWWWWWW', { sizeRel: 1 }, [1080, 1920]);
  // Assert: signature + IHDR agree with width/height (checkRasters in main), and nothing is bigger than its frame
  for (const [r, frame] of [[wrapped, [1280, 720]], [huge, [1080, 1920]]] as const) {
    expect(r).not.toBeNull();
    if (!r) continue;
    expect(ihdr(r)).toEqual({ signature: '89504e470d0a1a0a', width: r.width, height: r.height });
    expect(r.width).toBeLessThanOrEqual(frame[0]);
    expect(r.height).toBeLessThanOrEqual(frame[1]);
  }
  expect(wrapped?.width ?? 0).toBeLessThanOrEqual(1280 * 0.9 + 4); // wrapped at 90% (+ the 1 px margins, even rounding)
});

test('test_rasterizer_font_size_is_size_rel_times_frame_height', async () => {
  // Arrange + Act: the same text at 1080p and at half the frame height
  const full = await raster(launched.page, 'Hello', { sizeRel: 0.1 }, [1920, 1080]);
  const half = await raster(launched.page, 'Hello', { sizeRel: 0.1 }, [960, 540]);
  // Assert: half the font size gives about half the picture (rounding to even and the 1 px margins allow a few px)
  expect(Math.abs((full?.height ?? 0) / 2 - (half?.height ?? 0))).toBeLessThanOrEqual(3);
  expect(Math.abs((full?.width ?? 0) / 2 - (half?.width ?? 0))).toBeLessThanOrEqual(3);
});
