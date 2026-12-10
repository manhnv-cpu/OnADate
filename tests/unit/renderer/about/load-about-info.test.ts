// The About dialog's loader turns app:getInfo into a render state; a rejected invoke must end in an error state, never in "loading" forever.
import { describe, expect, it } from 'vitest';
import { fail, ok } from '@shared/app-error';
import type { IpcChannels, Result } from '@shared/ipc-contract';
import { loadAboutInfo } from '../../../../src/renderer/features/about/load-about-info';

type AppInfo = IpcChannels['app:getInfo']['res'];
const INFO: AppInfo = { appVersion: '0.1.0', ipcContractVersion: 4, ffmpegVersion: '9.0.2', ffmpegBuildconf: '--x', licensesDir: '/l' };

describe('loadAboutInfo', () => {
  it('test_loadAboutInfo_ok_result_returns_the_data', async () => {
    // Arrange
    const invoke = async (): Promise<Result<AppInfo>> => ok(INFO);
    // Act
    const state = await loadAboutInfo(invoke);
    // Assert
    expect(state).toEqual({ ok: true, data: INFO });
  });

  it('test_loadAboutInfo_error_result_returns_its_code', async () => {
    // Arrange
    const invoke = async (): Promise<Result<AppInfo>> => fail('FFMPEG_NOT_FOUND', 'x');
    // Act
    const state = await loadAboutInfo(invoke);
    // Assert
    expect(state).toEqual({ ok: false, code: 'FFMPEG_NOT_FOUND' });
  });

  it('test_loadAboutInfo_rejected_invoke_returns_INTERNAL_error_state', async () => {
    // Arrange
    const invoke = async (): Promise<Result<AppInfo>> => {
      throw new Error('preload gone');
    };
    // Act
    const state = await loadAboutInfo(invoke);
    // Assert
    expect(state).toEqual({ ok: false, code: 'INTERNAL' });
  });
});
