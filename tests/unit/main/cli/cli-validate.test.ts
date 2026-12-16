// beto-cli `validate` (FR-001 AC 2): structured errors {code, entityId, path, message} from the same three layers the app runs on
// open (migrate -> JSON schema -> project constraints). Documents come from tests/support/project-builder.ts.
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { describe, expect, it } from 'vitest';
import { CURRENT_SCHEMA_VERSION, MAX_TIMELINE_US } from '@shared/project/project-types';
import type { Clip, ProjectV1 } from '@shared/project/project-types';
import { makeAsset, makeClip, makeCue, makeProject, makeTextOverlay, makeTrack, makeTransition } from '../../../support/project-builder';
import { checkProjectDocument } from '../../../../src/main/project/project-file-service';
import { readProjectForCli, validateProjectBytes, validateProjectDocument } from '../../../../src/main/cli/cli-validate';

const json = (p: unknown): unknown => JSON.parse(JSON.stringify(p));

/** One video track, one 10 s asset, and `clips` placed on that track. */
function scene(clips: (Pick<Clip, 'id' | 'trackId' | 'assetId'> & Partial<Clip>)[] | ((t: string, a: string) => Clip[]) = []) {
  const track = makeTrack('video');
  const asset = makeAsset();
  const list = typeof clips === 'function' ? clips(track.id, asset.id) : clips;
  const project = makeProject({ schemaVersion: CURRENT_SCHEMA_VERSION, assets: [asset], tracks: [track], clips: list as Clip[] });
  return { track, asset, project };
}
const withClips = (...starts: number[]): ProjectV1 => {
  const s = scene((t, a) => starts.map((timelineStartUs) => makeClip({ trackId: t, assetId: a, timelineStartUs })));
  return s.project;
};

describe('cliValidate', () => {
  it('test_cliValidate_valid_project_returns_ok_and_no_errors', () => {
    // Arrange
    const doc = json(withClips(0, 4_000_000));
    // Act
    const r = validateProjectDocument(doc);
    // Assert
    expect(r.ok).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.project?.clips).toHaveLength(2);
  });

  it('test_cliValidate_schema_error_reports_SCHEMA_INVALID_with_instance_path', () => {
    // Arrange: gainDb is limited to -60..12
    const project = withClips(0);
    const clip = project.clips[0];
    if (!clip) throw new Error('no clip');
    // Act
    const r = validateProjectDocument(json({ ...project, clips: [{ ...clip, gainDb: 99 }] }));
    // Assert
    expect(r.ok).toBe(false);
    expect(r.errors).toEqual([{ code: 'SCHEMA_INVALID', entityId: clip.id, path: '/clips/0/gainDb', message: expect.stringContaining('<=') as string }]);
  });

  it('test_cliValidate_unknown_and_missing_properties_name_the_property_in_the_path', () => {
    // Arrange
    const project = withClips(0);
    const { name: _name, ...noName } = project;
    // Act
    const missing = validateProjectDocument(json(noName));
    const extra = validateProjectDocument(json({ ...project, bogus: 1 }));
    // Assert
    expect(missing.errors.map((e) => e.path)).toContain('/name');
    expect(extra.errors.map((e) => e.path)).toContain('/bogus');
    expect(missing.errors.every((e) => e.entityId === null)).toBe(true);
  });

  it('test_cliValidate_newer_schemaVersion_reports_PROJECT_SCHEMA_UNSUPPORTED', () => {
    // Arrange
    const doc = json({ ...withClips(0), schemaVersion: CURRENT_SCHEMA_VERSION + 1 });
    // Act
    const r = validateProjectDocument(doc);
    // Assert
    expect(r.ok).toBe(false);
    expect(r.errors).toHaveLength(1);
    expect(r.errors[0]).toMatchObject({ code: 'PROJECT_SCHEMA_UNSUPPORTED', entityId: null, path: '/schemaVersion' });
  });

  it('test_cliValidate_not_an_object_or_no_version_reports_SCHEMA_INVALID', () => {
    // Act + Assert
    expect(validateProjectDocument([1, 2]).errors[0]).toMatchObject({ code: 'SCHEMA_INVALID', path: '/' });
    expect(validateProjectDocument({ name: 'x' }).errors[0]).toMatchObject({ code: 'SCHEMA_INVALID', path: '/schemaVersion' });
  });

  it('test_cliValidate_bad_json_reports_PROJECT_PARSE_ERROR', () => {
    // Act: through parseJson, so the parser message (which quotes file content) is never forwarded
    const r = validateProjectBytes(Buffer.from('{"name": "secret-title", nope'));
    // Assert
    expect(r.ok).toBe(false);
    expect(r.errors).toEqual([{ code: 'PROJECT_PARSE_ERROR', entityId: null, path: '/', message: 'The project file is not valid JSON' }]);
    expect(JSON.stringify(r.errors)).not.toContain('secret-title');
  });

  it('test_cliValidate_missing_file_is_unreadable_not_a_validation_error', async () => {
    // Act
    const r = await readProjectForCli(join(tmpdir(), 'beto-cli-no-such-dir', 'none.beto.json'));
    // Assert
    expect(r).toMatchObject({ ok: false, unreadable: true });
    expect(r.errors[0]).toMatchObject({ code: 'PROJECT_FILE_NOT_FOUND', entityId: null, path: '/' });
  });

  it('test_cliValidate_agrees_with_the_app_checkProjectDocument_on_ok_and_not_ok', () => {
    // Arrange: the same documents through the CLI and through the app's open check
    const good = withClips(0, 4_000_000);
    const overlap = withClips(0, 2_000_000);
    const docs = [good, overlap, { ...good, schemaVersion: CURRENT_SCHEMA_VERSION + 1 }, { ...good, name: 5 }, { name: 'x' }, 42].map(json);
    for (const doc of docs) {
      // Act + Assert
      expect(validateProjectDocument(doc).ok, JSON.stringify(doc).slice(0, 80)).toBe(checkProjectDocument(doc).ok);
    }
  });

  it('test_cliValidate_each_constraint_code_maps_to_a_field_path', () => {
    // Arrange: one document per ConstraintCode, with the entity and the field path the code must point at
    const ghost = '00000000-0000-4000-8000-00000000ffff';
    const noTrack = scene((_t, a) => [makeClip({ trackId: ghost, assetId: a })]);
    const bad = scene((t, a) => [
      makeClip({ trackId: t, assetId: a, timelineStartUs: 0 }), // 0: fine, 4 s
      makeClip({ trackId: t, assetId: a, timelineStartUs: 3_000_000 }), // 1: starts before clip 0 ends
      makeClip({ trackId: t, assetId: a, timelineStartUs: 20_000_000, sourceOutUs: 12_000_000 }), // 2: outside the 10 s asset
      makeClip({ trackId: t, assetId: a, timelineStartUs: 40_000_000, fadeInUs: 3_000_000, fadeOutUs: 2_000_000 }), // 3: 5 s of fade on 4 s
      makeClip({ trackId: t, assetId: a, timelineStartUs: 50_000_000, sourceOutUs: 0 }), // 4: no duration
      makeClip({ trackId: t, assetId: a, timelineStartUs: MAX_TIMELINE_US }), // 5: ends after 60 min
    ]);
    const [c0, c1] = bad.project.clips;
    const textTrack = makeTrack('text');
    const subTrack = makeTrack('subtitle');
    const overlay = makeTextOverlay({ trackId: textTrack.id, durationUs: 0 });
    const cue = makeCue({ trackId: subTrack.id, startUs: 5, endUs: 5 });
    const long = makeTransition({ trackId: bad.track.id, fromClipId: c0?.id ?? null, toClipId: c1?.id ?? null, durationUs: 9_000_000 });
    const project = { ...bad.project, tracks: [...bad.project.tracks, textTrack, subTrack], textOverlays: [overlay], subtitleCues: [cue], transitions: [long] };
    const ids = project.clips.map((c) => c.id);
    const expected: [string, string | undefined, string][] = [
      ['CLIP_OVERLAP', ids[1], '/clips/1/timelineStartUs'],
      ['SOURCE_RANGE_INVALID', ids[2], '/clips/2/sourceOutUs'],
      ['FADE_TOO_LONG', ids[3], '/clips/3/fadeInUs'],
      ['ZERO_LENGTH', ids[4], '/clips/4/sourceOutUs'],
      ['ZERO_LENGTH', overlay.id, '/textOverlays/0/durationUs'],
      ['ZERO_LENGTH', cue.id, '/subtitleCues/0/endUs'],
      ['TRANSITION_TOO_LONG', long.id, '/transitions/0/durationUs'],
      ['TIMELINE_TOO_LONG', project.id, '/clips'],
    ];
    // Act
    const r = validateProjectDocument(json(project));
    const missing = validateProjectDocument(json(noTrack.project));
    // Assert
    for (const [code, entityId, path] of expected) expect(r.errors, `${code} ${path}`).toContainEqual({ code, entityId, path, message: expect.any(String) as string });
    const noTrackClip = noTrack.project.clips[0];
    expect(missing.errors).toContainEqual({ code: 'REF_MISSING', entityId: noTrackClip?.id, path: '/clips/0', message: expect.any(String) as string });
    expect(r.ok).toBe(false);
  });
});
