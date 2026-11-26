// buildExportJobSpec: an ExportPlan becomes the steps of one job, every argument vector already accepted by the spawn policy.
import { describe, expect, it } from 'vitest';
import { compileExport } from '@shared/export-compiler/compile-export';
import type { ExportPlan } from '@shared/export-compiler/export-compiler-types';
import type { ProjectV1 } from '@shared/project/project-types';
import { buildExportJobSpec } from '../../../../src/main/export/export-job-spec';
import { defaultJobTimeoutMs, validateFfmpegArgs } from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { makeAsset, makeClip, makeProject, makeTrack } from '../../../support/project-builder';

const S = 1_000_000;
const TMP = '/private/tmp/export-AbCdEf';
const PART = '/Users/u/Movies/clip.part.mp4';

function planFor(seconds: number, over: { audio?: boolean } = {}): { plan: ExportPlan; project: ProjectV1; mediaPath: string } {
  const asset = makeAsset();
  const v = makeTrack('video');
  const project = makeProject({ assets: [asset], tracks: [v], clips: [makeClip({ trackId: v.id, assetId: asset.id, sourceOutUs: seconds * S, audioEnabled: over.audio ?? true })] });
  const mediaPath = `/Users/u/Movies/${asset.id}.mp4`;
  const r = compileExport({ project, presetId: '1080p', quality: 1, burnSubtitles: true, rasters: [], assetPaths: { [asset.id]: mediaPath }, outputPartPath: PART, tmpDir: TMP });
  if (!r.ok) throw new Error('compile failed');
  return { plan: r.data, project, mediaPath };
}
const build = (plan: ExportPlan) => buildExportJobSpec(plan, { partPath: PART, tmpDir: TMP, onSuccess: async () => ({ outputPath: '/out.mp4' }), onSettled: () => undefined });

describe('exportJobSpec', () => {
  it('test_exportJobSpec_steps_have_no_timeoutMs_default_per_process', () => {
    // Arrange + Act
    const spec = build(planFor(60).plan);
    // Assert: the runner gives each process defaultJobTimeoutMs(its own durationUs)
    expect(spec.timeoutMs).toBeUndefined();
    expect(spec.steps?.every((s) => s.timeoutMs === undefined)).toBe(true);
    expect(spec).toMatchObject({ kind: 'export', bin: 'ffmpeg', args: [], durationUs: 60 * S });
  });

  it('test_exportJobSpec_only_segment_steps_carry_the_frame_count_check', () => {
    // Arrange: audio on, so the steps are audio, one segment, mux (4 s = 120 frames)
    const { plan } = planFor(4);
    // Act
    const steps = build(plan).steps ?? [];
    // Assert (M-2)
    expect(steps.map((s) => s.verifyFrames)).toEqual([undefined, { path: `${TMP}/seg-0000.mp4`, frames: 120 }, undefined]);
  });

  it('test_exportJobSpec_5min_timeline_uses_default_wallclock_1200s', () => {
    // Arrange + Act
    const steps = build(planFor(300).plan).steps ?? [];
    const audio = steps[0];
    const mux = steps.at(-1);
    // Assert: audio and mux of 5 minutes get 1 200 s, a 25 s segment the 120 s floor
    expect(defaultJobTimeoutMs(audio?.durationUs ?? 0)).toBe(1_200_000);
    expect(defaultJobTimeoutMs(mux?.durationUs ?? 0)).toBe(1_200_000);
    expect(defaultJobTimeoutMs(steps[1]?.durationUs ?? 0)).toBe(120_000);
  });

  it('test_exportJobSpec_60min_timeline_wallclock_14400s_below_cap', () => {
    // Arrange + Act: 4 x 3600 s, below the 6 h cap
    expect(defaultJobTimeoutMs(3600 * S)).toBe(14_400_000);
  });

  it('test_exportJobSpec_sets_partPath_not_outputPath', () => {
    // Arrange + Act
    const { plan } = planFor(10);
    const spec = build(plan);
    // Assert: the runner would rename part -> output BEFORE onSuccess; the export publishes inside onSuccess instead
    expect(spec.partPath).toBe(PART);
    expect(spec.partPath).toBe(plan.mux.outputPath);
    expect(spec.outputPath).toBeUndefined();
    expect(typeof spec.onSuccess).toBe('function');
    expect(typeof spec.onSettled).toBe('function');
  });

  it('test_exportJobSpec_every_step_args_pass_spawn_policy', () => {
    // Arrange + Act
    const steps = build(planFor(60).plan).steps ?? [];
    // Assert
    expect(steps).toHaveLength(5);
    for (const s of steps) expect(validateFfmpegArgs(s.args)).toEqual({ ok: true });
    for (const s of steps.slice(0, -1)) expect(s.args).toContain('-filter_complex');
    expect(steps.at(-1)?.args).not.toContain('-filter_complex');
  });

  it('test_exportJobSpec_steps_order_audio_segments_mux', () => {
    // Arrange + Act
    const { plan } = planFor(60);
    const steps = build(plan).steps ?? [];
    // Assert: the last argument of a step is its output file
    expect(steps.map((s) => s.args.at(-1))).toEqual([`${TMP}/audio.m4a`, `${TMP}/seg-0000.mp4`, `${TMP}/seg-0001.mp4`, `${TMP}/seg-0002.mp4`, PART]);
  });

  it('test_exportJobSpec_media_input_gets_ss_t_then_both_whitelists_then_the_path', () => {
    // Arrange + Act
    const { plan, mediaPath } = planFor(10);
    const args = build(plan).steps?.[1]?.args ?? [];
    // Assert
    const at = args.indexOf('-i');
    expect(args.slice(at - 8, at + 2)).toEqual(['-ss', '0.000000', '-t', '10.000000', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'mov,mp3,aac,wav', '-i', mediaPath]);
  });

  it('test_exportJobSpec_concat_input_uses_concat_mov_whitelist_no_safe_0', () => {
    // Arrange + Act
    const mux = build(planFor(60).plan).steps?.at(-1)?.args ?? [];
    // Assert
    const first = mux.indexOf('-i');
    expect(mux.slice(first - 6, first + 2)).toEqual(['-f', 'concat', '-protocol_whitelist', 'file,pipe', '-format_whitelist', 'concat,mov', '-i', `${TMP}/segments.ffconcat`]);
    expect(mux).not.toContain('-safe');
  });

  it('test_exportJobSpec_tempPaths_every_tmp_file_all_inside_tmpDir', () => {
    // Arrange + Act
    const { plan, mediaPath } = planFor(60);
    const spec = build(plan);
    // Assert: audio, 3 segments, the concat list; neither the source media nor the part file
    expect([...(spec.tempPaths ?? [])].sort()).toEqual([`${TMP}/audio.m4a`, `${TMP}/seg-0000.mp4`, `${TMP}/seg-0001.mp4`, `${TMP}/seg-0002.mp4`, `${TMP}/segments.ffconcat`].sort());
    expect((spec.tempPaths ?? []).every((p) => p.startsWith(`${TMP}/`))).toBe(true);
    expect(spec.tempPaths).not.toContain(mediaPath);
    expect(spec.tempPaths).not.toContain(PART);
  });

  it('test_exportJobSpec_tempPaths_include_raster_inputs_inside_tmpDir', () => {
    // Arrange: an input the compiler took from the temp dir (a P10 text PNG)
    const { plan } = planFor(10);
    const withPng: ExportPlan = { ...plan, segments: plan.segments.map((s) => ({ ...s, inputs: [...s.inputs, { path: `${TMP}/raster-1.png`, preArgs: [], kind: 'image' }] })) };
    // Act
    const spec = build(withPng);
    // Assert: listed, so the runner deletes it, and read with the image2 whitelist
    expect(spec.tempPaths).toContain(`${TMP}/raster-1.png`);
    expect(spec.steps?.[1]?.args.join(' ')).toContain('-format_whitelist image2 -i /private/tmp/export-AbCdEf/raster-1.png');
  });

  it('test_exportJobSpec_weights_segments_by_duration', () => {
    // Arrange + Act
    const steps = build(planFor(60).plan).steps ?? [];
    // Assert: audio ceil(60/10), segments 25/25/10 s, mux ceil(60/50)
    expect(steps.map((s) => s.weight)).toEqual([6, 25, 25, 10, 2]);
    expect(steps.map((s) => s.durationUs)).toEqual([60 * S, 25 * S, 25 * S, 10 * S, 60 * S]);
  });

  it('test_exportJobSpec_no_audio_plan_has_no_audio_step', () => {
    // Arrange + Act
    const steps = build(planFor(10, { audio: false }).plan).steps ?? [];
    // Assert
    expect(steps).toHaveLength(2);
    expect(steps[0]?.args.at(-1)).toBe(`${TMP}/seg-0000.mp4`);
  });
});
