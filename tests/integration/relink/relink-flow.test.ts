// What the relink dialog's buttons do (pick folder, pick file, "use this file anyway"), with a fake window.api and the REAL
// project store, so the undo step and the project data are what the renderer would end up with. Lives in the integration folder
// because this phase owns no other unit-test file.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok } from '@shared/app-error';
import type { Result } from '@shared/ipc-contract';
import type { Fingerprint, MediaAsset } from '@shared/project/project-types';
import { createRelinkFlow } from '../../../src/renderer/features/relink/relink-flow';
import type { RelinkFlowDeps } from '../../../src/renderer/features/relink/relink-flow';
import { createRelinkUi } from '../../../src/renderer/features/relink/relink-ui-store';
import { markAssetsFound, projectUi } from '../../../src/renderer/features/project/project-ui-store';
import { createProjectStore } from '../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';

type Reply = Result<unknown> | ((req: unknown) => Result<unknown>);
function setup(o: { assets?: MediaAsset[]; projectPath?: string | null; replies?: Record<string, Reply>; extra?: Partial<RelinkFlowDeps> } = {}) {
  const assets = o.assets ?? [makeAsset({ originalPath: '/old/a.mp4' }), makeAsset({ originalPath: '/old/b.mp4' })];
  const track = makeTrack('video');
  const store = createProjectStore();
  const projectPath = o.projectPath === undefined ? '/work/p.beto.json' : o.projectPath;
  store.load(makeProject({ assets, tracks: [track], clips: [makeClip({ trackId: track.id, assetId: assets[0]?.id ?? '' })] }), projectPath);
  const ui = createRelinkUi();
  const calls: { channel: string; req: unknown }[] = [];
  const found: string[][] = [];
  const deps: RelinkFlowDeps = {
    invoke: (async (channel: string, req: unknown) => {
      calls.push({ channel, req });
      const reply = o.replies?.[channel];
      return typeof reply === 'function' ? reply(req) : (reply ?? ok({}));
    }) as RelinkFlowDeps['invoke'],
    getProject: () => store.getState().project,
    getProjectPath: () => store.getState().path,
    getMissingIds: () => assets.map((a) => a.id).filter((id) => !found.flat().includes(id)),
    apply: (cmd) => store.apply(cmd),
    markFound: (ids) => void found.push(ids),
    afterRelink: vi.fn(async () => undefined),
    ui,
    ...o.extra,
  };
  return { deps, flow: createRelinkFlow(deps), store, ui, calls, found, assets };
}
const picked = (path: string | null): Result<unknown> => ok({ path });
const files = (...paths: string[]): Result<unknown> => ok({ paths, skipped: [] });
const mismatch = (candidateFingerprint: Fingerprint): Result<unknown> => fail('FINGERPRINT_MISMATCH', 'no', { candidateFingerprint });
let n = 0;
beforeEach(() => void (n = 0));

describe('relinkFlow pickFolderAndSearch', () => {
  it('test_relinkFlow_pick_folder_relinks_matches_in_one_undo_step_and_reports_the_rest', async () => {
    // Arrange: 2 missing assets, the folder holds only the first
    const { flow, store, ui, calls, found, deps, assets } = setup({
      replies: { 'dialog:pickFolder': picked('/work/moved'), 'media:relinkSearch': (req) => ok({ matches: [{ assetId: (req as { assets: MediaAsset[] }).assets[0]?.id, path: '/work/moved/sub/new-a.mp4' }], unresolved: [(req as { assets: MediaAsset[] }).assets[1]?.id] }) },
    });
    // Act
    await flow.pickFolderAndSearch();
    // Assert: only the missing assets were searched, in the picked folder
    expect(calls.map((c) => c.channel)).toEqual(['dialog:pickFolder', 'media:relinkSearch']);
    expect(calls[1]?.req).toMatchObject({ folder: '/work/moved', assets });
    // Assert: asset a points to the new file (id kept, relative path from the project folder), b is untouched
    const after = store.getState().project?.assets;
    expect(after?.[0]).toEqual({ ...assets[0], originalPath: '/work/moved/sub/new-a.mp4', relativePath: 'moved/sub/new-a.mp4' });
    expect(after?.[1]).toEqual(assets[1]);
    expect(found).toEqual([[assets[0]?.id]]);
    expect(deps.afterRelink).toHaveBeenCalledWith([after?.[0]]);
    expect(ui.get()).toMatchObject({ busy: false, unresolved: [assets[1]?.id], notice: { kind: 'folder-result', found: 1, unresolved: 1 } });
    // Assert: one Undo restores the old path
    store.undo();
    expect(store.getState().project?.assets[0]).toEqual(assets[0]);
  });

  it('test_relinkFlow_pick_folder_cancelled_does_nothing', async () => {
    // Arrange
    const { flow, calls, store } = setup({ replies: { 'dialog:pickFolder': picked(null) } });
    // Act
    await flow.pickFolderAndSearch();
    // Assert
    expect(calls.map((c) => c.channel)).toEqual(['dialog:pickFolder']);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_relinkFlow_search_error_is_shown_and_nothing_changes', async () => {
    // Arrange
    const { flow, ui, store, found } = setup({ replies: { 'dialog:pickFolder': picked('/work/x'), 'media:relinkSearch': fail('IO_PERMISSION_DENIED', 'no') } });
    // Act
    await flow.pickFolderAndSearch();
    // Assert
    expect(ui.get()).toMatchObject({ busy: false, notice: { kind: 'error', code: 'IO_PERMISSION_DENIED' } });
    expect(store.getState().canUndo).toBe(false);
    expect(found).toEqual([]);
  });

  it('test_relinkFlow_busy_is_true_while_the_search_runs_and_false_after_a_failure', async () => {
    // Arrange
    const seen: boolean[] = [];
    const { flow, ui } = setup({ replies: { 'dialog:pickFolder': picked('/work/x'), 'media:relinkSearch': () => (seen.push(ui.get().busy), fail('INTERNAL', 'x')) } });
    // Act
    await flow.pickFolderAndSearch();
    // Assert
    expect(seen).toEqual([true]);
    expect(ui.get().busy).toBe(false);
  });
});

describe('relinkFlow pickFileFor', () => {
  it('test_relinkFlow_pick_file_that_matches_relinks_right_away', async () => {
    // Arrange
    const { flow, store, found, assets, calls } = setup({ replies: { 'dialog:openMedia': files('/elsewhere/clip.mp4'), 'media:relinkCheck': ok({ match: true, candidateFingerprint: makeAsset().fingerprint }) } });
    const a = assets[0];
    if (!a) throw new Error('asset');
    // Act
    await flow.pickFileFor(a.id);
    // Assert
    expect(calls[1]).toEqual({ channel: 'media:relinkCheck', req: { asset: a, candidatePath: '/elsewhere/clip.mp4' } });
    expect(store.getState().project?.assets[0]).toMatchObject({ id: a.id, originalPath: '/elsewhere/clip.mp4', relativePath: '../elsewhere/clip.mp4' });
    expect(found).toEqual([[a.id]]);
  });

  it('test_relinkFlow_pick_file_that_mismatches_changes_nothing_until_confirmed', async () => {
    // Arrange: AC-006 first half
    const { flow, store, found, ui, assets } = setup({ replies: { 'dialog:openMedia': files('/elsewhere/other.mp4'), 'media:relinkCheck': mismatch({ sizeBytes: 5, headTailSha256: 'c'.repeat(64), durationUs: 1 }) } });
    const a = assets[0];
    if (!a) throw new Error('asset');
    // Act
    await flow.pickFileFor(a.id);
    // Assert: the project is untouched, the asset is still missing, the dialog knows which file is waiting for a second confirmation
    expect(store.getState().canUndo).toBe(false);
    expect(store.getState().project?.assets[0]?.originalPath).toBe('/old/a.mp4');
    expect(found).toEqual([]);
    expect(ui.get().mismatch).toEqual({ [a.id]: '/elsewhere/other.mp4' });
  });

  it('test_relinkFlow_pick_file_cancelled_or_without_file_does_nothing', async () => {
    // Arrange
    const { flow, calls } = setup({ replies: { 'dialog:openMedia': files() } });
    // Act
    await flow.pickFileFor('whatever');
    // Assert
    expect(calls.map((c) => c.channel)).toEqual(['dialog:openMedia']);
  });

  it('test_relinkFlow_check_error_other_than_mismatch_is_shown', async () => {
    // Arrange
    const { flow, ui, assets, found } = setup({ replies: { 'dialog:openMedia': files('/e/x.mp4'), 'media:relinkCheck': fail('MEDIA_NOT_FOUND', 'x') } });
    // Act
    await flow.pickFileFor(assets[0]?.id ?? '');
    // Assert
    expect(ui.get()).toMatchObject({ notice: { kind: 'error', code: 'MEDIA_NOT_FOUND' }, mismatch: {} });
    expect(found).toEqual([]);
  });
});

describe('relinkFlow acceptMismatchedFile', () => {
  const replacement = (): MediaAsset => makeAsset({ id: `00000000-0000-4000-8000-0000000fff0${++n}`, originalPath: '/elsewhere/other.mp4', relativePath: '../elsewhere/other.mp4', fingerprint: { sizeBytes: 5, headTailSha256: 'c'.repeat(64), durationUs: 10_000_000 } });

  it('test_relinkFlow_second_confirmation_imports_the_file_and_relinks_keeping_the_asset_id', async () => {
    // Arrange: AC-006 second half
    const imported = replacement();
    const { flow, store, found, ui, assets, calls, deps } = setup({
      replies: { 'dialog:openMedia': files('/elsewhere/other.mp4'), 'media:relinkCheck': mismatch({ sizeBytes: 5, headTailSha256: 'c'.repeat(64), durationUs: 10_000_000 }), 'media:import': ok({ assets: [imported], failed: [], jobs: [] }) },
    });
    const a = assets[0];
    if (!a) throw new Error('asset');
    await flow.pickFileFor(a.id);
    // Act
    await flow.acceptMismatchedFile(a.id);
    // Assert: media:import got the file the user picked, with the project fps and path
    expect(calls.at(-1)).toEqual({ channel: 'media:import', req: { paths: ['/elsewhere/other.mp4'], projectFps: 30, projectPath: '/work/p.beto.json' } });
    // Assert: the asset keeps ITS id (clips still point to it) but has the imported file's identity
    expect(store.getState().project?.assets[0]).toEqual({ ...a, originalPath: imported.originalPath, relativePath: imported.relativePath, fingerprint: imported.fingerprint, probe: imported.probe });
    expect(store.getState().project?.assets).toHaveLength(2);
    expect(found).toEqual([[a.id]]);
    expect(deps.afterRelink).toHaveBeenCalledTimes(1);
    expect(ui.get().mismatch).toEqual({});
  });

  it('test_relinkFlow_accept_mismatched_file_without_a_pending_candidate_does_nothing', async () => {
    // Arrange
    const { flow, calls } = setup();
    // Act
    await flow.acceptMismatchedFile('nobody-asked');
    // Assert
    expect(calls).toEqual([]);
  });

  it('test_relinkFlow_import_failure_keeps_the_asset_missing_and_shows_the_error', async () => {
    // Arrange
    const { flow, ui, found, store, assets } = setup({
      replies: { 'dialog:openMedia': files('/e/o.mp4'), 'media:relinkCheck': mismatch({ sizeBytes: 5, headTailSha256: 'c'.repeat(64), durationUs: 1 }), 'media:import': ok({ assets: [], failed: [{ path: '/e/o.mp4', error: { code: 'MEDIA_UNSUPPORTED', message: 'x', retryable: false } }], jobs: [] }) },
    });
    const a = assets[0];
    if (!a) throw new Error('asset');
    await flow.pickFileFor(a.id);
    // Act
    await flow.acceptMismatchedFile(a.id);
    // Assert
    expect(ui.get().notice).toMatchObject({ kind: 'error', code: 'MEDIA_UNSUPPORTED' });
    expect(found).toEqual([]);
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_relinkFlow_store_rejecting_the_relink_keeps_the_asset_missing_and_shows_the_error', async () => {
    // Arrange: a file shorter than the clip's source range breaks SOURCE_RANGE_INVALID, so the store refuses the edit
    const short = replacement();
    const { flow, ui, found, store, assets } = setup({
      replies: { 'dialog:openMedia': files('/e/o.mp4'), 'media:relinkCheck': mismatch({ sizeBytes: 5, headTailSha256: 'c'.repeat(64), durationUs: 1 }), 'media:import': ok({ assets: [{ ...short, probe: { ...short.probe, durationUs: 1_000_000 } }], failed: [], jobs: [] }) },
    });
    const a = assets[0];
    if (!a) throw new Error('asset');
    await flow.pickFileFor(a.id);
    // Act
    await flow.acceptMismatchedFile(a.id);
    // Assert
    expect(ui.get().notice).toMatchObject({ kind: 'error', code: 'VALIDATION_ERROR' });
    expect(found).toEqual([]);
    expect(store.getState().project?.assets[0]?.originalPath).toBe('/old/a.mp4');
  });
});

describe('relinkFlow small pieces', () => {
  it('test_relinkFlow_dismiss_mismatch_forgets_only_that_asset', () => {
    // Arrange
    const { flow, ui } = setup();
    ui.set({ mismatch: { a: '/x/a.mp4', b: '/x/b.mp4' } });
    // Act
    flow.dismissMismatch('a');
    // Assert
    expect(ui.get().mismatch).toEqual({ b: '/x/b.mp4' });
  });

  it('test_markAssetsFound_removes_only_the_given_ids_from_missingAssetIds', () => {
    // Arrange
    projectUi.set({ missingAssetIds: ['a', 'b', 'c'] });
    // Act
    markAssetsFound(['b', 'zzz']);
    // Assert
    expect(projectUi.get().missingAssetIds).toEqual(['a', 'c']);
  });
});
