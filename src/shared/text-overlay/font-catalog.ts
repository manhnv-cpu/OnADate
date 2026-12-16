// The ids and family names of the fonts BETO draws text with (ADR-005). Pure data so main (beto-cli `capabilities`) and the renderer
// (font-registry.ts, which adds the bundled files) read one list.
export type FontId = 'be-vietnam-pro' | 'noto-sans' | 'noto-serif';

export const FONT_CATALOG: readonly { id: FontId; family: string }[] = [
  { id: 'be-vietnam-pro', family: 'Be Vietnam Pro' },
  { id: 'noto-sans', family: 'Noto Sans' },
  { id: 'noto-serif', family: 'Noto Serif' },
];
