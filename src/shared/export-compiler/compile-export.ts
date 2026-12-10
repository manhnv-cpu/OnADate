// compileExport(): ProjectV1 + preset -> ExportPlan (docs/TECHNICAL_DESIGN.md "Export"). Pure: no I/O, no FFmpeg. The plan is
// [audio (whole timeline), video segment 0..N-1, mux]; main runs the passes as the steps of one job.
import { fail, ok } from '../app-error';
import type { Result } from '../ipc-contract';
import { presetMatchesAspect } from '../export-presets';
import { buildTimelineIndex, timelineDurationUs } from '../project/timeline-index';
import { frameToUs, usToFrame } from '../time';
import { buildAudioPass } from './audio-chain';
import { MAX_AUDIO_INPUTS, MAX_VIDEO_INPUTS_PER_SEGMENT } from './export-limits';
import type { ExportCompileInput, ExportPass, ExportPlan } from './export-compiler-types';
import { clipOnFrameGrid } from './frame-grid';
import type { GridClip } from './frame-grid';
import { DEFAULT_SEGMENT_RULE, planSegments } from './segment-plan';
import { validateFilterScript } from './validate-filter-script';
import { buildSegmentPass } from './video-clip-chain';

const refuse = (message: string, reason: string): Result<never> => fail('VALIDATION_ERROR', message, { reason });
const segName = (index: number): string => `seg-${String(index).padStart(4, '0')}.mp4`;

export function compileExport(i: ExportCompileInput): Result<ExportPlan> {
  const { project } = i;
  const fps = project.settings.fps;
  if (!presetMatchesAspect(i.presetId, project.settings.aspect)) return refuse('The preset does not match the project aspect', 'preset-aspect');
  const totalF = usToFrame(timelineDurationUs(project), fps);
  if (totalF <= 0) return refuse('There is nothing to export', 'empty-timeline');
  const idx = buildTimelineIndex(project);

  const grid = new Map<string, GridClip>();
  for (const clip of [...idx.videoLanes.flatMap((l) => l.lane.items), ...idx.audioLane.items]) {
    if (grid.has(clip.id)) continue;
    if (!i.assetPaths[clip.assetId]) return refuse('A media file of the project has no path', 'asset-path-missing');
    const r = clipOnFrameGrid(clip, fps);
    if (!r.ok) return r;
    grid.set(clip.id, r.data);
  }

  const dir = i.tmpDir.replace(/\/+$/, '');
  const durationUs = frameToUs(totalF, fps);
  const windows = planSegments(project, fps, i.segmentRule ?? DEFAULT_SEGMENT_RULE);
  const segments = windows.map((w) => buildSegmentPass(i, idx, grid, w, `${dir}/${segName(w.index)}`));
  const audioResult = buildAudioPass(i, idx, grid, durationUs, `${dir}/audio.m4a`);
  if (!audioResult.ok) return audioResult;
  const audio = audioResult.data;

  // S-02: refused before the graphs are validated or any process is planned
  if (segments.some((p) => p.inputs.length > MAX_VIDEO_INPUTS_PER_SEGMENT) || (audio?.inputs.length ?? 0) > MAX_AUDIO_INPUTS) return refuse('The project has too many clips for one export pass', 'too-many-inputs');

  for (const pass of [audio, ...segments]) {
    if (pass?.filterGraph == null) continue;
    const verdict = validateFilterScript(pass.filterGraph);
    if (!verdict.ok) return verdict;
  }

  const listPath = `${dir}/segments.ffconcat`;
  const mux: ExportPass = {
    inputs: [{ path: listPath, preArgs: ['-f', 'concat'], kind: 'concat' }, ...(audio ? [{ path: audio.outputPath, preArgs: [], kind: 'media' as const }] : [])],
    filterGraph: null,
    outputArgs: ['-map', '0:v:0', ...(audio ? ['-map', '1:a:0'] : []), '-c', 'copy', '-movflags', '+faststart', '-n', i.outputPartPath],
    outputPath: i.outputPartPath,
    durationUs,
    weight: Math.max(1, Math.ceil(durationUs / 50_000_000)), // provisional: a stream copy costs ~1/50 of the timeline length
  };
  const contents = `ffconcat version 1.0\n${windows.map((w) => `file ${segName(w.index)}`).join('\n')}\n`;
  return ok({ audio, segments, mux, extraFiles: [{ path: listPath, contents }], durationUs });
}
