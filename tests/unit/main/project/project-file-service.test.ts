import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openProjectFile, saveProjectFile } from '../../../../src/main/project/project-file-service';
import type { ProjectV1 } from '../../../../src/shared/project/project-types';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../../../support/project-builder';
import { CURRENT_SCHEMA_VERSION } from '@shared/project/project-types';

let dir: string;
beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-pfs-')))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const sha = (p: string): string => createHash('sha256').update(readFileSync(p)).digest('hex');
const noGrant = (c: string): string => c;

/** 10 clips on one track (a crossfade overlap between the first two), 3 text overlays, 20 cues, 2 transitions. */
function richProject(): ProjectV1 {
  const video = makeTrack('video');
  const text = makeTrack('text');
  const sub = makeTrack('subtitle');
  const asset = makeAsset();
  const fade = 500_000;
  const clips = Array.from({ length: 10 }, (_, i) => makeClip({ trackId: video.id, assetId: asset.id, timelineStartUs: i * 4_000_000 - (i === 1 ? fade : 0) }));
  const [first, second, last] = [clips[0], clips[1], clips[9]];
  const transitions = [
    makeTransition({ trackId: video.id, fromClipId: first?.id ?? null, toClipId: second?.id ?? null, durationUs: fade }),
    makeTransition({ trackId: video.id, kind: 'fadeToBlack', fromClipId: last?.id ?? null, durationUs: fade }),
  ];
  return makeProject({
    assets: [asset],
    tracks: [video, text, sub],
    clips,
    textOverlays: [0, 1, 2].map((i) => makeTextOverlay({ trackId: text.id, timelineStartUs: i * 3_000_000, text: `Tiêu đề ${i}` })),
    subtitleCues: Array.from({ length: 20 }, (_, i) => makeCue({ trackId: sub.id, startUs: i * 1_000_000, endUs: i * 1_000_000 + 900_000, text: `Câu ${i}` })),
    transitions,
  });
}

describe('projectService', () => {
  it('test_projectService_save_then_open_10clips_3text_20cues_2transitions_deep_equal', async () => {
    // Arrange
    const project = richProject();
    const file = join(dir, 'p.beto.json');
    // Act
    const saved = await saveProjectFile(file, project);
    const opened = await openProjectFile(file, { grant: noGrant });
    // Assert (AC-002)
    expect(saved.ok).toBe(true);
    expect(opened.ok).toBe(true);
    if (opened.ok) {
      expect(opened.data.project).toEqual(project);
      expect(opened.data.migratedFrom).toBeUndefined();
      expect(opened.data.missingAssetIds).toEqual([project.assets[0]?.id]); // /media/<id>.mp4 does not exist
    }
    expect(project.clips).toHaveLength(10);
    expect(readdirSync(dir)).toEqual(['p.beto.json']);
  });

  it('test_projectService_open_newer_schema_returns_PROJECT_SCHEMA_UNSUPPORTED_file_bytes_unchanged', async () => {
    // Arrange (AC-003)
    const file = join(dir, 'new.beto.json');
    writeFileSync(file, JSON.stringify({ ...makeProject(), schemaVersion: CURRENT_SCHEMA_VERSION + 1, futureField: { a: 1 } }));
    const before = sha(file);
    // Act
    const opened = await openProjectFile(file, { grant: noGrant });
    // Assert
    expect(opened).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_UNSUPPORTED' } });
    expect(sha(file)).toBe(before);
    expect(readdirSync(dir)).toEqual(['new.beto.json']);
  });

  it('test_projectService_save_over_a_newer_schema_file_is_refused_bytes_unchanged', async () => {
    // Arrange: the target holds a newer-version project; saving current data there would silently downgrade it
    const file = join(dir, 'new.beto.json');
    writeFileSync(file, JSON.stringify({ ...makeProject(), schemaVersion: CURRENT_SCHEMA_VERSION + 1 }));
    const before = sha(file);
    // Act
    const saved = await saveProjectFile(file, makeProject());
    // Assert
    expect(saved).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_UNSUPPORTED' } });
    expect(sha(file)).toBe(before);
    expect(readdirSync(dir)).toEqual(['new.beto.json']);
  });

  it('test_projectService_open_moved_project_resolves_relativePath', async () => {
    // Arrange: the whole folder moved, so originalPath is stale but media/clip.mp4 still sits next to the project file
    mkdirSync(join(dir, 'moved', 'media'), { recursive: true });
    writeFileSync(join(dir, 'moved', 'media', 'clip.mp4'), 'x');
    const asset = makeAsset({ originalPath: '/old/place/media/clip.mp4', relativePath: 'media/clip.mp4' });
    const file = join(dir, 'moved', 'p.beto.json');
    writeFileSync(file, JSON.stringify(makeProject({ assets: [asset] })));
    const granted: string[] = [];
    // Act
    const opened = await openProjectFile(file, { grant: (c) => (granted.push(c), c) });
    // Assert
    expect(opened.ok).toBe(true);
    if (opened.ok) {
      expect(opened.data.missingAssetIds).toEqual([]);
      expect(opened.data.project.assets[0]?.originalPath).toBe(join(dir, 'moved', 'media', 'clip.mp4'));
    }
    expect(granted).toEqual([join(dir, 'moved', 'media', 'clip.mp4')]);
  });

  it('test_projectService_open_missing_media_lists_missingAssetIds', async () => {
    // Arrange: one asset present at originalPath, one gone, one that is a directory named like media
    mkdirSync(join(dir, 'dir.mp4'));
    writeFileSync(join(dir, 'here.mp4'), 'x');
    const here = makeAsset({ originalPath: join(dir, 'here.mp4') });
    const gone = makeAsset({ originalPath: join(dir, 'gone.mp4') });
    const notAFile = makeAsset({ originalPath: join(dir, 'dir.mp4') });
    const file = join(dir, 'p.beto.json');
    writeFileSync(file, JSON.stringify(makeProject({ assets: [here, gone, notAFile] })));
    // Act
    const opened = await openProjectFile(file, { grant: noGrant });
    // Assert
    expect(opened.ok && opened.data.missingAssetIds).toEqual([gone.id, notAFile.id]);
  });

  it('test_projectService_open_asset_with_non_media_extension_is_missing_and_never_granted', async () => {
    // Arrange: a crafted project points an asset at a private non-media file
    writeFileSync(join(dir, 'secret.txt'), 'private');
    const evil = makeAsset({ originalPath: join(dir, 'secret.txt'), relativePath: 'secret.txt' });
    const file = join(dir, 'p.beto.json');
    writeFileSync(file, JSON.stringify(makeProject({ assets: [evil] })));
    const granted: string[] = [];
    // Act
    const opened = await openProjectFile(file, { grant: (c) => (granted.push(c), c) });
    // Assert
    expect(opened.ok && opened.data.missingAssetIds).toEqual([evil.id]);
    expect(granted).toEqual([]);
  });

  it('test_projectService_first_save_after_migration_writes_bak', async () => {
    // Arrange: a version-0 file and a chain 0 -> 1 -> 2 -> current
    const file = join(dir, 'old.beto.json');
    const v0 = JSON.stringify({ ...makeProject({ name: 'Cũ' }), schemaVersion: 0 });
    writeFileSync(file, v0);
    const registry = { 0: (d: Record<string, unknown>) => d, 1: (d: Record<string, unknown>) => d, 2: (d: Record<string, unknown>) => d };
    // Act
    const opened = await openProjectFile(file, { grant: noGrant, registry });
    expect(opened.ok && opened.data.migratedFrom).toBe(0);
    expect(readFileSync(file, 'utf8')).toBe(v0); // opening wrote nothing
    if (!opened.ok) return;
    const first = await saveProjectFile(file, { ...opened.data.project, name: 'Mới' });
    const second = await saveProjectFile(file, { ...opened.data.project, name: 'Mới 2' });
    // Assert: backup holds the original bytes, taken once; the live file is now the current version
    expect(first.ok && second.ok).toBe(true);
    expect(readFileSync(join(dir, 'old.v0.bak.json'), 'utf8')).toBe(v0);
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ schemaVersion: CURRENT_SCHEMA_VERSION, name: 'Mới 2' });
    expect(readdirSync(dir).sort()).toEqual(['old.beto.json', 'old.v0.bak.json']);
  });

  it('test_projectService_save_current_version_file_writes_no_bak', async () => {
    const file = join(dir, 'p.beto.json');
    await saveProjectFile(file, makeProject());
    await saveProjectFile(file, makeProject({ name: 'again' }));
    expect(readdirSync(dir)).toEqual(['p.beto.json']);
  });

  it('test_projectService_save_invalid_project_returns_PROJECT_SCHEMA_INVALID_and_writes_nothing', async () => {
    const file = join(dir, 'p.beto.json');
    const bad = makeProject({ clips: [makeClip({ trackId: 'x', assetId: 'y' })] });
    expect(await saveProjectFile(file, bad)).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_INVALID' } });
    expect(existsSync(file)).toBe(false);
  });

  it('test_projectService_save_into_a_missing_folder_returns_IO_error_not_throw', async () => {
    expect(await saveProjectFile(join(dir, 'no-such-dir', 'p.beto.json'), makeProject())).toMatchObject({ ok: false, error: { code: 'IO_PERMISSION_DENIED' } });
  });

  it('test_projectService_open_200clips_le_1000ms', async () => {
    // Arrange: 200 assets and 200 clips; half of the media is gone so both lookups (original, relative) run
    const track = makeTrack('video');
    const assets = Array.from({ length: 200 }, (_, i) => makeAsset({ originalPath: join(dir, `m${i}.mp4`), relativePath: `m${i}.mp4` }));
    const clips = assets.map((a, i) => makeClip({ trackId: track.id, assetId: a.id, timelineStartUs: i * 4_000_000 }));
    for (const a of assets.slice(0, 100)) writeFileSync(a.originalPath, 'x');
    const file = join(dir, 'big.beto.json');
    writeFileSync(file, JSON.stringify(makeProject({ assets, tracks: [track], clips })));
    // Act
    const t0 = performance.now();
    const opened = await openProjectFile(file, { grant: noGrant });
    const elapsed = performance.now() - t0;
    // Assert (threshold: AC-040 budget)
    expect(opened.ok && opened.data.missingAssetIds).toHaveLength(100);
    expect(elapsed).toBeLessThanOrEqual(1000);
  });
});
