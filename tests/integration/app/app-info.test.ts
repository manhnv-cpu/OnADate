// app:getInfo against the real vendored ffmpeg (dev context): version 9.0.2 and an LGPL-only configure line (NFR-009).
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createAppInfoService } from '../../../src/main/app/app-info-service';
import { resolveFfmpegPaths } from '../../../src/main/ffmpeg/ffmpeg-paths';
import { PROBE_TIMEOUT_MS } from '../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { runProcess } from '../../../src/main/ffmpeg/run-process';

const REPO = resolve(__dirname, '../../..');

describe('app:getInfo (real ffmpeg)', () => {
  it('test_appInfo_real_vendor_ffmpeg_reports_9_0_2_and_lgpl_buildconf', async () => {
    // Arrange
    const service = createAppInfoService({
      appVersion: '0.1.0',
      licensesDir: resolve(REPO, 'licenses'),
      resolvePaths: () => resolveFfmpegPaths({ isPackaged: false, resourcesPath: '', appPath: REPO, env: {} }),
      run: (binPath, args) => runProcess({ bin: 'ffmpeg', binPath, args, timeoutMs: PROBE_TIMEOUT_MS, collectStdoutBytes: 256 * 1024 }).done,
    });
    // Act
    const r = await service.getInfo();
    // Assert
    if (!r.ok) throw new Error(`expected ok, got ${r.error.code}`);
    expect(r.data.ffmpegVersion).toBe('9.0.2');
    expect(r.data.ffmpegBuildconf).toContain('--enable-videotoolbox');
    expect(r.data.ffmpegBuildconf).not.toContain('--enable-gpl');
    expect(r.data.ffmpegBuildconf).not.toContain('--enable-nonfree');
  });
});
