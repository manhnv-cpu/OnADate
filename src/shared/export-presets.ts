// Export presets (FR-026, OQ-013). Pure data: the compiler and the dialog both read it, nothing here touches the filesystem.
import type { ProjectAspect } from './project/project-aspects';
import type { ExportPresetId } from './project/project-types';

export type ExportAspect = ProjectAspect;
export interface ExportPreset {
  id: ExportPresetId;
  width: number;
  height: number;
  aspect: ExportAspect;
}

/** Sizes are even: yuv420p H.264 cannot encode an odd edge. */
export const EXPORT_PRESETS: Record<ExportPresetId, ExportPreset> = {
  '1080p': { id: '1080p', width: 1920, height: 1080, aspect: '16:9' },
  '720p': { id: '720p', width: 1280, height: 720, aspect: '16:9' },
  vertical1080: { id: 'vertical1080', width: 1080, height: 1920, aspect: '9:16' },
  '1080p-4x3': { id: '1080p-4x3', width: 1440, height: 1080, aspect: '4:3' },
  '720p-4x3': { id: '720p-4x3', width: 960, height: 720, aspect: '4:3' },
  '1080p-1x1': { id: '1080p-1x1', width: 1080, height: 1080, aspect: '1:1' },
  '1080p-4x5': { id: '1080p-4x5', width: 1080, height: 1350, aspect: '4:5' },
};

const encoder = (qscale: number): string[] => ['-c:v', 'h264_videotoolbox', '-q:v', String(qscale)];

/**
 * [Thấp, Vừa, Cao] encoder arguments per preset. PROVISIONAL (owner Q2, 2026-11-24): `-q:v` 45/60/70, to be re-tuned with
 * spike/ffmpeg/bench-oq013.sh on one real ~60 s phone clip. AC-031 only needs Cao > Thấp. VideoToolbox qscale: Apple Silicon only.
 */
export const QUALITY_MAP: Record<ExportPresetId, [string[], string[], string[]]> = {
  '1080p': [encoder(45), encoder(60), encoder(70)],
  '720p': [encoder(45), encoder(60), encoder(70)],
  vertical1080: [encoder(45), encoder(60), encoder(70)],
  '1080p-4x3': [encoder(45), encoder(60), encoder(70)],
  '720p-4x3': [encoder(45), encoder(60), encoder(70)],
  '1080p-1x1': [encoder(45), encoder(60), encoder(70)],
  '1080p-4x5': [encoder(45), encoder(60), encoder(70)],
};

export function presetMatchesAspect(id: ExportPresetId, aspect: ExportAspect): boolean {
  return EXPORT_PRESETS[id].aspect === aspect;
}
