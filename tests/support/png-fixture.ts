// A real, valid PNG made in memory: signature, IHDR, one IDAT, IEND. 8-bit RGBA, no interlace.
// Pure TypeScript on purpose (no node:zlib, no dependency): tsconfig.web.json type-checks tests/support without Node types. The IDAT
// is a zlib stream of STORED (uncompressed) deflate blocks, which every decoder accepts; the picture is as big as its pixels.
// Used where a test needs picture bytes that main's raster check and ffmpeg both accept (a text picture in an export request).

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_STORED_BLOCK = 0xffff;

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array): number {
  if (crcTable === null) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const b of bytes) crc = (crcTable[(crc ^ b) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  for (const v of bytes) {
    a = (a + v) % 65521;
    b = (b + a) % 65521;
  }
  return ((b << 16) | a) >>> 0;
}

const join = (parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};
const u32 = (n: number): Uint8Array => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255]);

function chunk(type: string, data: Uint8Array): Uint8Array {
  const body = join([new Uint8Array([...type].map((ch) => ch.charCodeAt(0))), data]);
  return join([u32(data.length), body, u32(crc32(body))]);
}

/** zlib header, stored blocks of at most 65535 bytes, Adler-32. */
function zlibStored(raw: Uint8Array): Uint8Array {
  const parts: Uint8Array[] = [new Uint8Array([0x78, 0x01])];
  for (let at = 0; at < raw.length; at += MAX_STORED_BLOCK) {
    const block = raw.subarray(at, at + MAX_STORED_BLOCK);
    const last = at + MAX_STORED_BLOCK >= raw.length ? 1 : 0;
    parts.push(new Uint8Array([last, block.length & 255, block.length >>> 8, ~block.length & 255, (~block.length >>> 8) & 255]), block);
  }
  parts.push(u32(adler32(raw)));
  return join(parts);
}

export function solidPng(width: number, height: number, rgba: [number, number, number, number]): Uint8Array {
  const header = join([u32(width), u32(height), new Uint8Array([8, 6, 0, 0, 0])]); // 8 bits, colour type 6 (RGBA), deflate, adaptive filter, no interlace
  const stride = 1 + width * 4; // filter byte 0 (None) + pixels
  const raw = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) raw.set(rgba, y * stride + 1 + x * 4);
  return join([new Uint8Array(SIGNATURE), chunk('IHDR', header), chunk('IDAT', zlibStored(raw)), chunk('IEND', new Uint8Array(0))]);
}
