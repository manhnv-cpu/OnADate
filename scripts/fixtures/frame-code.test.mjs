// Tests for scripts/fixtures/frame-code.mjs: a 16-bit frame index painted as black/white blocks in the top band.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRAME_CODE_BITS, encodeFrameCodeRgb, decodeFrameCode } from './frame-code.mjs';

/** BT.709 luma of an rgb24 buffer, mapped to limited range 16..235 like an H.264 round trip would. */
function rgbToLimitedGray(rgb, width, height) {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < width * height; i += 1) {
    const luma = 0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2];
    gray[i] = Math.round(16 + (219 * luma) / 255);
  }
  return gray;
}

/** Plain bilinear downscale of a gray plane (pure JS: unit tests must not need an ffmpeg binary). */
function bilinearScaleGray(src, sw, sh, dw, dh) {
  const dst = new Uint8Array(dw * dh);
  for (let y = 0; y < dh; y += 1) {
    const fy = Math.min(sh - 1, Math.max(0, ((y + 0.5) * sh) / dh - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    for (let x = 0; x < dw; x += 1) {
      const fx = Math.min(sw - 1, Math.max(0, ((x + 0.5) * sw) / dw - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const top = src[y0 * sw + x0] * (1 - (fx - x0)) + src[y0 * sw + x1] * (fx - x0);
      const bottom = src[y1 * sw + x0] * (1 - (fx - x0)) + src[y1 * sw + x1] * (fx - x0);
      dst[y * dw + x] = Math.round(top * (1 - (fy - y0)) + bottom * (fy - y0));
    }
  }
  return dst;
}

function sampledValues() {
  const values = new Set([0, 1, 2, 255, 256, 0x5555, 0xaaaa, 0xff00, 0x00ff, 65534, 65535]);
  for (let bit = 0; bit < FRAME_CODE_BITS; bit += 1) values.add(1 << bit);
  for (let n = 0; n <= 65535; n += 257) values.add(n);
  return [...values];
}

test('test_frameCode_bits_constant_is_16', () => {
  assert.equal(FRAME_CODE_BITS, 16);
});

test('test_frameCode_roundtrip_0_to_65535_sampled_exact', () => {
  // Arrange
  const width = 640;
  const height = 360;
  for (const n of sampledValues()) {
    // Act
    const rgb = encodeFrameCodeRgb(n, width, height);
    const decoded = decodeFrameCode(rgbToLimitedGray(rgb, width, height), width, height);
    // Assert
    assert.equal(rgb.length, width * height * 3);
    assert.equal(decoded, n, `frame ${n}`);
  }
});

test('test_frameCode_decode_after_scale_1080_to_720_exact', () => {
  // Arrange
  const [sw, sh, dw, dh] = [1920, 1080, 1280, 720];
  for (const n of [0, 1, 299, 1800, 0x5555, 0xaaaa, 54321, 65535]) {
    const gray = rgbToLimitedGray(encodeFrameCodeRgb(n, sw, sh), sw, sh);
    // Act
    const scaled = bilinearScaleGray(gray, sw, sh, dw, dh);
    // Assert
    assert.equal(decodeFrameCode(scaled, dw, dh), n, `frame ${n}`);
  }
});

test('test_frameCode_encode_different_frames_differ_below_band_but_same_size', () => {
  // Arrange + Act
  const a = encodeFrameCodeRgb(10, 320, 180);
  const b = encodeFrameCodeRgb(11, 320, 180);
  // Assert: the picture changes every frame, so encoders cannot treat the clip as a still.
  assert.equal(a.length, b.length);
  assert.notDeepEqual(a, b);
});

test('test_frameCode_encode_is_deterministic_for_same_input', () => {
  // Arrange + Act
  const a = encodeFrameCodeRgb(777, 320, 180);
  const b = encodeFrameCodeRgb(777, 320, 180);
  // Assert
  assert.ok(a.equals(b));
});

test('test_frameCode_encode_out_of_range_throws_rangeerror', () => {
  assert.throws(() => encodeFrameCodeRgb(65536, 320, 180), RangeError);
  assert.throws(() => encodeFrameCodeRgb(-1, 320, 180), RangeError);
  assert.throws(() => encodeFrameCodeRgb(1.5, 320, 180), RangeError);
});

test('test_frameCode_decode_wrong_plane_size_throws_rangeerror', () => {
  assert.throws(() => decodeFrameCode(new Uint8Array(10), 320, 180), RangeError);
});
