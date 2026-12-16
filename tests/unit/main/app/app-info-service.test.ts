// app:getInfo logic with a fake path resolver and a fake process runner: nothing is spawned here (the real ffmpeg is in tests/integration/app).
import { describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@shared/app-error';
import { IPC_CONTRACT_VERSION } from '@shared/ipc-contract';
import type { Result } from '@shared/ipc-contract';
import { createAppInfoService, parseFfmpegVersion } from '../../../../src/main/app/app-info-service';
import type { AppInfoDeps } from '../../../../src/main/app/app-info-service';
import type { ProcessOutcome } from '../../../../src/main/ffmpeg/run-process';

const VERSION_OUT = 'ffmpeg version 9.0.2 Copyright (c) 2000-2026 the FFmpeg developers\nbuilt with Apple clang version 17.0.0\n';
const BUILDCONF_OUT = '\n  configuration:\n    --prefix=/x\n    --enable-videotoolbox\n';
const PATHS = { ffmpeg: '/bin/ffmpeg', ffprobe: '/bin/ffprobe' };
const okOut = (stdout: string): ProcessOutcome => ({ kind: 'ok', stdout });
const errorOf = <T>(r: Result<T>) => (r.ok ? null : r.error);

function deps(o: Partial<AppInfoDeps> & { outputs?: ProcessOutcome[] } = {}): AppInfoDeps & { run: ReturnType<typeof vi.fn> } {
  const outputs = o.outputs ?? [okOut(VERSION_OUT), okOut(BUILDCONF_OUT)];
  const run = vi.fn(async () => outputs.shift() ?? okOut(''));
  return { appVersion: '0.1.0', licensesDir: '/app/licenses', resolvePaths: () => ok(PATHS), ...o, run };
}

describe('appInfoService', () => {
  it('test_appInfo_parses_ffmpeg_version_9_0_2_and_buildconf', async () => {
    // Arrange
    const service = createAppInfoService(deps());
    // Act
    const r = await service.getInfo();
    // Assert
    expect(r.ok && r.data).toMatchObject({ appVersion: '0.1.0', ipcContractVersion: IPC_CONTRACT_VERSION, ffmpegVersion: '9.0.2', licensesDir: '/app/licenses' });
    expect(r.ok && r.data.ffmpegBuildconf).toContain('--enable-videotoolbox');
  });

  it('test_appInfo_runs_only_version_and_buildconf_args', async () => {
    // Arrange
    const d = deps();
    // Act
    await createAppInfoService(d).getInfo();
    // Assert
    expect(d.run.mock.calls).toEqual([
      [PATHS.ffmpeg, ['-version']],
      [PATHS.ffmpeg, ['-buildconf']],
    ]);
  });

  it('test_appInfo_missing_binary_returns_FFMPEG_NOT_FOUND', async () => {
    // Arrange
    const d = deps({ resolvePaths: () => fail('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable') });
    // Act
    const r = await createAppInfoService(d).getInfo();
    // Assert
    expect(errorOf(r)?.code).toBe('FFMPEG_NOT_FOUND');
    expect(d.run).not.toHaveBeenCalled();
  });

  it('test_appInfo_nonzero_exit_returns_FFMPEG_NOT_FOUND_with_reason_exit', async () => {
    // Arrange
    const d = deps({ outputs: [{ kind: 'exit', code: 1, reason: 'unknown', tail: [] }] });
    // Act
    const r = await createAppInfoService(d).getInfo();
    // Assert
    expect(errorOf(r)?.code).toBe('FFMPEG_NOT_FOUND');
    expect(errorOf(r)?.details).toEqual({ reason: 'exit' });
  });

  it('test_appInfo_unparsable_version_line_returns_FFMPEG_NOT_FOUND_with_reason_unparsable', async () => {
    // Arrange
    const d = deps({ outputs: [okOut('something else entirely\n')] });
    // Act
    const r = await createAppInfoService(d).getInfo();
    // Assert
    expect(errorOf(r)?.code).toBe('FFMPEG_NOT_FOUND');
    expect(errorOf(r)?.details).toEqual({ reason: 'unparsable' });
  });

  it('test_appInfo_first_call_timeout_returns_FFMPEG_NOT_FOUND_with_reason_timeout', async () => {
    // Arrange
    const d = deps({ outputs: [{ kind: 'timeout' }] });
    // Act
    const r = await createAppInfoService(d).getInfo();
    // Assert
    expect(errorOf(r)?.code).toBe('FFMPEG_NOT_FOUND');
    expect(errorOf(r)?.details).toEqual({ reason: 'timeout' });
    expect(d.run).toHaveBeenCalledTimes(1);
  });

  it('test_appInfo_first_call_spawn_error_returns_FFMPEG_NOT_FOUND_with_reason_spawn_error', async () => {
    // Arrange
    const d = deps({ outputs: [{ kind: 'spawn-error', errno: 'ENOENT' }] });
    // Act
    const r = await createAppInfoService(d).getInfo();
    // Assert
    expect(errorOf(r)?.code).toBe('FFMPEG_NOT_FOUND');
    expect(errorOf(r)?.details).toEqual({ reason: 'spawn-error' });
    expect(d.run).toHaveBeenCalledTimes(1);
  });

  it.each<[string, ProcessOutcome, string]>([
    ['timeout', { kind: 'timeout' }, 'timeout'],
    ['nonzero_exit', { kind: 'exit', code: 1, reason: 'unknown', tail: [] }, 'exit'],
    ['spawn_error', { kind: 'spawn-error', errno: 'EACCES' }, 'spawn-error'],
  ])('test_appInfo_buildconf_%s_returns_FFMPEG_NOT_FOUND_naming_the_buildconf_step', async (_name, outcome, reason) => {
    // Arrange: -version succeeds, only the second call (-buildconf) fails
    const d = deps({ outputs: [okOut(VERSION_OUT), outcome] });
    // Act
    const r = await createAppInfoService(d).getInfo();
    // Assert
    expect(errorOf(r)?.code).toBe('FFMPEG_NOT_FOUND');
    expect(errorOf(r)?.details).toEqual({ reason });
    expect(errorOf(r)?.message).toContain('build configuration'); // not the "did not report its version" text (the version was reported)
    expect(d.run).toHaveBeenCalledTimes(2);
  });

  it('test_appInfo_parseFfmpegVersion_reads_the_first_line_token_or_null', () => {
    // Arrange
    const plain = 'ffmpeg version 9.0.2 Copyright';
    const gitDescribe = 'x\nffmpeg version n7.1-4-gabc Copyright';
    const otherTool = 'ffprobe version 9.0.2';
    // Act
    const results = [plain, gitDescribe, otherTool].map(parseFfmpegVersion);
    // Assert
    expect(results).toEqual(['9.0.2', 'n7.1-4-gabc', null]);
  });
});
