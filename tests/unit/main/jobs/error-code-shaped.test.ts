// logCode (review L-4): what a P08 log line says about a caught error. Unlike errorCode (P04, pinned by its own tests) the fallback is
// itself errno-shaped, so every `code` in main.log matches /^E[A-Z0-9_]{1,30}$/ and an error name can never stand in for it.
import { describe, expect, it } from 'vitest';
import { logCode } from '../../../../src/main/jobs/error-code';

const SHAPE = /^E[A-Z0-9_]{1,30}$/;

describe('logCode', () => {
  it('test_logCode_errno_shaped_code_is_kept', () => {
    // Arrange + Act + Assert
    expect(logCode(Object.assign(new Error('EACCES: permission denied, open /Users/u/x'), { code: 'EACCES' }))).toBe('EACCES');
    expect(logCode(Object.assign(new Error('x'), { code: 'ERR_FS_EISDIR' }))).toBe('ERR_FS_EISDIR');
  });

  it.each([
    ['plain Error', new Error('/Users/u/secret')],
    ['TypeError', new TypeError('/Users/u/secret')],
    ['code that is a path', Object.assign(new Error('x'), { code: '/Users/u/secret.mp4' })],
    ['code that is not errno-shaped', Object.assign(new Error('x'), { code: 'boom' })],
    ['a string', '/Users/u/secret'],
    ['a plain object with a code', { code: 'ENOENT' }],
    ['undefined', undefined],
  ])('test_logCode_anything_else_is_EUNKNOWN_never_the_name_or_message (%s)', (_label, err) => {
    // Arrange + Act
    const code = logCode(err);
    // Assert
    expect(code).toBe('EUNKNOWN');
    expect(code).toMatch(SHAPE);
  });
});
