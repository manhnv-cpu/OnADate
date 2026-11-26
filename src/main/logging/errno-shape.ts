// The only strings that may stand for "what went wrong" in a log line or in `details.reason`: errno-shaped words (ENOENT,
// ERR_FS_EISDIR). A thrown object can carry any string as `code`, including a path or the OS message.
const ERRNO_SHAPE = /^E[A-Z0-9_]{1,30}$/;

export function errnoShaped(code: unknown): string | undefined {
  return typeof code === 'string' && ERRNO_SHAPE.test(code) ? code : undefined;
}
