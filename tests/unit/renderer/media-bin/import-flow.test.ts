import { describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@shared/app-error';
import type { IpcChannels, Result } from '@shared/ipc-contract';
import { createImportFlow } from '../../../../src/renderer/features/media-bin/import-flow';
import type { FlowDeps, Notice } from '../../../../src/renderer/features/media-bin/import-flow';
import { makeAsset, makeProject } from '../../../support/project-builder';

function setup(over: Partial<FlowDeps> = {}) {
  const calls: { channel: string; req: unknown }[] = [];
  const notices: Notice[] = [];
  const busy: boolean[] = [];
  const project = makeProject({ settings: { aspect: '16:9', width: 1920, height: 1080, fps: 60, sampleRate: 48000 } });
  const deps: FlowDeps = {
    invoke: (async (channel: string, req: unknown) => {
      calls.push({ channel, req });
      return ok({}) as Result<never>;
    }) as FlowDeps['invoke'],
    registerDropped: vi.fn(async () => ok({ paths: [], skipped: [] })),
    getProject: () => project,
    getProjectPath: () => '/work/vlog.beto.json',
    addAssets: vi.fn(() => ok(undefined)),
    refreshDerived: vi.fn(async () => undefined),
    trackJobs: vi.fn(),
    notify: (n) => void notices.push(n),
    setBusy: (b) => void busy.push(b),
    ...over,
  };
  return { deps, flow: createImportFlow(deps), calls, notices, busy };
}
const importResult = (assets = [makeAsset()], failed: IpcChannels['media:import']['res']['failed'] = []): Result<IpcChannels['media:import']['res']> =>
  ok({ assets, failed, jobs: assets.map((a) => ({ assetId: a.id, jobId: `job-${a.id}`, kind: 'proxy' as const })) });

describe('importFlow', () => {
  it('test_importFlow_pick_then_import_adds_assets_tracks_jobs_and_uses_project_fps', async () => {
    // Arrange
    const asset = makeAsset();
    const invoke = vi.fn(async (channel: string) => (channel === 'dialog:openMedia' ? ok({ paths: ['/m/a.mp4'], skipped: [] }) : importResult([asset])));
    const { deps, flow, busy } = setup({ invoke: invoke as FlowDeps['invoke'] });
    // Act
    await flow.pickAndImport();
    // Assert
    expect(invoke).toHaveBeenNthCalledWith(2, 'media:import', { paths: ['/m/a.mp4'], projectFps: 60, projectPath: '/work/vlog.beto.json' });
    expect(deps.addAssets).toHaveBeenCalledWith([asset]);
    expect(deps.trackJobs).toHaveBeenCalledWith([{ assetId: asset.id, jobId: `job-${asset.id}`, kind: 'proxy' }]);
    expect(deps.refreshDerived).toHaveBeenCalledWith([asset]);
    expect(busy).toEqual([true, false]);
  });

  it('test_importFlow_project_not_saved_yet_sends_no_projectPath', async () => {
    // Arrange
    const invoke = vi.fn(async () => importResult([]));
    const { flow } = setup({ invoke: invoke as FlowDeps['invoke'], getProjectPath: () => null });
    // Act
    await flow.importPaths(['/m/a.mp4']);
    // Assert
    expect(invoke).toHaveBeenCalledWith('media:import', { paths: ['/m/a.mp4'], projectFps: 60 });
  });

  it('test_importFlow_failed_files_become_notices_and_good_files_are_still_added', async () => {
    // Arrange
    const good = makeAsset();
    const failed = [{ path: '/m/bad.mp4', error: { code: 'MEDIA_PROBE_FAILED' as const, message: 'x', retryable: false, details: { reason: 'invalid-data' } } }];
    const { deps, flow, notices } = setup({ invoke: (async () => importResult([good], failed)) as FlowDeps['invoke'] });
    // Act
    await flow.importPaths(['/m/good.mp4', '/m/bad.mp4']);
    // Assert
    expect(deps.addAssets).toHaveBeenCalledWith([good]);
    expect(notices).toEqual([{ kind: 'import-failed', name: 'bad.mp4', code: 'MEDIA_PROBE_FAILED', reason: 'invalid-data' }]);
  });

  it('test_importFlow_no_open_project_notifies_and_calls_nothing', async () => {
    // Arrange
    const { calls, flow, notices } = setup({ getProject: () => null });
    // Act
    await flow.pickAndImport();
    await flow.importPaths(['/m/a.mp4']);
    // Assert
    expect(calls).toEqual([]);
    expect(notices).toEqual([{ kind: 'no-project' }, { kind: 'no-project' }]);
  });

  it('test_importFlow_cancelled_dialog_does_nothing_and_skipped_files_are_reported', async () => {
    // Arrange
    const answers = [ok({ paths: [], skipped: [] }), ok({ paths: [], skipped: ['/m/a.mkv', '/m/b.txt'] })];
    const invoke = vi.fn(async () => answers.shift() as Result<never>);
    const { flow, notices } = setup({ invoke: invoke as FlowDeps['invoke'] });
    // Act
    await flow.pickAndImport();
    await flow.pickAndImport();
    // Assert
    expect(invoke).toHaveBeenCalledTimes(2);
    expect(notices).toEqual([{ kind: 'skipped', count: 2 }]);
  });

  it('test_importFlow_ipc_error_is_a_notice_and_busy_is_cleared', async () => {
    // Arrange
    const { flow, notices, busy } = setup({ invoke: (async () => fail('INTERNAL', 'boom')) as FlowDeps['invoke'] });
    // Act
    await flow.importPaths(['/m/a.mp4']);
    // Assert
    expect(notices).toEqual([{ kind: 'error', code: 'INTERNAL' }]);
    expect(busy).toEqual([true, false]);
  });

  it('test_importFlow_dropped_files_are_registered_first_and_only_granted_paths_are_imported', async () => {
    // Arrange
    const invoke = vi.fn(async () => importResult([]));
    const registerDropped = vi.fn(async () => ok({ paths: ['/m/ok.mp4'], skipped: ['/m/no.txt'] }));
    const { flow, notices } = setup({ invoke: invoke as FlowDeps['invoke'], registerDropped });
    const files = [new File(['x'], 'ok.mp4'), new File(['x'], 'no.txt')];
    // Act
    await flow.importDropped(files);
    // Assert
    expect(registerDropped).toHaveBeenCalledWith(files);
    expect(invoke).toHaveBeenCalledWith('media:import', expect.objectContaining({ paths: ['/m/ok.mp4'] }));
    expect(notices).toContainEqual({ kind: 'skipped', count: 1 });
  });

  it('test_importFlow_command_rejected_by_the_project_store_is_a_notice', async () => {
    // Arrange
    const { flow, notices } = setup({ invoke: (async () => importResult()) as FlowDeps['invoke'], addAssets: () => fail('VALIDATION_ERROR', 'no') });
    // Act
    await flow.importPaths(['/m/a.mp4']);
    // Assert
    expect(notices).toContainEqual({ kind: 'error', code: 'VALIDATION_ERROR' });
  });

  it('test_importFlow_opening_a_project_asks_ensureDerived_for_its_assets_then_refreshes_and_tracks_jobs', async () => {
    // Arrange
    const asset = makeAsset();
    const invoke = vi.fn(async () => ok({ jobs: [{ assetId: asset.id, jobId: 'j9', kind: 'thumbnails' as const }] }));
    const { deps, flow } = setup({ invoke: invoke as FlowDeps['invoke'], getProject: () => makeProject({ assets: [asset], settings: { aspect: '16:9', width: 1920, height: 1080, fps: 30, sampleRate: 48000 } }) });
    // Act
    await flow.ensureDerivedForProject();
    // Assert
    expect(invoke).toHaveBeenCalledWith('media:ensureDerived', { assets: [asset], projectFps: 30 });
    expect(deps.trackJobs).toHaveBeenCalledWith([{ assetId: asset.id, jobId: 'j9', kind: 'thumbnails' }]);
    expect(deps.refreshDerived).toHaveBeenCalledWith([asset]);
  });

  it('test_importFlow_project_without_assets_does_not_call_ensureDerived', async () => {
    // Arrange
    const { calls, flow } = setup();
    // Act
    await flow.ensureDerivedForProject();
    // Assert
    expect(calls).toEqual([]);
  });
});

