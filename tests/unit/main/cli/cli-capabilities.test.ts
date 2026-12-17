// beto-cli `capabilities` (FR-001 AC 4): one JSON object that tells an agent what this build accepts. Every list is read from
// the same source the app uses, so these tests compare to those sources and never to literal values (Track B widens them).
import { describe, expect, it } from 'vitest';
import { EXPORT_PRESETS } from '@shared/export-presets';
import { MAX_AUDIO_INPUTS, MAX_VIDEO_INPUTS_PER_SEGMENT } from '@shared/export-compiler/export-limits';
import { PROJECT_ASPECT_LIST } from '@shared/project/project-aspects';
import { projectDefs } from '@shared/project/project-schema-defs';
import { CURRENT_SCHEMA_VERSION, MAX_TIMELINE_US } from '@shared/project/project-types';
import { FONT_CATALOG } from '@shared/text-overlay/font-catalog';
import { fail, ok } from '@shared/app-error';
import { buildCapabilities, runCliCapabilities } from '../../../../src/main/cli/cli-capabilities';
import { MAX_RASTER_BYTES, MAX_RASTER_TOTAL_BYTES } from '../../../../src/main/export/export-raster-check';
import { MAX_PROJECT_BYTES } from '../../../../src/main/project/project-file-service';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** `properties.<field>.enum` of a schema node, [] when absent. */
function enumAt(node: unknown, field: string): unknown[] {
  const props = isObject(node) ? node.properties : undefined;
  const found = isObject(props) ? props[field] : undefined;
  const values = isObject(found) ? found.enum : undefined;
  return Array.isArray(values) ? values : [];
}
const enumOf = (def: string, field: string): unknown[] => enumAt(projectDefs[def], field);

describe('cliCapabilities', () => {
  const caps = buildCapabilities({ appVersion: '9.9.9', ffmpegVersion: '8.1' });

  it('test_cliCapabilities_lists_schema_enums_presets_fonts_limits', () => {
    // Arrange + Act: `caps` above
    // Assert: versions
    expect(caps).toMatchObject({ appVersion: '9.9.9', ffmpegVersion: '8.1', schemaVersion: CURRENT_SCHEMA_VERSION });
    // Assert: presets come from EXPORT_PRESETS, qualities are the three levels
    expect(caps.presets.map((p) => p.id)).toEqual(Object.keys(EXPORT_PRESETS));
    for (const p of caps.presets) expect(p).toEqual({ id: p.id, width: EXPORT_PRESETS[p.id].width, height: EXPORT_PRESETS[p.id].height, aspect: EXPORT_PRESETS[p.id].aspect });
    expect(caps.qualities).toEqual([0, 1, 2]);
    // Assert: schema enums
    expect(caps.trackKinds).toEqual(enumOf('Track', 'kind'));
    expect(caps.assetKinds).toEqual(enumOf('MediaAsset', 'kind'));
    expect(caps.transitionKinds).toEqual(enumOf('Transition', 'kind'));
    expect(caps.effectKinds).toEqual(enumOf('Effect', 'kind'));
    // Assert: fonts and limits
    expect(caps.fonts).toEqual(FONT_CATALOG.map((f) => ({ id: f.id, family: f.family })));
    expect(caps.limits).toEqual({
      MAX_VIDEO_INPUTS_PER_SEGMENT,
      MAX_AUDIO_INPUTS,
      MAX_TIMELINE_US,
      MAX_PROJECT_BYTES,
      MAX_RASTER_BYTES,
      MAX_RASTER_TOTAL_BYTES,
    });
  });

  it('test_cliCapabilities_every_list_is_non_empty_so_a_renamed_schema_def_cannot_pass_as_empty_equals_empty', () => {
    // Assert: enumOf() above answers [] for a missing def, so equality alone would also hold for [] === []
    for (const list of [caps.presets, caps.qualities, caps.aspects, caps.assetKinds, caps.trackKinds, caps.transitionKinds, caps.effectKinds, caps.fonts]) {
      expect(list.length).toBeGreaterThan(0);
    }
  });

  it('test_cliCapabilities_aspects_are_the_distinct_aspects_of_the_project_settings_schema', () => {
    // Arrange: every oneOf branch of ProjectSettings names one aspect
    const branches = projectDefs.ProjectSettings?.oneOf;
    const expected = [...new Set(Array.isArray(branches) ? branches.flatMap((b) => enumAt(b, 'aspect')) : [])];
    // Assert
    expect(caps.aspects).toEqual(expected);
    // Assert: and they are the app's one aspect table (PM ruling Q3: all of them, not a subset)
    expect(caps.aspects).toEqual(PROJECT_ASPECT_LIST);
    expect(caps.aspects.length).toBeGreaterThan(0);
  });

  it('test_cliCapabilities_is_plain_json_serialisable', () => {
    // Act + Assert: an agent parses stdout, so the object must survive a JSON round trip unchanged
    expect(JSON.parse(JSON.stringify(caps))).toEqual(caps);
  });

  it('test_cliCapabilities_command_exits_0_with_the_object_and_the_ffmpeg_version_the_app_reports', async () => {
    // Arrange: the app's getInfo (Electron-free service) stands in
    const getInfo = async () => ok({ appVersion: 'ignored', ipcContractVersion: 0, ffmpegVersion: '9.0.2', ffmpegBuildconf: '', licensesDir: '' });
    // Act
    const r = await runCliCapabilities('1.2.3', getInfo);
    // Assert
    expect(r).toEqual({ exit: 0, out: buildCapabilities({ appVersion: '1.2.3', ffmpegVersion: '9.0.2' }) });
  });

  it('test_cliCapabilities_command_exits_1_with_FFMPEG_NOT_FOUND_when_ffmpeg_is_missing', async () => {
    // Arrange
    const getInfo = async () => fail('FFMPEG_NOT_FOUND', 'The bundled ffmpeg is missing or not executable');
    // Act
    const r = await runCliCapabilities('1.2.3', getInfo);
    // Assert
    expect(r).toEqual({ exit: 1, err: { code: 'FFMPEG_NOT_FOUND', message: 'The bundled ffmpeg is missing or not executable' } });
  });
});
