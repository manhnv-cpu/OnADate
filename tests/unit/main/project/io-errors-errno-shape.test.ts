// L-a (review 261115): errnoCode feeds `details.reason` (sent to the renderer and logged), so it may only return an errno-shaped
// word. A thrown object can carry any string as `code`, including a path.
import { describe, expect, it } from 'vitest';
import { errnoCode, mapIoError } from '../../../../src/main/project/io-errors';

describe('errnoCode', () => {
  it.each(['ENOENT', 'EACCES', 'ENOSPC', 'ERR_FS_EISDIR'])('test_errnoCode_%s_is_returned_as_is', (code) => {
    // Arrange + Act + Assert
    expect(errnoCode(Object.assign(new Error('x'), { code }))).toBe(code);
  });

  it.each(['/Users/x/secret.mp4', 'open /Users/x/a', 'enoent', 'E', '', 'ECODE'.padEnd(40, 'X')])('test_errnoCode_a_code_shaped_like_%j_is_dropped', (code) => {
    // Arrange + Act + Assert
    expect(errnoCode({ code })).toBeUndefined();
  });

  it('test_errnoCode_non_string_code_or_non_object_is_undefined', () => {
    // Arrange + Act + Assert
    expect(errnoCode({ code: 13 })).toBeUndefined();
    expect(errnoCode('ENOENT')).toBeUndefined();
    expect(errnoCode(null)).toBeUndefined();
  });

  it('test_mapIoError_unknown_error_with_a_path_as_code_forwards_no_reason', () => {
    // Arrange: the INTERNAL branch used to forward any string code to the renderer
    const err = Object.assign(new Error('x'), { code: '/Users/x/secret.mp4' });
    // Act
    const result = mapIoError(err);
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(JSON.stringify(result)).not.toMatch(/Users|secret/);
  });
});
