// Tests for the still-image fixture builders (T-111): EXIF APP1 injection and the ffmpeg arguments of each image.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listFixtureSpecs } from './fixture-specs.mjs';
import { addSecondSof, buildImageArgs, injectExifOrientation } from './image-fixtures.mjs';

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x4a, 0x46, 0xff, 0xd9]); // SOI, a 2-byte APP0 payload, EOI
const spec = (name) => listFixtureSpecs().find((s) => s.name === name);

test('test_imageFixtures_injectExifOrientation_puts_exif_app1_right_after_soi', () => {
  // Arrange + Act
  const out = injectExifOrientation(JPEG, 6);
  // Assert: FF D8, then FF E1 <len> "Exif\0\0" "MM\0*" offset 8, one IFD0 entry 0x0112 SHORT 1 = 6, then the original bytes
  assert.deepEqual([...out.subarray(0, 4)], [0xff, 0xd8, 0xff, 0xe1]);
  const len = out.readUInt16BE(4);
  assert.equal(out.subarray(6, 12).toString('latin1'), 'Exif\0\0');
  const tiff = out.subarray(12, 4 + len);
  assert.equal(tiff.subarray(0, 4).toString('latin1'), 'MM\0*');
  assert.equal(tiff.readUInt32BE(4), 8);
  assert.equal(tiff.readUInt16BE(8), 1);
  assert.deepEqual([tiff.readUInt16BE(10), tiff.readUInt16BE(12), tiff.readUInt32BE(14), tiff.readUInt16BE(18)], [0x0112, 3, 1, 6]);
  assert.deepEqual([...out.subarray(4 + len)], [...JPEG.subarray(2)]);
});

test('test_imageFixtures_injectExifOrientation_refuses_non_jpeg_and_bad_value', () => {
  // Arrange + Act + Assert
  assert.throws(() => injectExifOrientation(Buffer.from('not a jpeg'), 6), /not a JPEG/);
  assert.throws(() => injectExifOrientation(JPEG, 9), /orientation/);
});

test('test_imageFixtures_buildImageArgs_exif6_marker_is_at_the_stored_bottom_left', () => {
  // Arrange: Orientation 6 turns the stored picture 90 degrees clockwise, so the stored bottom-left becomes the displayed top-left
  const s = spec('img-portrait-exif6-4000x3000.jpg');
  // Act
  const args = buildImageArgs(s, '/out/x.jpg');
  // Assert
  const graph = args[args.indexOf('-filter_complex') + 1];
  assert.match(graph, /color=c=0x808080:s=4000x3000/);
  assert.match(graph, /overlay=x=0:y=2600/);
  assert.deepEqual(args.slice(-5), ['-frames:v', '1', '-update', '1', '/out/x.jpg']);
  assert.ok(args.includes('mjpeg'));
});

test('test_imageFixtures_buildImageArgs_png_keeps_alpha_and_sizes_match_specs', () => {
  // Arrange + Act
  const png = buildImageArgs(spec('img-square-alpha.png'), '/out/a.png');
  const big = buildImageArgs(spec('img-too-large-9000x6000.jpg'), '/out/b.jpg');
  // Assert
  assert.ok(png.includes('rgba') && png.includes('png'));
  for (const args of [png, big]) assert.match(args.join(' '), /-fflags \+bitexact .*-map_metadata -1/); // same bytes for the same params
  assert.match(png.join(' '), /1000x1000/);
  assert.match(big.join(' '), /9000x6000/);
});

test('test_imageFixtures_addSecondSof_copies_sof0_right_after_it_with_the_new_marker_and_size', () => {
  // Arrange: SOI, APP0 (2-byte payload), SOF0 16x16 with 1 component, SOS
  const sof0 = [0xff, 0xc0, 0, 11, 8, 0, 16, 0, 16, 1, 1, 0x11, 0];
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0x4a, 0x46, ...sof0, 0xff, 0xda, 0, 2]);
  // Act
  const out = addSecondSof(jpeg, { marker: 0xc0, width: 16000, height: 16000 });
  const ls = addSecondSof(jpeg, { marker: 0xf7, width: 16, height: 16 });
  // Assert: the first SOF0 is untouched, the copy follows it, everything after is kept
  assert.deepEqual([...out.subarray(0, 21)], [...jpeg.subarray(0, 21)]);
  assert.deepEqual([...out.subarray(21, 34)], [0xff, 0xc0, 0, 11, 8, 0x3e, 0x80, 0x3e, 0x80, 1, 1, 0x11, 0]);
  assert.deepEqual([...out.subarray(34)], [0xff, 0xda, 0, 2]);
  assert.deepEqual([...ls.subarray(21, 23)], [0xff, 0xf7]);
  assert.throws(() => addSecondSof(Buffer.from([0xff, 0xd8, 0xff, 0xda, 0, 2]), { marker: 0xc0, width: 1, height: 1 }), /no SOF0/);
});
