// The style controls shared by the text inspector (one overlay) and the subtitle inspector (all cues of a track). `onChange` receives
// only the fields that changed; the caller turns it into one edit command.
import type { TextStyle } from '@shared/project/project-types';
import { useT } from '../../i18n/i18n';
import { BUNDLED_FONTS } from '../../text-rasterizer/font-registry';
import { CheckField, ColorField, NumberField, SelectField } from './fields';
import './text.css';

const DEFAULT_BACKGROUND = '#000000AA';
const ALIGNS = ['left', 'center', 'right'] as const;

export function TextStyleFields({ style, onChange }: { style: TextStyle; onChange: (patch: Partial<TextStyle>) => void }) {
  const t = useT();
  const fonts = BUNDLED_FONTS.map((f) => ({ value: f.id as string, label: f.family }));
  // a project from a newer version can name a font this build does not bundle: show it (drawn with the default) instead of a blank select
  if (!fonts.some((f) => f.value === style.fontId)) fonts.push({ value: style.fontId, label: `${style.fontId} (${t('text.style.fontMissing')})` });
  return (
    <div className="tx-group">
      <SelectField label={t('text.style.font')} testId="text-font" value={style.fontId} options={fonts} onCommit={(fontId) => onChange({ fontId })} />
      <NumberField label={t('text.style.size')} testId="text-size" value={Math.round(style.sizeRel * 1000) / 10} min={1} max={100} step={0.5} onCommit={(percent) => onChange({ sizeRel: percent / 100 })} />
      <ColorField label={t('text.style.color')} opacityLabel={t('text.style.opacity')} testId="text-color" value={style.color} onCommit={(color) => onChange({ color })} />
      <CheckField label={t('text.style.background')} testId="text-background-on" checked={style.background !== null} onCommit={(on) => onChange({ background: on ? DEFAULT_BACKGROUND : null })} />
      {style.background !== null && <ColorField label={t('text.style.backgroundColor')} opacityLabel={t('text.style.backgroundOpacity')} testId="text-background" value={style.background} onCommit={(background) => onChange({ background })} />}
      <SelectField label={t('text.style.align')} testId="text-align" value={style.align} options={ALIGNS.map((a) => ({ value: a, label: t(`text.style.align.${a}`) }))} onCommit={(align) => onChange({ align })} />
      <CheckField label={t('text.style.bold')} testId="text-bold" checked={style.bold} onCommit={(bold) => onChange({ bold })} />
      <NumberField label={t('text.style.outline')} testId="text-outline" value={style.outlinePx} min={0} max={50} step={1} onCommit={(outlinePx) => onChange({ outlinePx })} />
    </div>
  );
}
