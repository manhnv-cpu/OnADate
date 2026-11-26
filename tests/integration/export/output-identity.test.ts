// S-03 (audit T-014, re-audit T-021): an export never writes over a file the job reads, whatever the path says: same dev:ino,
// hard link or symlink. Checked at export:start and again right before the `.part` is published. The first tests need no FFmpeg run.
import { linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { spawnCount } from '../../../src/main/ffmpeg/spawn-ffmpeg';
import { finalizeExportOutput } from '../../../src/main/export/export-service';
import { allowRead, allowWrite, clearGrants } from '../../../src/main/security/path-guard';
import { makeClip, makeProject, makeTrack } from '../../support/project-builder';
import { setupExportHarness } from './export-harness';
import type { ExportHarness } from './export-harness';

let h: ExportHarness;
beforeAll(() => void (h = setupExportHarness()));
afterAll(() => h.cleanup());

describe('export start refuses an output that is an input', () => {
  function projectOn(clip: string) {
    const asset = h.asset('coded-1080p30-h264-10s.mp4');
    asset.originalPath = clip;
    const v = makeTrack('video');
    return makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: 2_000_000 })] });
  }

  it.each([false, true])('test_exportStart_output_identical_to_job_input_is_refused (overwrite=%s)', async (overwrite) => {
    // Arrange: the input is read-granted, then the same path gets a write grant (the stale-grant case of S-03)
    const clip = h.place(`ident-${overwrite}.mp4`, 'coded-1080p30-h264-10s.mp4');
    allowWrite(clip);
    const before = statSync(clip);
    const spawned = spawnCount();
    // Act
    const r = await h.start(projectOn(clip), { outputPath: clip, overwrite });
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'is-input' } } });
    const after = statSync(clip);
    expect([after.size, after.mtimeMs]).toEqual([before.size, before.mtimeMs]);
    expect(spawnCount()).toBe(spawned);
    expect(readdirSync(h.exportTmp)).toEqual([]);
  });

  it('test_exportStart_output_hardlink_of_input_is_refused', async () => {
    // Arrange: another name for the very same file
    const clip = h.place('hl-source.mp4', 'coded-1080p30-h264-10s.mp4');
    const alias = join(h.dir, 'out', 'hardlink.mp4');
    mkdirSync(join(h.dir, 'out'), { recursive: true });
    linkSync(clip, alias);
    allowWrite(alias);
    const spawned = spawnCount();
    // Act
    const r = await h.start(projectOn(clip), { outputPath: alias, overwrite: true });
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'is-input' } } });
    expect(spawnCount()).toBe(spawned);
    expect(statSync(clip).size).toBeGreaterThan(0);
  });
});

describe('finalizeExportOutput', () => {
  let dir: string;
  beforeEach(() => void (dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-final-')))));
  afterEach(() => {
    clearGrants();
    rmSync(dir, { recursive: true, force: true });
  });
  const part = (): string => {
    const p = join(dir, 'out.part.mp4');
    writeFileSync(p, 'new video');
    return p;
  };

  it('test_finalizeExportOutput_target_became_input_alias_refused_part_removed', async () => {
    // Arrange: while ffmpeg ran, a hard link of an input appeared at the target
    const input = allowRead(join(dir, 'in.mp4'));
    writeFileSync(input, 'precious source');
    const target = join(dir, 'out.mp4');
    linkSync(input, target);
    const p = part();
    // Act
    const r = await finalizeExportOutput(p, target, [input], true);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'is-input' } } });
    expect(readFileSync(input, 'utf8')).toBe('precious source');
    expect(existsSync(p)).toBe(false);
  });

  it('test_finalizeExportOutput_symlink_target_pointing_at_input_refused', async () => {
    // Arrange
    const input = join(dir, 'in.mp4');
    writeFileSync(input, 'precious source');
    const target = join(dir, 'out.mp4');
    symlinkSync(input, target);
    const p = part();
    // Act
    const r = await finalizeExportOutput(p, target, [input], true);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { details: { reason: 'is-input' } } });
    expect(readFileSync(input, 'utf8')).toBe('precious source');
  });

  it('test_finalizeExportOutput_no_overwrite_existing_target_returns_exists_target_unchanged', async () => {
    // Arrange
    const target = join(dir, 'out.mp4');
    writeFileSync(target, 'someone else');
    const p = part();
    // Act
    const r = await finalizeExportOutput(p, target, [], false);
    // Assert: link(2) said EEXIST; the target is untouched and the part is gone
    expect(r).toMatchObject({ ok: false, error: { code: 'EXPORT_OUTPUT_EXISTS', details: { reason: 'exists' } } });
    expect(readFileSync(target, 'utf8')).toBe('someone else');
    expect(existsSync(p)).toBe(false);
  });

  it('test_finalizeExportOutput_unrelated_target_published', async () => {
    // Arrange
    const target = join(dir, 'out.mp4');
    const p = part();
    // Act
    const r = await finalizeExportOutput(p, target, [join(dir, 'unrelated.mp4')], false);
    // Assert
    expect(r).toEqual({ ok: true, data: {} });
    expect(readFileSync(target, 'utf8')).toBe('new video');
    expect(readdirSync(dir)).toEqual(['out.mp4']);
  });

  it('test_finalizeExportOutput_overwrite_true_replaces_a_different_existing_file', async () => {
    // Arrange
    const target = join(dir, 'out.mp4');
    writeFileSync(target, 'old');
    const p = part();
    // Act
    const r = await finalizeExportOutput(p, target, [], true);
    // Assert
    expect(r.ok).toBe(true);
    expect(readFileSync(target, 'utf8')).toBe('new video');
    expect(existsSync(p)).toBe(false);
  });

  it('test_finalizeExportOutput_missing_part_returns_INTERNAL_without_leaking_the_path', async () => {
    // Arrange + Act
    const r = await finalizeExportOutput(join(dir, 'gone.part.mp4'), join(dir, 'out.mp4'), [], false);
    // Assert
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL' } });
    expect(JSON.stringify(r)).not.toContain(dir);
  });
});
