// FR-023: the one colour formula (plan P12 D1/D2). The export writes it as `lutyuv=y=(val-128)*C±K` + `hue=s=S` (the LGPL build
// has no `eq`), the preview shader repeats it in BT.709 limited YCbCr, and tests compare both with adjustYuv8.
//   Y' = clamp(trunc((Y-128)*C + K), 0, 255), K = 128 + 255*B      U',V' = clamp(round(128 + S*(U-128)), 0, 255)
// C and K are rounded to 6 decimals once (lutConstants) so the numbers here are exactly the ones ffmpeg parses.
// Not modelled: when `lutyuv` runs, ffmpeg also clamps U/V to 16..240 (its default `u`/`v` is `clipval`); a source with chroma outside
// 16..240 differs by a few levels from the preview. Pinned by color-formula-ffmpeg.test.ts `..._clamps_untouched_chroma_to_16_240`.
import type { Effect } from './project/project-types';

export interface ColorParams {
  brightness: number;
  contrast: number;
  saturation: number;
}

export const DEFAULT_COLOR: ColorParams = Object.freeze({ brightness: 0, contrast: 1, saturation: 1 });

const RANGES: Readonly<Record<keyof ColorParams, readonly [number, number]>> = {
  brightness: [-1, 1],
  contrast: [0, 2],
  saturation: [0, 3],
};

/** The parameters of the first colorAdjust effect of a clip; none ⇒ DEFAULT_COLOR. */
export function colorParamsOf(effects: readonly Effect[]): ColorParams {
  const e = effects.find((x) => x.kind === 'colorAdjust');
  return e ? { brightness: e.brightness, contrast: e.contrast, saturation: e.saturation } : { ...DEFAULT_COLOR };
}

export function isDefaultColor(p: ColorParams): boolean {
  return p.brightness === 0 && p.contrast === 1 && p.saturation === 1;
}

/** Same bounds as the project schema (Effect in project-schema-defs.ts); NaN/Infinity or out of range ⇒ RangeError. */
export function assertColorParams(p: ColorParams): void {
  for (const key of Object.keys(RANGES) as (keyof ColorParams)[]) {
    const [min, max] = RANGES[key];
    const v = p[key];
    if (!Number.isFinite(v) || v < min || v > max) throw new RangeError(`colour ${key} must be within ${min}..${max}`);
  }
}

const fixed6 = (n: number): number => Number(n.toFixed(6));

function lutConstants(p: ColorParams): { c: number; k: number; s: number } {
  assertColorParams(p);
  return { c: fixed6(p.contrast), k: fixed6(128 + 255 * p.brightness), s: fixed6(p.saturation) };
}

const clamp8 = (n: number): number => Math.min(255, Math.max(0, n));

/** One 8-bit YUV sample through the formula (the reference both renderers are measured against). */
export function adjustYuv8(y: number, u: number, v: number, p: ColorParams): [number, number, number] {
  const { c, k, s } = lutConstants(p);
  const chroma = (x: number): number => clamp8(Math.round(128 + s * (x - 128)));
  return [clamp8(Math.trunc((y - 128) * c + k)), chroma(u), chroma(v)];
}

/** The filters of one clip, in order: [] at the defaults, else `lutyuv` (B or C changed) and/or `hue` (S changed). */
export function colorFilterParts(p: ColorParams): string[] {
  const { c, k, s } = lutConstants(p);
  const parts: string[] = []; // isDefaultColor(p) ⇔ neither guard below passes ⇒ []
  if (p.brightness !== 0 || p.contrast !== 1) parts.push(`lutyuv=y=(val-128)*${c.toFixed(6)}${k < 0 ? '-' : '+'}${Math.abs(k).toFixed(6)}`);
  if (p.saturation !== 1) parts.push(`hue=s=${s.toFixed(6)}`);
  return parts;
}
