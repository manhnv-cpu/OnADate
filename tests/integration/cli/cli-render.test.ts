// beto-cli `render` (FR-001 AC 3) with real ffmpeg and the app's real export service: JSON lines out, exit codes, typed errors. runCliRender
// takes its hidden-window rasterizer as a parameter, so a project without text needs no Electron here. Needs `npm run ffmpeg:build` + `npm run fixtures:gen`.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { makeTextOverlay, makeTrack } from '../../support/project-builder';
import { probeFacts } from '../export/export-harness';
import { setupRenderRig } from './cli-render-kit';
import type { RenderRig } from './cli-render-kit';

let rig: RenderRig;
beforeAll(() => void (rig = setupRenderRig()));
afterAll(() => rig.cleanup());

describe('cliRender', () => {
  it('test_cliRender_project_without_text_writes_mp4_with_preset_size_and_exit_0', async () => {
    // Arrange: 2 s of the 1080p fixture in a 9:16 project, preset vertical1080 (1080x1920)
    const { path } = rig.writeProject();
    const output = join(rig.dir, 'size.mp4');
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert
    expect(r.errors).toEqual([]);
    expect(r.exit).toBe(0);
    const facts = probeFacts(output);
    expect({ w: facts.video?.width, h: facts.video?.height, codec: facts.video?.codec_name }).toEqual({ w: 1080, h: 1920, codec: 'h264' });
  }, 120_000);

  it('test_cliRender_prints_progress_lines_then_done', async () => {
    // Arrange: 6 s so ffmpeg reports progress at least once
    const { path } = rig.writeProject({ seconds: 6 });
    const output = join(rig.dir, 'progress.mp4');
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert: every line but the last is progress (ratio 0..1, not going back), the last is {type: done, outputPath}
    const last = r.lines.at(-1);
    const progress = r.lines.slice(0, -1);
    expect(r.exit).toBe(0);
    expect(last).toEqual({ type: 'done', outputPath: output });
    expect(progress.length).toBeGreaterThan(0);
    expect(progress.every((l) => l.type === 'progress' && typeof l.ratio === 'number' && l.ratio >= 0 && l.ratio <= 1 && typeof l.outTimeUs === 'number')).toBe(true);
    const ratios = progress.map((l) => Number(l.ratio));
    expect(ratios).toEqual([...ratios].sort((a, b) => a - b));
  }, 120_000);

  it('test_cliRender_preset_not_matching_aspect_exits_1_with_VALIDATION_ERROR_preset_aspect', async () => {
    // Arrange: a 16:9 project and a 9:16 preset
    const { path } = rig.writeProject({ aspect: '16:9' });
    const output = join(rig.dir, 'aspect.mp4');
    // Act
    const r = await rig.render(rig.command({ project: path, output, presetId: 'vertical1080' }));
    // Assert: the same code and reason as export:start, no file
    expect(r.exit).toBe(1);
    expect(r.lines).toEqual([{ type: 'error', code: 'VALIDATION_ERROR', reason: 'preset-aspect' }]);
    expect(existsSync(output)).toBe(false);
  });

  it('test_cliRender_missing_asset_exits_1_with_MEDIA_NOT_FOUND', async () => {
    // Arrange: the project names a media file that is not there
    const { path } = rig.writeProject({ assetPath: join(rig.dir, 'media', 'gone.mp4') });
    const output = join(rig.dir, 'missing.mp4');
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert
    expect(r.exit).toBe(1);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatchObject({ type: 'error', code: 'MEDIA_NOT_FOUND' });
    expect(JSON.stringify(r.lines)).not.toContain(rig.dir);
    expect(existsSync(output)).toBe(false);
  });

  it('test_cliRender_existing_output_exits_1_with_EXPORT_OUTPUT_EXISTS_and_keeps_the_file', async () => {
    // Arrange: render once, then again to the same name
    const { path } = rig.writeProject();
    const output = join(rig.dir, 'twice.mp4');
    await rig.render(rig.command({ project: path, output }));
    const before = probeFacts(output).durationS;
    // Act
    const r = await rig.render(rig.command({ project: path, output }));
    // Assert: never over an existing file
    expect(r.exit).toBe(1);
    expect(r.lines).toEqual([{ type: 'error', code: 'EXPORT_OUTPUT_EXISTS', reason: 'exists' }]);
    expect(probeFacts(output).durationS).toBe(before);
  }, 120_000);

  it('test_cliRender_invalid_project_exits_1_with_the_first_error_code_and_the_error_list', async () => {
    // Arrange: two clips on one track overlap
    const { path } = rig.writeProject({ edit: (p) => ({ ...p, clips: p.clips.flatMap((c) => [c, { ...c, id: `${c.id.slice(0, -1)}f` }]) }) });
    // Act
    const r = await rig.render(rig.command({ project: path, output: join(rig.dir, 'invalid.mp4') }));
    // Assert
    expect(r.exit).toBe(1);
    expect(r.lines).toHaveLength(1);
    expect(r.lines[0]).toMatchObject({ type: 'error', code: 'CLIP_OVERLAP', reason: 'project-invalid' });
    expect(Array.isArray(r.lines[0]?.errors)).toBe(true);
  });

  it('test_cliRender_missing_project_file_exits_2_with_an_error_line_on_stderr_only', async () => {
    // Arrange + Act
    const r = await rig.render(rig.command({ project: join(rig.dir, 'nope.beto.json') }));
    // Assert
    expect(r.exit).toBe(2);
    expect(r.lines).toEqual([]);
    expect(r.errors).toEqual([expect.objectContaining({ code: 'PROJECT_FILE_NOT_FOUND' })]);
  });

  it('test_cliRender_unknown_preset_exits_2_with_PRESET_UNKNOWN_on_stderr', async () => {
    // Arrange
    const { path } = rig.writeProject();
    // Act
    const r = await rig.render(rig.command({ project: path, presetId: 'constructor' }));
    // Assert
    expect(r.exit).toBe(2);
    expect(r.lines).toEqual([]);
    expect(r.errors).toEqual([expect.objectContaining({ code: 'PRESET_UNKNOWN' })]);
  });

  it('test_cliRender_abort_signal_cancels_the_job_exit_130_and_leaves_no_part_file', async () => {
    // Arrange: the whole 10 s fixture; the abort is sent from the first progress line (what SIGINT does in cli-main)
    const { path } = rig.writeProject({ seconds: 10 });
    const output = join(rig.dir, 'cancelled.mp4');
    const stop = new AbortController();
    // Act
    const r = await rig.render(rig.command({ project: path, output }), { signal: stop.signal }, (line) => line.type === 'progress' && stop.abort());
    // Assert: JOB_CANCELLED as the last line, 130, and nothing of the export is left (no output, no .part, no temp folder)
    expect(r.exit).toBe(130);
    expect(r.lines.at(-1)).toEqual({ type: 'error', code: 'JOB_CANCELLED' });
    expect(existsSync(output)).toBe(false);
    expect(readdirSync(rig.dir).filter((n) => n.includes('cancelled'))).toEqual([]);
    expect(readdirSync(rig.tmpRoot)).toEqual([]);
  }, 120_000);

  it('test_cliRender_signal_already_aborted_exits_130_without_reading_anything', async () => {
    // Arrange
    const { path } = rig.writeProject();
    const stop = new AbortController();
    stop.abort();
    // Act
    const r = await rig.render(rig.command({ project: path, output: join(rig.dir, 'never.mp4') }), { signal: stop.signal });
    // Assert
    expect(r.exit).toBe(130);
    expect(r.lines).toEqual([{ type: 'error', code: 'JOB_CANCELLED' }]);
  });

  describe('rasterFailure', () => {
    // A project with one text overlay, so `render` asks the hidden page for a picture; `rasterize` is injected and fails or hangs.
    const withText = (p: ProjectV1): ProjectV1 => {
      const track = makeTrack('text', { order: 1 });
      return { ...p, tracks: [...p.tracks, track], textOverlays: [makeTextOverlay({ trackId: track.id, text: 'private words' })] };
    };

    it('test_cliRender_raster_free_text_error_gets_the_generic_reason_and_no_page_text_on_stdout', async () => {
      // Arrange: the page's error quotes a path and the project's text (S-01 rule 3: never printed)
      const { path } = rig.writeProject({ edit: withText });
      const rasterize = (): Promise<never> => Promise.reject(new Error('/Users/x/secret private words RASTER_FOO'));
      // Act
      const r = await rig.render(rig.command({ project: path, output: join(rig.dir, 'raster-free.mp4') }), { rasterize });
      // Assert: exactly one generic line, nothing of the message anywhere on stdout or stderr
      expect(r.exit).toBe(1);
      expect(r.lines).toEqual([{ type: 'error', code: 'INTERNAL', reason: 'raster-failed' }]);
      expect(JSON.stringify([r.lines, r.errors])).not.toMatch(/secret|private words|RASTER_FOO|Users/);
      expect(readdirSync(rig.tmpRoot)).toEqual([]);
    });

    it('test_cliRender_raster_timeout_status_word_becomes_the_raster_timeout_reason', async () => {
      // Arrange: the host's own status word
      const { path } = rig.writeProject({ edit: withText });
      const rasterize = (): Promise<never> => Promise.reject(new Error('RASTER_TIMEOUT'));
      // Act
      const r = await rig.render(rig.command({ project: path, output: join(rig.dir, 'raster-timeout.mp4') }), { rasterize });
      // Assert
      expect(r.exit).toBe(1);
      expect(r.lines).toEqual([{ type: 'error', code: 'INTERNAL', reason: 'raster-timeout' }]);
    });

    it('test_cliRender_signal_while_the_text_pictures_are_being_drawn_exits_130', async () => {
      // Arrange: the page never answers; the first signal comes 50 ms later
      const { path } = rig.writeProject({ edit: withText });
      const stop = new AbortController();
      setTimeout(() => stop.abort(), 50);
      // Act
      const r = await rig.render(rig.command({ project: path, output: join(rig.dir, 'raster-abort.mp4') }), { signal: stop.signal, rasterize: () => new Promise(() => undefined) });
      // Assert
      expect(r.exit).toBe(130);
      expect(r.lines).toEqual([{ type: 'error', code: 'JOB_CANCELLED' }]);
      expect(readdirSync(rig.tmpRoot)).toEqual([]);
    }, 10_000);
  });
});
