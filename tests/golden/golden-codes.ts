// Frame codes (scripts/fixtures/frame-code.mjs) of the picture pair a golden case kept: proves WHICH source frame each side shows,
// which SSIM alone cannot (a one-frame shift on soft content can still score >= 0.95).
import { readFileSync } from 'node:fs';
import { decodeCapturedCode } from '../e2e/preview/preview-helpers';
import type { Fps } from '../../src/shared/time';
import { goldenArtifactPaths } from './golden-harness';

const dataUrl = (file: string): string => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

/** Codes painted in the preview picture and in the export picture of one sample (needs `keepArtifacts: true` on the case). */
export async function frameCodesOf(artifactsDir: string | null, tUs: number, fps: Fps, width: number, height: number): Promise<{ preview: number; export: number }> {
  if (artifactsDir === null) throw new Error('frameCodesOf needs a case run with keepArtifacts: true');
  const paths = goldenArtifactPaths(artifactsDir, tUs, fps);
  return { preview: await decodeCapturedCode(dataUrl(paths.preview), width, height), export: await decodeCapturedCode(dataUrl(paths.export), width, height) };
}
