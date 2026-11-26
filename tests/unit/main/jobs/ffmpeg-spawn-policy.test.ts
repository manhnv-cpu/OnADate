import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FFMPEG_DEMUX_WHITELIST,
  PROBE_TIMEOUT_MS,
  assertAbsoluteInputPath,
  buildInputArgs,
  classifyFfmpegStderr,
  JOB_TIMEOUT_CAP_MS,
  MAX_TIMER_MS,
  defaultJobTimeoutMs,
  redactFfmpegStderrTail,
  validateFfmpegArgs,
} from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';

describe('ffmpegSpawnPolicy stderr', () => {
  it('test_ffmpegStderr_metadata_lines_title_comment_location_are_dropped', () => {
    // Arrange: audit S-02 sample, the metadata block ffmpeg prints for the input (PII: names, ID numbers, GPS)
    const lines = [
      "Input #0, mov,mp4,m4a,3gp,3g2,mj2, from '/Users/u/a.mp4':",
      '  Metadata:',
      '    major_brand     : qt',
      '    title           : Nguyen Van A private',
      '    comment         : CCCD 001234567890',
      '    location        : +10.7769+106.7009/',
      '    com.apple.quicktime.location.ISO6709: +10.7769+106.7009+005.000/',
      'Error while opening encoder for output stream #0:0',
    ];
    // Act
    const out = redactFfmpegStderrTail(lines).join('\n');
    // Assert
    expect(out).not.toMatch(/Nguyen|CCCD|10\.7769|106\.7009/);
    expect(out).toContain('Error while opening encoder');
  });

  it('test_ffmpegStderr_not_on_whitelist_classified_format_not_whitelisted', () => {
    // Arrange: sample from the T-014 audit (S-05)
    const lines = ["[concat @ 0x1] Format concat not on whitelist 'mov,mp3,aac,wav'", 'x.mp4: Invalid data found when processing input'];
    // Act + Assert
    expect(classifyFfmpegStderr(lines)).toBe('format-not-whitelisted');
  });

  it.each([
    [['x.mp4: No such file or directory'], 'no-such-file'],
    [['x.mp4: Permission denied'], 'permission-denied'],
    [['x.mp4: Invalid data found when processing input'], 'invalid-data'],
    [['[mov,mp4 @ 0x1] moov atom not found'], 'invalid-data'],
    [['Error when parsing the expression foo'], 'filter-graph-error'],
    [["Error loading value for option 'y' from file"], 'filter-graph-error'],
    [['Error while opening encoder for output stream #0:0'], 'encoder-error'],
    [['something unexpected'], 'unknown'],
    [[], 'unknown'],
  ] as const)('test_ffmpegStderr_%j_classified_%s', (lines, expected) => {
    expect(classifyFfmpegStderr([...lines])).toBe(expected);
  });

  it('test_ffmpegStderr_tail_keeps_last_20_lines_only', () => {
    // Arrange
    const lines = Array.from({ length: 50 }, (_, i) => `line ${i}`);
    // Act
    const tail = redactFfmpegStderrTail(lines);
    // Assert
    expect(tail).toHaveLength(20);
    expect(tail[0]).toBe('line 30');
    expect(tail[19]).toBe('line 49');
  });

  it('test_ffmpegStderr_expression_and_abs_path_redacted', () => {
    // Arrange: S-01 sample (file content echoed after /opt=) and an absolute path
    const lines = ["Error when parsing the expression 'SECRET_LINE_1 top secret", '/Users/u/a.mp4: Invalid data found when processing input', "Unable to open 'SECRET_2' now"];
    // Act
    const out = redactFfmpegStderrTail(lines).join('\n');
    // Assert
    expect(out).not.toContain('SECRET_LINE_1');
    expect(out).not.toContain('SECRET_2');
    expect(out).not.toContain('/Users/');
    expect(out).toContain('Invalid data found when processing input');
    expect(out).toContain('<redacted>');
  });

  it('test_ffmpegStderr_path_with_spaces_and_key_equals_path_redacted_and_fractions_kept', () => {
    // Arrange
    const lines = ['Error opening input file /Users/u/My Clips/a b.mp4.', 'filter lutyuv=/y=/Users/u/.ssh/id_ed25519 failed', 'fps=30/1 bitrate=N/A'];
    // Act
    const out = redactFfmpegStderrTail(lines).join('\n');
    // Assert
    expect(out).not.toContain('/Users/');
    expect(out).not.toContain('id_ed25519');
    expect(out).toContain('fps=30/1 bitrate=N/A');
  });

  it('test_ffmpegStderr_very_long_line_is_truncated', () => {
    // Arrange + Act
    const [line] = redactFfmpegStderrTail(['y'.repeat(10_000)]);
    // Assert
    expect(line?.length).toBeLessThanOrEqual(300);
  });
});

describe('ffmpegSpawnPolicy timeouts', () => {
  it('test_defaultJobTimeout_floor_120s_and_4x_duration', () => {
    // Arrange + Act + Assert
    expect(defaultJobTimeoutMs(5_000_000)).toBe(120_000);
    expect(defaultJobTimeoutMs(30_000_000)).toBe(120_000);
    expect(defaultJobTimeoutMs(60_000_000)).toBe(240_000);
    expect(defaultJobTimeoutMs(Number.NaN)).toBe(120_000);
    expect(defaultJobTimeoutMs(-1)).toBe(120_000);
    expect(PROBE_TIMEOUT_MS).toBe(30_000);
  });

  it('test_defaultJobTimeout_never_exceeds_cap_or_settimeout_max', () => {
    // Arrange: audit S-03 / review M1, the duration is declared by the (untrusted) file
    const hours = (h: number): number => h * 3600 * 1e6;
    // Act + Assert
    expect(defaultJobTimeoutMs(hours(150))).toBe(JOB_TIMEOUT_CAP_MS);
    expect(defaultJobTimeoutMs(1e18)).toBe(JOB_TIMEOUT_CAP_MS);
    expect(defaultJobTimeoutMs(Number.POSITIVE_INFINITY)).toBe(120_000);
    expect(JOB_TIMEOUT_CAP_MS).toBeLessThanOrEqual(6 * 3600 * 1000);
    expect(JOB_TIMEOUT_CAP_MS).toBeLessThanOrEqual(MAX_TIMER_MS);
    expect(defaultJobTimeoutMs(hours(1))).toBe(4 * 3600 * 1000); // below the cap it is still 4x
  });
});

describe('ffmpegSpawnPolicy args', () => {
  it('test_ffmpegArgs_input_named_dash_y_is_passed_as_path', () => {
    // Arrange
    const path = '/tmp/beto/-y';
    // Act
    const args = buildInputArgs(path);
    // Assert: the file named "-y" can only travel as an absolute path after -i, never as a bare option
    expect(args).toEqual(['-protocol_whitelist', 'file,pipe', '-format_whitelist', FFMPEG_DEMUX_WHITELIST, '-i', '/tmp/beto/-y']);
    expect(FFMPEG_DEMUX_WHITELIST).toBe('mov,mp3,aac,wav');
    expect(() => assertAbsoluteInputPath('-y')).toThrow();
    expect(() => assertAbsoluteInputPath('rel/a.mp4')).toThrow();
    expect(() => assertAbsoluteInputPath('/a/../b.mp4')).toThrow();
    expect(() => assertAbsoluteInputPath('/a\u0000b.mp4')).toThrow();
  });

  it('test_ffmpegArgs_validate_requires_whitelists_before_every_input', () => {
    // Arrange
    const ok = ['-nostdin', ...buildInputArgs('/a.mp4'), '-f', 'null', '-'];
    const missing = ['-i', '/a.mp4'];
    const wrongSet = ['-protocol_whitelist', 'file,pipe,http', '-format_whitelist', 'mov', '-i', '/a.mp4'];
    const noFormat = ['-protocol_whitelist', 'file,pipe', '-i', '/a.mp4'];
    // Act + Assert
    expect(validateFfmpegArgs(ok)).toEqual({ ok: true });
    expect(validateFfmpegArgs(missing).ok).toBe(false);
    expect(validateFfmpegArgs(wrongSet).ok).toBe(false);
    expect(validateFfmpegArgs(noFormat).ok).toBe(false);
  });

  it('test_ffmpegArgs_validate_rejects_slash_prefixed_options_and_script_files', () => {
    // Arrange
    const base = buildInputArgs('/a.mp4');
    // Act + Assert
    expect(validateFfmpegArgs([...base, '-/filter_complex', '/tmp/g.txt']).ok).toBe(false);
    expect(validateFfmpegArgs([...base, '-filter_complex_script', '/tmp/g.txt']).ok).toBe(false);
    expect(validateFfmpegArgs([...base, '-filter_script:v', '/tmp/g.txt']).ok).toBe(false);
    expect(validateFfmpegArgs([...base, '-vf', 'scale=w=-2:h=720']).ok).toBe(true);
  });
});

describe('ffmpegSpawnPolicy single spawn site', () => {
  it('test_spawnPolicy_child_process_is_imported_only_by_spawn_ffmpeg', () => {
    // Arrange
    const root = resolve(__dirname, '../../../../src');
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.tsx?$/.test(name)) files.push(p);
      }
    };
    walk(root);
    // Act
    const offenders = files.filter((f) => /from ['"](node:)?child_process['"]|require\(['"](node:)?child_process['"]\)/.test(readFileSync(f, 'utf8')));
    // Assert
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual(['main/ffmpeg/spawn-ffmpeg.ts']);
  });
});
