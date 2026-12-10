// T-065: the audio guard runs inside the job's onSuccess, BEFORE the `.part` is published: a sound that is early/short ends the export with a
// typed error and no output file. Stub runner, fake probe, real temp folder (the part file is written by the test, as ffmpeg's mux would).
import { existsSync, writeFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExportRequest } from '@shared/ipc-contract';
import { createExportService } from '../../../../src/main/export/export-service';
import type { AudioPassFacts } from '../../../../src/main/export/export-audio-guard';
import { JobResultError } from '../../../../src/main/jobs/job-errors';
import { log } from '../../../../src/main/logging/logger';
import { allowWrite } from '../../../../src/main/security/path-guard';
import { join } from 'node:path';
import { blocker, ctx, request, stubRunner, useServiceDirs } from './export-service-harness';

useServiceDirs();
const errorLog = vi.spyOn(log, 'error'); // the guard logs its refusal; keep the test output clean
beforeEach(() => void errorLog.mockImplementation(() => undefined));
afterEach(() => errorLog.mockReset());

async function startWith(facts: AudioPassFacts | null, req: ExportRequest = request()) {
  const { runner, specs } = stubRunner();
  const probeAudio = vi.fn(async (_path: string) => facts);
  const started = await createExportService({ runner, blocker: blocker(), exportTmp: ctx.exportTmp, probeAudio }).start(req);
  const spec = specs[0];
  if (!started.ok || !spec?.onSuccess || !spec.partPath) throw new Error('export did not start');
  writeFileSync(spec.partPath, 'muxed'); // what the mux step leaves
  return { spec, probeAudio, onSuccess: spec.onSuccess, output: req.outputPath, jobId: started.data.jobId };
}

describe('exportService audio guard', () => {
  it('test_exportService_onSuccess_with_audio_on_time_probes_audio_m4a_and_publishes_the_output', async () => {
    // Arrange: 3 s clip = 3 s timeline
    const run = await startWith({ startUs: 0, durationUs: 3_000_000 });
    // Act
    const result = await run.onSuccess();
    // Assert
    expect(result.outputPath).toBe(run.output);
    expect(existsSync(run.output)).toBe(true);
    expect(run.probeAudio).toHaveBeenCalledTimes(1);
    expect(run.probeAudio.mock.calls[0]?.[0]).toMatch(/\/export-[A-Za-z0-9]{6}\/audio\.m4a$/);
  });

  it('test_exportService_onSuccess_with_audio_that_starts_early_throws_typed_error_and_publishes_nothing', async () => {
    // Arrange: the T-065 shape: the sound is 1 s short and starts 1 s late
    const run = await startWith({ startUs: 1_000_000, durationUs: 2_000_000 });
    // Act
    const err: unknown = await run.onSuccess().then(() => null, (e: unknown) => e);
    // Assert: no output file (the runner then deletes the part), the error is the one the renderer gets
    if (!(err instanceof JobResultError)) throw new Error('onSuccess did not refuse');
    expect(err.appError).toMatchObject({ code: 'FFMPEG_EXIT_NONZERO', details: { reason: 'audio-offset' } });
    expect(existsSync(run.output)).toBe(false);
  });

  it('test_exportService_onSuccess_refusal_log_carries_the_id_of_the_job', async () => {
    // Arrange: a sound that starts 1 s late
    const run = await startWith({ startUs: 1_000_000, durationUs: 2_000_000 });
    // Act
    await run.onSuccess().then(() => null, () => null);
    // Assert: L-3, the log line can be joined to the runner's job:failed line
    expect(errorLog.mock.calls[0]?.[1]).toMatchObject({ jobId: run.jobId });
  });

  it('test_exportService_onSuccess_probe_uses_one_frame_of_the_project_fps_as_tolerance', async () => {
    // Arrange: 3 s timeline; the sound is 50 ms long: inside 1 frame + 21 ms at 30 fps (54.6 ms), outside at 60 fps (38 ms)
    const at30 = await startWith({ startUs: 0, durationUs: 3_050_000 }, request({ outputPath: allowWrite(join(ctx.dir, 'o30.mp4')) }));
    // Act + Assert
    await expect(at30.onSuccess()).resolves.toMatchObject({ outputPath: at30.output });
    const at60 = await startWith({ startUs: 0, durationUs: 3_050_000 }, request({ outputPath: allowWrite(join(ctx.dir, 'o60.mp4')) }, { settings: { ...request().project.settings, fps: 60 } }));
    await expect(at60.onSuccess()).rejects.toBeInstanceOf(JobResultError);
  });

  it('test_exportService_onSuccess_without_audio_pass_does_not_probe', async () => {
    // Arrange: the only clip is muted, so the plan has no audio pass
    const base = request();
    const req = { ...base, project: { ...base.project, clips: base.project.clips.map((c) => ({ ...c, audioEnabled: false })) } };
    const run = await startWith(null, req);
    // Act
    await run.onSuccess();
    // Assert
    expect(run.probeAudio).not.toHaveBeenCalled();
    expect(existsSync(run.output)).toBe(true);
  });
});
