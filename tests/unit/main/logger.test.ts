import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLogger, log as mainLog } from '../../../src/main/logging/logger';

let dir: string;
beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'beto-log-'))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('logger', () => {
  it('test_logger_info_appends_line_with_level_message_and_meta', () => {
    const log = createLogger({ dir });
    log.info('opened project', { clips: 3 });
    const text = readFileSync(join(dir, 'main.log'), 'utf8');
    expect(text).toMatch(/^\d{4}-\d\d-\d\dT[\d:.]+Z INFO opened project \{"clips":3\}\n$/);
  });

  it('test_logger_error_meta_with_Error_value_is_serialised_as_name_and_errno_code_only', () => {
    // Arrange: M5 (review 261115). message and stack of a system error carry the user's paths
    const log = createLogger({ dir });
    const err = Object.assign(new Error("ENOENT: no such file or directory, open '/Users/x/secret.mp4'"), { code: 'ENOENT' });
    err.stack = `Error: open '/Users/x/secret.mp4'\n    at /Users/x/app/main.js:1:1`;
    // Act
    log.error('failed', { err, nested: { list: [err] } });
    // Assert
    const text = readFileSync(join(dir, 'main.log'), 'utf8');
    expect(text).toContain('"err":{"name":"Error","code":"ENOENT"}');
    expect(text).not.toMatch(/Users|secret|no such file|main\.js/);
  });

  it('test_logger_error_with_a_code_that_is_not_errno_shaped_logs_the_name_only', () => {
    // Arrange: a thrown object can carry any string as `code`, including a path
    const log = createLogger({ dir });
    const err = Object.assign(new TypeError('boom'), { code: '/Users/x/secret.mp4' });
    // Act
    log.warn('failed', { err });
    // Assert
    const text = readFileSync(join(dir, 'main.log'), 'utf8');
    expect(text).toContain('"err":{"name":"TypeError"}');
    expect(text).not.toMatch(/Users|secret/);
  });

  it('test_logger_rotation_keeps_at_most_max_files_and_newest_in_main_log', () => {
    // Arrange: tiny limits so rotation happens quickly
    const log = createLogger({ dir, maxBytes: 200, maxFiles: 3 });
    // Act
    for (let i = 0; i < 40; i++) log.info(`line ${i} ${'x'.repeat(40)}`);
    // Assert
    const files = readdirSync(dir).sort();
    expect(files).toEqual(['main.1.log', 'main.2.log', 'main.log']);
    expect(existsSync(join(dir, 'main.3.log'))).toBe(false);
    expect(readFileSync(join(dir, 'main.log'), 'utf8')).toContain('line 39');
  });

  it('test_logger_unwritable_dir_does_not_throw', () => {
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const log = createLogger({ dir: '/dev/null/cannot-create' });
    expect(() => log.warn('still alive')).not.toThrow();
    expect(stderr).toHaveBeenCalledWith(expect.stringContaining('still alive'));
    stderr.mockRestore();
  });

  it('test_logger_before_init_writes_the_same_stripped_error_to_stderr', () => {
    // Arrange: no initLogger() in this file, so the module logger falls back to stderr
    const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    // Act
    mainLog.error('early', { err: new Error('open /Users/x/secret.mp4') });
    // Assert
    const written = String(stderr.mock.calls[0]?.[0]);
    expect(written).toContain('"name":"Error"');
    expect(written).not.toMatch(/Users|secret/);
    stderr.mockRestore();
  });
});
