// The fonts BETO draws text with (ADR-005, owner decision 2026-11-27): three OFL-1.1 families, Regular + Bold, bundled in
// src/renderer/assets/fonts (sources and sha256: licenses/fonts/SOURCES.md). Only these files are ever loaded: no system font is
// read by path, so a project looks the same on every machine that has them (emoji and symbols outside the fonts still fall back).
import { FONT_CATALOG } from '@shared/text-overlay/font-catalog';
import type { FontId } from '@shared/text-overlay/font-catalog';
import beVietnamBold from '../assets/fonts/BeVietnamPro-Bold.ttf?url';
import beVietnamRegular from '../assets/fonts/BeVietnamPro-Regular.ttf?url';
import notoSansBold from '../assets/fonts/NotoSans-Bold.ttf?url';
import notoSansRegular from '../assets/fonts/NotoSans-Regular.ttf?url';
import notoSerifBold from '../assets/fonts/NotoSerif-Bold.ttf?url';
import notoSerifRegular from '../assets/fonts/NotoSerif-Regular.ttf?url';

export interface BundledFont {
  id: FontId;
  family: string;
  files: { regular: string; bold: string };
  license: 'OFL-1.1';
}

const FILES: Record<FontId, BundledFont['files']> = {
  'be-vietnam-pro': { regular: beVietnamRegular, bold: beVietnamBold },
  'noto-sans': { regular: notoSansRegular, bold: notoSansBold },
  'noto-serif': { regular: notoSerifRegular, bold: notoSerifBold },
};

export const BUNDLED_FONTS: BundledFont[] = FONT_CATALOG.map((f) => ({ id: f.id, family: f.family, files: FILES[f.id], license: 'OFL-1.1' }));

export const DEFAULT_FONT_ID: FontId = 'be-vietnam-pro';

/** The font for a style's `fontId`; an id this build does not bundle (a project from a newer version) reads as the default. */
export function fontFor(fontId: string): BundledFont {
  return BUNDLED_FONTS.find((f) => f.id === fontId) ?? BUNDLED_FONTS[0] ?? fail();
}
const fail = (): never => {
  throw new Error('no bundled font');
};

let loading: Promise<void> | null = null;

/**
 * Loads the six files into `document.fonts` once. Resolves when every face is ready; a failure rejects (and the next call tries
 * again) so a picture is never drawn with a fallback font by accident. Faces are added only when all six loaded, so a retry never
 * adds a face a second time (code review L7).
 */
export function ensureFontsLoaded(): Promise<void> {
  if (loading) return loading;
  const attempt = Promise.all(
    BUNDLED_FONTS.flatMap((f) =>
      (['regular', 'bold'] as const).map((weight) => new FontFace(f.family, `url(${f.files[weight]})`, { weight: weight === 'bold' ? '700' : '400' }).load()),
    ),
  ).then((faces) => {
    for (const face of faces) document.fonts.add(face);
  });
  loading = attempt;
  attempt.catch(() => {
    if (loading === attempt) loading = null;
  });
  return attempt;
}
