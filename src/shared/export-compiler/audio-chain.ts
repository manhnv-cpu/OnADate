// The audio of the whole timeline in ONE pass (decision, owner Q1): AAC added per segment is ~21 ms longer (spike E4), so a cut
// audio would not be sample-exact at the seams. One pass has no audio seam. A project with no audible clip has no audio pass.
import type { TimelineIndex } from '../project/timeline-index';
import { usToFfmpegTime } from '../time';
import type { ExportCompileInput, ExportPass } from './export-compiler-types';
import { createGraphBuilder } from './graph-builder';
import type { GridClip } from './frame-grid';
import { audioGainFilters } from './stages/audio-gain-stage';

export function buildAudioPass(i: ExportCompileInput, idx: TimelineIndex, grid: Map<string, GridClip>, totalUs: number, outputPath: string): ExportPass | null {
  const clips = idx.audioLane.items.flatMap((clip) => {
    const at = grid.get(clip.id);
    return at ? [{ clip, at }] : [];
  });
  if (clips.length === 0) return null;
  const g = createGraphBuilder();
  const labels = clips.map(({ clip, at }) => {
    const n = g.input({ path: i.assetPaths[clip.assetId] ?? '', preArgs: ['-ss', usToFfmpegTime(at.inUs), '-t', usToFfmpegTime(at.durUs)], kind: 'media' });
    const track = idx.trackById.get(clip.trackId);
    return g.chain([`${n}:a`], [
      'asetpts=expr=PTS-STARTPTS',
      'aresample=osr=48000',
      'aformat=sample_fmts=fltp:channel_layouts=stereo',
      ...(track ? audioGainFilters(clip, track) : []),
      `adelay=delays=${Math.round(at.startUs / 1000)}:all=1`,
    ]);
  });
  const out = g.chain(labels, [`amix=inputs=${labels.length}:normalize=0:duration=longest`, 'apad', `atrim=end=${usToFfmpegTime(totalUs)}`]);
  return {
    inputs: g.inputs(),
    filterGraph: g.toGraph(),
    outputArgs: ['-map', `[${out}]`, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-n', outputPath],
    outputPath,
    durationUs: totalUs,
    weight: Math.max(1, Math.ceil(totalUs / 10_000_000)), // provisional: AAC of the whole timeline costs ~1/10 of its length
  };
}
