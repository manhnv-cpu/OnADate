// The audio of the whole timeline in ONE pass (decision, owner Q1): AAC added per segment is ~21 ms longer (spike E4), so a cut
// audio would not be sample-exact at the seams. One pass has no audio seam. A project with no audible clip has no audio pass.
// The leading gap of a clip is `adelay=delays=<N>S:all=1,asetpts=expr=N/SR/TB` (N samples at 48 kHz) (T-065, spike 2026-12-08):
//  - `adelay` streams the silence 2048 samples at a time, so memory stays flat (the first fix, `aresample=async=1:first_pts=-N`, held the whole gap
//    in RAM: 2.7 GB for one clip at 60 min, and it broke from ~47 min). The `S` suffix means samples; a bare number or `s` is milliseconds, which
//    rounds the gap (up to 16 samples at long gaps) and, in FFmpeg 9.0.2, lost the silence entirely.
//  - FFmpeg 9.0.2 `adelay` stamps its silence frames with an unset pts until the first real frame arrives, and a later `atrim` drops them (the sound
//    plays early). `asetpts=expr=N/SR/TB` right after it re-stamps every frame by its sample count, so the mix sees real pts. It must be per clip.
//  - Both come AFTER gain/fades (their `st` counts from the clip's own 0). `asetpts` after `amix` puts the mix on pts 0 so `atrim=end` counts
//    from the timeline start.
// Audit S-02: the timeline ends where the picture ends, so a clip that starts at or after it is dropped, one that runs past it is read only up to
// the end, and a gap above 60 min of samples is refused (`audio-gap-too-long`).
// The audio of the whole timeline in ONE pass (decision, owner Q1): AAC added per segment is ~21 ms longer (spike E4), so a cut
// audio would not be sample-exact at the seams. One pass has no audio seam. A project with no audible clip has no audio pass.
import { fail, ok } from '../app-error';
import type { Result } from '../ipc-contract';
import type { TimelineIndex } from '../project/timeline-index';
import { usToFfmpegTime } from '../time';
import { MAX_AUDIO_GAP_SAMPLES } from './export-limits';
import type { ExportCompileInput, ExportPass } from './export-compiler-types';
import { createGraphBuilder } from './graph-builder';
import type { GridClip } from './frame-grid';
import { audioGainFilters } from './stages/audio-gain-stage';

const SAMPLE_RATE = 48_000;
const samplesOf = (us: number): number => Math.round((us * SAMPLE_RATE) / 1_000_000);

export function buildAudioPass(i: ExportCompileInput, idx: TimelineIndex, grid: Map<string, GridClip>, totalUs: number, outputPath: string): Result<ExportPass | null> {
  const clips = idx.audioLane.items.flatMap((clip) => {
    const at = grid.get(clip.id);
    if (!at || at.startUs >= totalUs) return []; // S-02: nothing of it can be heard
    return [{ clip, at, heardUs: Math.min(at.durUs, totalUs - at.startUs) }];
  });
  if (clips.length === 0) return ok(null);
  if (clips.some(({ at }) => samplesOf(at.startUs) > MAX_AUDIO_GAP_SAMPLES)) return fail('VALIDATION_ERROR', 'An audio clip starts too late for one export', { reason: 'audio-gap-too-long' });
  const g = createGraphBuilder();
  const labels = clips.map(({ clip, at, heardUs }) => {
    const n = g.input({ path: i.assetPaths[clip.assetId] ?? '', preArgs: ['-ss', usToFfmpegTime(at.inUs), '-t', usToFfmpegTime(heardUs)], kind: 'media' });
    const track = idx.trackById.get(clip.trackId);
    const gap = samplesOf(at.startUs);
    return g.chain([`${n}:a`], [
      'asetpts=expr=PTS-STARTPTS',
      'aresample=osr=48000',
      'aformat=sample_fmts=fltp:channel_layouts=stereo',
      ...(track ? audioGainFilters(clip, track, at.durUs) : []), // the clip's own length: a fade-out cut by the end of the timeline stays at the clip's end
      ...(gap > 0 ? [`adelay=delays=${gap}S:all=1`, 'asetpts=expr=N/SR/TB'] : []),
    ]);
  });
  const out = g.chain(labels, [`amix=inputs=${labels.length}:normalize=0:duration=longest`, 'asetpts=expr=PTS-STARTPTS', 'apad', `atrim=end=${usToFfmpegTime(totalUs)}`]);
  return ok({
    inputs: g.inputs(),
    filterGraph: g.toGraph(),
    outputArgs: ['-map', `[${out}]`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-n', outputPath],
    outputPath,
    durationUs: totalUs,
    weight: Math.max(1, Math.ceil(totalUs / 10_000_000)), // provisional: AAC of the whole timeline costs ~1/10 of its length
  });
}
