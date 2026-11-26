// Frame index painted as 16 black/white blocks in a top band. It is read back from block brightness (no OCR),
// so it survives scaling and lossy compression. MSB first: block 0 = bit 15.
export const FRAME_CODE_BITS = 16;
const MAX_CODE = 2 ** FRAME_CODE_BITS - 1;
const THRESHOLD = 126; // midpoint of both full range (0..255) and limited range (16..235)

export const bandHeight = (height) => Math.max(8, Math.round(height * 0.1));
const blockEdge = (i, width) => Math.round((i * width) / FRAME_CODE_BITS);

let cache = { key: '', base: null };

/** Static picture below the band: colour ramps, so the clip is not a flat still. Cached per size. */
function baseFrame(width, height) {
  const key = `${width}x${height}`;
  if (cache.key === key) return cache.base;
  const base = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const o = (y * width + x) * 3;
      base[o] = 64 + Math.floor((x * 128) / width);
      base[o + 1] = 64 + Math.floor((y * 128) / height);
      base[o + 2] = 128;
    }
  }
  cache = { key, base };
  return base;
}

/** rgb24 frame for index n: base picture + moving stripe (changes every frame) + the 16-block code. */
export function encodeFrameCodeRgb(n, width, height) {
  if (!Number.isInteger(n) || n < 0 || n > MAX_CODE) throw new RangeError(`frame code must be an integer in 0..${MAX_CODE}, got ${n}`);
  const frame = Buffer.from(baseFrame(width, height));
  const band = bandHeight(height);
  const stripeW = Math.max(4, Math.floor(width / 80));
  const stripeX = (n * 7) % (width - stripeW);
  for (let y = band; y < height; y += 1) {
    frame.fill(235, (y * width + stripeX) * 3, (y * width + stripeX + stripeW) * 3);
  }
  for (let i = 0; i < FRAME_CODE_BITS; i += 1) {
    const value = (n >> (FRAME_CODE_BITS - 1 - i)) & 1 ? 255 : 0;
    const x0 = blockEdge(i, width);
    const x1 = blockEdge(i + 1, width);
    for (let y = 0; y < band; y += 1) frame.fill(value, (y * width + x0) * 3, (y * width + x1) * 3);
  }
  return frame;
}

/** Reads the frame index from an 8-bit gray plane (width*height bytes). */
export function decodeFrameCode(gray, width, height) {
  if (gray.length !== width * height) throw new RangeError(`gray plane is ${gray.length} bytes, expected ${width * height}`);
  const band = bandHeight(height);
  const y0 = Math.floor(band * 0.25);
  const y1 = Math.ceil(band * 0.75);
  let code = 0;
  for (let i = 0; i < FRAME_CODE_BITS; i += 1) {
    const bx0 = blockEdge(i, width);
    const bx1 = blockEdge(i + 1, width);
    const margin = Math.floor((bx1 - bx0) * 0.25);
    let sum = 0;
    let count = 0;
    for (let y = y0; y < y1; y += 1) {
      for (let x = bx0 + margin; x < bx1 - margin; x += 1) {
        sum += gray[y * width + x];
        count += 1;
      }
    }
    code = (code << 1) | (sum / count >= THRESHOLD ? 1 : 0);
  }
  return code;
}
