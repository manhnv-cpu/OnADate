import { describe, expect, it } from 'vitest';
import { MIGRATIONS, migrateToCurrent } from '../../../src/shared/project-migrations';
import { CURRENT_SCHEMA_VERSION } from '../../../src/shared/project/project-types';
import { validateProjectV1 } from '../../../src/shared/project/project-schema';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../support/project-builder';

describe('migrations', () => {
  it('test_migrations_v1_fixture_validates_unchanged', () => {
    // Arrange: a v1 document with content in every list
    const track = makeTrack('video');
    const asset = makeAsset();
    const doc = JSON.parse(JSON.stringify(makeProject({ assets: [asset], tracks: [track], clips: [makeClip({ trackId: track.id, assetId: asset.id })] }))) as unknown;
    // Act
    const result = migrateToCurrent(doc);
    // Assert
    expect(result).toEqual({ ok: true, data: { doc, from: CURRENT_SCHEMA_VERSION } });
    if (result.ok) expect(validateProjectV1(result.data.doc).ok).toBe(true);
  });

  it('test_migrations_v1_project_migrates_to_v2_unchanged_except_version', () => {
    // Arrange: a v1 document as written by BETO 0.1.1 (16:9, old preset in lastExport, content in every list)
    const track = makeTrack('video');
    const asset = makeAsset();
    const v2 = JSON.parse(JSON.stringify(makeProject({ assets: [asset], tracks: [track], clips: [makeClip({ trackId: track.id, assetId: asset.id })], lastExport: { presetId: '720p', quality: 2, burnSubtitles: false } }))) as Record<string, unknown>;
    const v1 = { ...v2, schemaVersion: 1 };
    // Act
    const result = migrateToCurrent(v1);
    // Assert: identity migration, only the version moves; the input is not mutated
    expect(result).toEqual({ ok: true, data: { doc: v2, from: 1 } });
    if (result.ok) expect(validateProjectV1(result.data.doc).ok).toBe(true);
    expect(v1.schemaVersion).toBe(1);
    expect(Object.keys(MIGRATIONS)).toEqual(['1', '2']); // 1 -> 2 (T-110) and 2 -> 3 (T-111) are identity steps
    expect(MIGRATIONS[1]?.({ a: 1 })).toEqual({ a: 1 });
  });

  it('test_migrations_v2_project_migrates_to_v3_unchanged_except_version', () => {
    // Arrange: a v2 document as written by T-110 (4:3 project, new preset in lastExport, content in every list)
    const track = makeTrack('video');
    const asset = makeAsset();
    const v3 = JSON.parse(JSON.stringify(makeProject({ settings: { aspect: '4:3', width: 1440, height: 1080, fps: 30, sampleRate: 48000 }, assets: [asset], tracks: [track], clips: [makeClip({ trackId: track.id, assetId: asset.id })], lastExport: { presetId: '1080p-4x3', quality: 2, burnSubtitles: false } }))) as Record<string, unknown>;
    const v2 = { ...v3, schemaVersion: 2 };
    // Act
    const result = migrateToCurrent(v2);
    // Assert: identity migration (v3 only adds the image kind and the optional probe.mirrored); the input is not mutated
    expect(CURRENT_SCHEMA_VERSION).toBe(3);
    expect(result).toEqual({ ok: true, data: { doc: v3, from: 2 } });
    if (result.ok) expect(validateProjectV1(result.data.doc).ok).toBe(true);
    expect(v2.schemaVersion).toBe(2);
    expect(MIGRATIONS[2]?.({ b: 2 })).toEqual({ b: 2 });
  });

  it('test_migrations_injected_chain_v0_to_v1_applies_in_order', () => {
    // Arrange: 0 -> 1 -> 2 -> 3, each step records itself
    const calls: number[] = [];
    const step = (from: number) => (d: Record<string, unknown>) => {
      calls.push(from);
      return { ...d, trail: [...((d.trail as number[] | undefined) ?? []), from] };
    };
    const registry = { 0: step(0), 1: step(1), 2: step(2) };
    // Act
    const result = migrateToCurrent({ schemaVersion: 0, name: 'old' }, registry, 3);
    // Assert
    expect(calls).toEqual([0, 1, 2]);
    expect(result).toEqual({ ok: true, data: { doc: { schemaVersion: 3, name: 'old', trail: [0, 1, 2] }, from: 0 } });
  });

  it('test_migrations_chain_ends_at_the_current_version_with_schemaVersion_set', () => {
    // Arrange: the step forgets to bump schemaVersion; the runner must do it
    const registry = { 0: (d: Record<string, unknown>) => ({ ...d, migrated: true }), 1: (d: Record<string, unknown>) => d, 2: (d: Record<string, unknown>) => d };
    // Act
    const result = migrateToCurrent({ schemaVersion: 0 }, registry);
    // Assert
    expect(result).toEqual({ ok: true, data: { doc: { schemaVersion: CURRENT_SCHEMA_VERSION, migrated: true }, from: 0 } });
  });

  it('test_migrations_newer_version_returns_PROJECT_SCHEMA_UNSUPPORTED', () => {
    const result = migrateToCurrent({ schemaVersion: CURRENT_SCHEMA_VERSION + 1 });
    expect(result).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_UNSUPPORTED', retryable: false, details: { fileVersion: CURRENT_SCHEMA_VERSION + 1, appVersion: CURRENT_SCHEMA_VERSION } } });
  });

  it('test_migrations_step_throws_returns_PROJECT_MIGRATION_FAILED', () => {
    const registry = { 0: () => { throw new Error('bad data'); } };
    const result = migrateToCurrent({ schemaVersion: 0 }, registry);
    expect(result).toMatchObject({ ok: false, error: { code: 'PROJECT_MIGRATION_FAILED', details: { fromVersion: 0 } } });
  });

  it('test_migrations_missing_step_in_the_chain_returns_PROJECT_MIGRATION_FAILED', () => {
    const result = migrateToCurrent({ schemaVersion: 0 }, {});
    expect(result).toMatchObject({ ok: false, error: { code: 'PROJECT_MIGRATION_FAILED', details: { fromVersion: 0 } } });
  });

  it('test_migrations_step_returning_a_non_object_returns_PROJECT_MIGRATION_FAILED', () => {
    const registry = { 0: () => JSON.parse('null') }; // a step that breaks its contract at runtime
    expect(migrateToCurrent({ schemaVersion: 0 }, registry)).toMatchObject({ ok: false, error: { code: 'PROJECT_MIGRATION_FAILED' } });
  });

  it('test_migrations_input_is_not_mutated', () => {
    const doc = { schemaVersion: 0, nested: { a: 1 } };
    const registry = { 0: (d: Record<string, unknown>) => { (d.nested as { a: number }).a = 2; return d; } };
    migrateToCurrent(doc, registry);
    expect(doc).toEqual({ schemaVersion: 0, nested: { a: 1 } });
  });

  it.each([[null], ['x'], [[]], [{}], [{ schemaVersion: '1' }], [{ schemaVersion: 1.5 }], [{ schemaVersion: -1 }]])(
    'test_migrations_not_a_project_document_%j_returns_PROJECT_SCHEMA_INVALID',
    (doc) => {
      expect(migrateToCurrent(doc)).toMatchObject({ ok: false, error: { code: 'PROJECT_SCHEMA_INVALID' } });
    },
  );
});
