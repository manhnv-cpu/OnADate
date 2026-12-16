// The one table of project aspect ratios and their pixel sizes (T-110). Schema, types, new project and export presets read it.
// Sizes are even (yuv420p H.264 cannot encode an odd edge) and equal the 1080-class export preset of the same aspect.
export type ProjectAspect = '16:9' | '9:16' | '4:3' | '1:1' | '4:5';

export const PROJECT_ASPECTS: Readonly<Record<ProjectAspect, { width: number; height: number }>> = {
  '16:9': { width: 1920, height: 1080 },
  '9:16': { width: 1080, height: 1920 },
  '4:3': { width: 1440, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '4:5': { width: 1080, height: 1350 },
};

export const PROJECT_ASPECT_LIST = Object.keys(PROJECT_ASPECTS) as ProjectAspect[];
