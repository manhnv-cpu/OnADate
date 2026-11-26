// AC-005 (project whose media moved: folder search relinks all, reopen has no missing asset) and the relinkCheck verdicts,
// against real fixtures, real ffprobe, the real path guard and the real project file service. Only the folder pick is skipped
// (a dialog): allowSearchRoot is exactly what dialog:pickFolder does with the folder it returns.
import { copyFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { MediaAsset, ProjectV1 } from '@shared/project/project-types';
import { importMedia } from '../../../src/main/media/media-import-service';
import { checkRelinkCandidate, searchRelinkFolder } from '../../../src/main/media/relink-service';
import { openProjectFile, saveProjectFile } from '../../../src/main/project/project-file-service';
import { allowRead, allowSearchRoot } from '../../../src/main/security/path-guard';
import { relativePathFrom, relinkAssetsCommand } from '../../../src/renderer/features/relink/relink-commands';
import { createProjectStore } from '../../../src/renderer/state/project-store';
import { makeProject } from '../../support/project-builder';
import { setupMediaHarness } from '../media/media-harness';
import type { MediaHarness } from '../media/media-harness';

const FIVE = ['beepflash-1080p30-30s.mp4', 'coded-1080p30-h264-10s.mp4', 'coded-1080p60-h264-10s.mp4', 'sine-1khz-10s.wav', 'audio-only-30s.m4a'];
let h: MediaHarness;
beforeAll(() => void (h = setupMediaHarness()));
afterAll(() => h.cleanup());

interface Scenario {
  projectPath: string;
  assets: MediaAsset[];
  /** Where each asset's file lives after the move (the original path no longer exists). */
  movedTo: Map<string, string>;
  movedDir: string;
}
let scenarioNo = 0;
/** Saves a project with `names` imported, then moves every media file into `<scenario>/moved/...` under a new name. */
async function savedProjectWithMovedMedia(names: string[]): Promise<Scenario> {
  scenarioNo += 1;
  const base = `s${scenarioNo}`;
  const projectPath = join(h.dir, 'media', base, 'project.beto.json');
  const originals = names.map((n) => h.place(`${base}/orig/${n}`, n));
  const imported = await importMedia({ paths: originals, projectFps: 30, projectPath });
  if (!imported.ok) throw new Error(imported.error.code);
  await h.idle();
  const saved = await saveProjectFile(projectPath, makeProject({ assets: imported.data.assets }));
  if (!saved.ok) throw new Error(saved.error.code);
  const movedDir = join(h.dir, 'media', base, 'moved');
  const movedTo = new Map<string, string>();
  imported.data.assets.forEach((asset, i) => {
    const target = join(movedDir, `sub-${i % 2}`, `renamed-${i}${asset.originalPath.slice(asset.originalPath.lastIndexOf('.'))}`);
    mkdirSync(dirname(target), { recursive: true });
    renameSync(asset.originalPath, target);
    movedTo.set(asset.id, target);
  });
  return { projectPath, assets: imported.data.assets, movedTo, movedDir };
}
const open = async (projectPath: string) => {
  const r = await openProjectFile(projectPath, { grant: allowRead });
  if (!r.ok) throw new Error(r.error.code);
  return r.data;
};
/** The renderer side of "apply": relink commands on a store holding the opened project, then the manual save. */
async function applyMatches(opened: { project: ProjectV1 }, projectPath: string, matches: { assetId: string; path: string }[]): Promise<void> {
  const store = createProjectStore();
  store.load(opened.project, projectPath);
  const updates = matches.map((m) => {
    const asset = opened.project.assets.find((a) => a.id === m.assetId);
    if (!asset) throw new Error('unknown asset');
    return { assetId: m.assetId, originalPath: m.path, relativePath: relativePathFrom(projectPath, m.path), fingerprint: asset.fingerprint, probe: asset.probe };
  });
  expect(store.apply(relinkAssetsCommand(updates)).ok).toBe(true);
  const project = store.getState().project;
  if (!project) throw new Error('no project');
  expect((await saveProjectFile(projectPath, project)).ok).toBe(true);
}

describe('relink', () => {
  it('test_relink_project_5_assets_moved_folder_all_relinked_no_missing', async () => {
    // Arrange: AC-005. Saved project, 5 files moved (and renamed) into one folder, plus a same-size decoy with other bytes
    const s = await savedProjectWithMovedMedia(FIVE);
    const decoy = Buffer.from(readFileSync(s.movedTo.get(s.assets[0]?.id ?? '') ?? ''));
    decoy.writeUInt8(decoy.readUInt8(0) ^ 0xff, 0);
    writeFileSync(join(s.movedDir, 'decoy.mp4'), decoy);
    const before = await open(s.projectPath);
    expect(before.missingAssetIds).toHaveLength(5);
    // Act: the user picks the folder (grant), main searches it
    allowSearchRoot(s.movedDir);
    const found = await searchRelinkFolder(s.movedDir, before.project.assets);
    // Assert: every asset resolved to its own moved file, the decoy matched nothing
    if (!found.ok) throw new Error(found.error.code);
    expect(found.data.unresolved).toEqual([]);
    expect(Object.fromEntries(found.data.matches.map((m) => [m.assetId, m.path]))).toEqual(Object.fromEntries(s.movedTo));
    // Act: apply, save, reopen
    await applyMatches(before, s.projectPath, found.data.matches);
    const reopened = await open(s.projectPath);
    // Assert: nothing is missing any more, ids are the originals
    expect(reopened.missingAssetIds).toEqual([]);
    expect(reopened.project.assets.map((a) => a.id)).toEqual(s.assets.map((a) => a.id));
  });

  it('test_relink_folder_with_only_some_files_relinks_those_and_reports_the_rest_unresolved', async () => {
    // Arrange: 3 of 5 files are in the chosen folder (the other two moved out of reach)
    const s = await savedProjectWithMovedMedia(FIVE);
    const lost = s.assets.slice(3).map((a) => a.id);
    const elsewhere = join(h.dir, 'media', `lost-${scenarioNo}`);
    mkdirSync(elsewhere, { recursive: true });
    for (const id of lost) renameSync(s.movedTo.get(id) ?? '', join(elsewhere, id));
    const before = await open(s.projectPath);
    allowSearchRoot(s.movedDir);
    // Act
    const found = await searchRelinkFolder(s.movedDir, before.project.assets);
    if (!found.ok) throw new Error(found.error.code);
    await applyMatches(before, s.projectPath, found.data.matches);
    // Assert
    expect(found.data.unresolved).toEqual(lost);
    expect((await open(s.projectPath)).missingAssetIds).toEqual(lost);
  });

  it('test_relinkCheck_real_files_match_for_the_moved_file_and_mismatch_for_another_video', async () => {
    // Arrange
    const s = await savedProjectWithMovedMedia(['coded-1080p30-h264-10s.mp4', 'coded-1080p60-h264-10s.mp4']);
    const [first, second] = s.assets;
    if (!first || !second) throw new Error('assets');
    const rightFile = allowRead(s.movedTo.get(first.id) ?? '');
    const otherFile = allowRead(s.movedTo.get(second.id) ?? '');
    // Act
    const right = await checkRelinkCandidate(first, rightFile);
    const wrong = await checkRelinkCandidate(first, otherFile);
    // Assert: AC-006 verdicts: match carries the file's own fingerprint; mismatch is not retryable and says what the file is
    expect(right).toEqual({ ok: true, data: { match: true, candidateFingerprint: first.fingerprint } });
    expect(wrong).toMatchObject({
      ok: false,
      error: { code: 'FINGERPRINT_MISMATCH', retryable: false, details: { candidateFingerprint: { sizeBytes: second.fingerprint.sizeBytes, headTailSha256: second.fingerprint.headTailSha256, durationUs: second.probe.durationUs } } },
    });
  });

  it('test_relink_paths_without_a_grant_are_refused_by_the_real_path_guard', async () => {
    // Arrange: a copy of the right bytes in a folder nobody picked
    const s = await savedProjectWithMovedMedia(['coded-1080p30-h264-10s.mp4']);
    const asset = s.assets[0];
    if (!asset) throw new Error('asset');
    const stranger = join(h.dir, 'never-picked');
    mkdirSync(stranger, { recursive: true });
    copyFileSync(s.movedTo.get(asset.id) ?? '', join(stranger, 'a.mp4'));
    // Act
    const file = await checkRelinkCandidate(asset, join(stranger, 'a.mp4'));
    const folder = await searchRelinkFolder(stranger, [asset]);
    // Assert
    expect(file).toMatchObject({ ok: false, error: { code: 'MEDIA_NOT_FOUND' } });
    expect(folder).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', retryable: false } });
  });

  it('test_mediaImport_file_under_a_picked_folder_is_refused', async () => {
    // Arrange: S-01, the folder was picked for the search; its files were never picked
    const s = await savedProjectWithMovedMedia(['coded-1080p30-h264-10s.mp4']);
    allowSearchRoot(s.movedDir);
    const inside = s.movedTo.values().next().value ?? '';
    // Act
    const r = await importMedia({ paths: [inside], projectFps: 30 });
    // Assert
    expect(r.ok && r.data.assets).toEqual([]);
    expect(r.ok && r.data.failed[0]?.error.code).toBe('MEDIA_NOT_FOUND');
  });

  it('test_relinkSearch_root_that_is_or_is_inside_a_cache_folder_is_IO_PERMISSION_DENIED', async () => {
    // Arrange: S-02, the harness cache lives in <dir>/cache; <cache>/proxies and a folder below it are refused
    const s = await savedProjectWithMovedMedia(['coded-1080p30-h264-10s.mp4']);
    const asset = s.assets[0];
    if (!asset) throw new Error('asset');
    const proxies = join(h.dir, 'cache', 'proxies');
    const below = join(proxies, 'some-key');
    mkdirSync(below, { recursive: true });
    allowSearchRoot(proxies);
    allowSearchRoot(below);
    // Act
    const is = await searchRelinkFolder(proxies, [asset]);
    const inside = await searchRelinkFolder(below, [asset]);
    // Assert
    expect(is).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'cache-folder' } } });
    expect(inside).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED', details: { reason: 'cache-folder' } } });
  });

  it('test_relinkSearch_root_that_holds_the_real_cache_still_searches_and_never_matches_a_cache_file', async () => {
    // Arrange: the root (harness dir) holds the cache, like picking the home folder; a copy of the clip sits in the cache
    const s = await savedProjectWithMovedMedia(['coded-1080p30-h264-10s.mp4']);
    const asset = s.assets[0];
    if (!asset) throw new Error('asset');
    const cacheCopy = join(h.dir, 'cache', 'proxies', 'copy-key', 'copy.mp4');
    mkdirSync(dirname(cacheCopy), { recursive: true });
    copyFileSync(s.movedTo.get(asset.id) ?? '', cacheCopy);
    allowSearchRoot(h.dir);
    // Act
    const r = await searchRelinkFolder(h.dir, [asset]);
    // Assert: it ran and found a copy that is not the cache one
    if (!r.ok) throw new Error(r.error.code);
    expect(r.data.matches).toHaveLength(1);
    expect(r.data.matches[0]?.path.startsWith(join(h.dir, 'cache'))).toBe(false);
  });
});
