// L1 (P04 re-review 2): a caught error reaches the main log as its code only, never `{ err }` / `{ reason }` / a message or path.
// A source scan over src/main/** (like the single-spawn-site test) so a new `{ err }` anywhere fails here, not in a review.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { rawErrorLogCalls } from './log-call-scan';

const ROOT = resolve(__dirname, '../../../../src/main');
/** `<file>: <exact call text>` that passes a plain string on purpose. Add here only with a reason. */
const ALLOWED: Record<string, string> = {
  // `reason` is `result.error.details.reason`: a fixed word or errnoCode(err), which only returns an errno-shaped string (L-a). The
  // scan cannot see that, and `{ reason }` is the shorthand it flags, so this one call is exempt by its exact text.
  'project/project-commands.ts': "channel, code: result.error.code, ...(typeof reason === 'string' ? { reason } : {})",
};

const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(name) ? [p] : [];
  });

describe('log call scan (detector)', () => {
  it.each([
    ['shorthand err', "log.error('x', { channel, err });"],
    ['shorthand reason', "log.error('x', { reason });"],
    ['renamed member', "deps.log.warn('x', { err: e });"],
    ['message', "log.warn('x', { m: err.message });"],
    ['template', 'log.warn(`x ${err}`);'],
    ['shorthand url', "log.warn('x', { url });"],
    ['url member', "log.warn('x', { url: event.url });"],
    ['optional-chained message', "log.warn('x', { m: err?.message });"],
    ['cast message', "log.warn('x', { m: (err as Error).message });"],
    ['stack of any value', "log.warn('x', { s: caught.stack });"],
    ['spread of the error', "log.warn('x', { ...err });"],
    ['renamed to a non-error value', "log.warn('x', { err: caught });"],
    ['error key with a property access value', "log.warn('x', { error: wrapped.inner });"],
    ['error under another key', "log.warn('x', { detail: err });"],
    ['path member', "log.warn('x', { path });"],
    ['filePath member', "log.warn('x', { filePath: p });"],
    ['apostrophe in a comment inside the call', "log.warn('x', {\n  // don't log this\n  err,\n});"],
    ['multi-line call', "deps.log?.warn(\n  'x',\n  { kind, err },\n);"],
  ])('test_logCallScan_%s_is_flagged', (_name, src) => {
    // Arrange + Act + Assert
    expect(rawErrorLogCalls(src)).toHaveLength(1);
  });

  it.each([
    ['code', "log.warn('x', { code: errorCode(err) });"],
    ['name fallback', "log.error('x', { reason: err instanceof Error ? err.name : 'unknown' });"],
    ['text of the message', "log.warn('err, reason: {err}');"],
    ['apostrophe in a comment, nothing raw', "log.warn('x', {\n  // don't worry\n  code: errorCode(err),\n});"],
    ['scheme and host of a url', "log.warn('x', { scheme: u.protocol, host: u.host });"],
    ['url only in the message text', "log.warn('blocked url, url: hidden');"],
    ['non-error member', "log.warn('x', { reason: outcome.reason, kind });"],
  ])('test_logCallScan_%s_is_not_flagged', (_name, src) => {
    // Arrange + Act + Assert
    expect(rawErrorLogCalls(src)).toEqual([]);
  });
});

describe('main process logging', () => {
  it('test_mainLogging_no_log_call_in_src_main_passes_a_raw_error_or_reason', () => {
    // Arrange
    const files = sources(ROOT);
    // Act
    const offenders: string[] = [];
    for (const file of files) {
      const rel = file.slice(ROOT.length + 1);
      const src = readFileSync(file, 'utf8');
      for (const call of rawErrorLogCalls(src)) {
        if (ALLOWED[rel] && call.text.includes(ALLOWED[rel])) continue;
        offenders.push(`${rel}:${src.slice(0, call.index).split('\n').length}`);
      }
    }
    // Assert: the scan really walked the tree (guards against a path typo making the test vacuous)
    expect(files.length).toBeGreaterThan(40);
    expect(offenders).toEqual([]);
  });
});
