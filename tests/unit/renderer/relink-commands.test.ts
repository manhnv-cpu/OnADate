import { describe, expect, it } from 'vitest';
import type { MediaAsset } from '@shared/project/project-types';
import { relinkAssetCommand, relinkAssetsCommand, relativePathFrom } from '../../../src/renderer/features/relink/relink-commands';
import { createProjectStore } from '../../../src/renderer/state/project-store';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';

const moved = (a: MediaAsset, to: string): Pick<MediaAsset, 'originalPath' | 'relativePath' | 'fingerprint' | 'probe'> => ({
  originalPath: to,
  relativePath: `../${to.split('/').at(-1)}`,
  fingerprint: a.fingerprint,
  probe: a.probe,
});

describe('relinkAssetCommand', () => {
  it('test_relinkAssetCommand_updates_paths_keeps_asset_id_and_undo_restores', () => {
    // Arrange: a project whose clip uses the asset that is going to be relinked
    const asset = makeAsset({ originalPath: '/old/place/a.mp4', relativePath: '../old/a.mp4' });
    const track = makeTrack('video');
    const clip = makeClip({ trackId: track.id, assetId: asset.id });
    const store = createProjectStore();
    const project = makeProject({ assets: [asset], tracks: [track], clips: [clip] });
    store.load(project, '/projects/p.beto.json');
    // Act
    const result = store.apply(relinkAssetCommand(asset.id, moved(asset, '/new/place/a.mp4')));
    // Assert: paths changed, id and the clip's reference kept
    const after = store.getState().project;
    expect(result.ok).toBe(true);
    expect(after?.assets[0]).toEqual({ ...asset, originalPath: '/new/place/a.mp4', relativePath: '../a.mp4' });
    expect(after?.clips[0]?.assetId).toBe(asset.id);
    expect(store.getState().dirty).toBe(true);
    // Act: undo
    store.undo();
    // Assert: the old paths are back, and the project is clean again
    expect(store.getState().project).toEqual(project);
    expect(store.getState().dirty).toBe(false);
  });

  it('test_relinkAssetCommand_takes_the_new_fingerprint_and_probe', () => {
    // Arrange: "use this file anyway" brings a new fingerprint and probe
    const asset = makeAsset();
    const store = createProjectStore();
    store.load(makeProject({ assets: [asset] }), null);
    const other = makeAsset();
    const replacement = { originalPath: '/other.mp4', relativePath: null, fingerprint: { ...other.fingerprint, headTailSha256: 'b'.repeat(64) }, probe: { ...other.probe, durationUs: 9_000_000 } };
    // Act
    store.apply(relinkAssetCommand(asset.id, replacement));
    // Assert
    expect(store.getState().project?.assets[0]).toEqual({ ...asset, ...replacement });
  });

  it('test_relinkAssetCommand_unknown_asset_is_rejected_and_project_unchanged', () => {
    // Arrange
    const asset = makeAsset();
    const store = createProjectStore();
    store.load(makeProject({ assets: [asset] }), null);
    // Act
    const result = store.apply(relinkAssetCommand('00000000-0000-4000-8000-00000000ffff', moved(asset, '/x/a.mp4')));
    // Assert
    expect(result).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(store.getState().canUndo).toBe(false);
  });

  it('test_relinkAssetsCommand_many_assets_is_one_undo_step', () => {
    // Arrange
    const a = makeAsset({ originalPath: '/old/a.mp4' });
    const b = makeAsset({ originalPath: '/old/b.mp4' });
    const store = createProjectStore();
    store.load(makeProject({ assets: [a, b] }), null);
    // Act
    store.apply(relinkAssetsCommand([{ assetId: a.id, ...moved(a, '/n/a.mp4') }, { assetId: b.id, ...moved(b, '/n/b.mp4') }]));
    // Assert: both changed; one undo restores both
    expect(store.getState().project?.assets.map((x) => x.originalPath)).toEqual(['/n/a.mp4', '/n/b.mp4']);
    store.undo();
    expect(store.getState().project?.assets.map((x) => x.originalPath)).toEqual(['/old/a.mp4', '/old/b.mp4']);
    expect(store.getState().canUndo).toBe(false);
  });
});

describe('relativePathFrom', () => {
  it.each([
    ['/projects/p.beto.json', '/projects/media/a.mp4', 'media/a.mp4'],
    ['/projects/p.beto.json', '/media/a.mp4', '../media/a.mp4'],
    ['/a/b/c/p.beto.json', '/a/x/a.mp4', '../../x/a.mp4'],
    ['/p.beto.json', '/a.mp4', 'a.mp4'],
  ])('test_relativePathFrom_%s_to_%s_is_%s', (project, file, expected) => {
    // Arrange + Act + Assert
    expect(relativePathFrom(project, file)).toBe(expected);
  });

  it('test_relativePathFrom_unsaved_project_is_null', () => {
    // Arrange + Act + Assert
    expect(relativePathFrom(null, '/media/a.mp4')).toBeNull();
  });
});
