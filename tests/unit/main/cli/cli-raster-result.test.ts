// The hidden page of `beto-cli render` is our own code but still a renderer: what it sends back is shape-checked before it becomes
// ExportRequest.rasters (export-service's checkRasters then checks refs, PNG header and size caps), and only that page may ask for the job.
import { describe, expect, it } from 'vitest';
import { isCliRasterSender, parseCliRasterResult } from '../../../../src/main/cli/cli-raster-result';

const png = new Uint8Array([137, 80, 78, 71]);
const item = { refId: '00000000-0000-4000-8000-000000000001', png, width: 10, height: 20 };

describe('cliRasterResult', () => {
  it('test_cliRasterResult_good_pictures_come_back_typed', () => {
    // Arrange + Act
    const r = parseCliRasterResult({ ok: true, rasters: [item] });
    // Assert
    expect(r).toEqual({ ok: true, rasters: [item] });
  });

  it('test_cliRasterResult_status_word_of_the_page_is_kept', () => {
    expect(parseCliRasterResult({ ok: false, reason: 'RASTER_EMPTY' })).toEqual({ ok: false, reason: 'RASTER_EMPTY' });
  });

  it('test_cliRasterResult_free_text_reason_becomes_RASTER_FAILED', () => {
    // a message could quote the user's text or a path
    expect(parseCliRasterResult({ ok: false, reason: 'cannot draw "my secret" in /Users/ann' })).toEqual({ ok: false, reason: 'RASTER_FAILED' });
  });

  it.each([
    ['null', null],
    ['a string', 'ok'],
    ['no ok flag', { rasters: [] }],
    ['rasters not an array', { ok: true, rasters: 'x' }],
    ['an item without refId', { ok: true, rasters: [{ ...item, refId: 7 }] }],
    ['png not bytes', { ok: true, rasters: [{ ...item, png: 'AAAA' }] }],
    ['a width that is not a positive integer', { ok: true, rasters: [{ ...item, width: 0.5 }] }],
    ['a height that is not a number', { ok: true, rasters: [{ ...item, height: '20' }] }],
  ])('test_cliRasterResult_malformed_%s_is_RASTER_FAILED', (_name, value) => {
    expect(parseCliRasterResult(value)).toEqual({ ok: false, reason: 'RASTER_FAILED' });
  });

  it('test_cliRasterResult_more_pictures_than_expected_is_refused', () => {
    // Arrange: the host knows how many pictures the project needs
    const two = { ok: true, rasters: [item, { ...item, refId: '00000000-0000-4000-8000-000000000002' }] };
    // Act + Assert
    expect(parseCliRasterResult(two, 1)).toEqual({ ok: false, reason: 'RASTER_FAILED' });
    expect(parseCliRasterResult(two, 2)).toEqual({ ok: true, rasters: two.rasters });
  });

  it('test_cliRasterSender_only_the_hidden_window_on_the_raster_page_is_trusted', () => {
    // Arrange
    const page = 'app://beto/cli-raster/cli-raster.html';
    // Act + Assert
    expect(isCliRasterSender({ senderId: 3, windowId: 3, frameUrl: page })).toBe(true);
    expect(isCliRasterSender({ senderId: 4, windowId: 3, frameUrl: page })).toBe(false); // another webContents
    expect(isCliRasterSender({ senderId: 3, windowId: 3, frameUrl: 'app://beto/index.html' })).toBe(false); // right window, other page
    expect(isCliRasterSender({ senderId: 3, windowId: 3, frameUrl: 'https://evil.example/cli-raster/cli-raster.html' })).toBe(false);
    expect(isCliRasterSender({ senderId: 3, windowId: 3, frameUrl: 'app://beto:8080/cli-raster/cli-raster.html' })).toBe(false);
    expect(isCliRasterSender({ senderId: 3, windowId: 3, frameUrl: undefined })).toBe(false);
    expect(isCliRasterSender({ senderId: 3, windowId: 3, frameUrl: 'not a url' })).toBe(false);
  });
});
