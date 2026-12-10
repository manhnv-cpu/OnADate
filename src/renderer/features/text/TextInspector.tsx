import { useId } from 'react';
import { useT } from '../../i18n/i18n';
import { useProjectStore } from '../../state/project-store';
import type { Selection } from '../../state/project-store';
import { TextAreaField, NumberField, SelectField } from './fields';
import { patchTextOverlay } from './text-actions';
import { TextStyleFields } from './TextStyleFields';
import './text.css';

const MAX_TEXT_CHARS = 1000;
const ANCHORS = ['center', 'topLeft'] as const;
const percent = (unit: number): number => Math.round(unit * 1000) / 10;

/** The selected text overlay: its words, its style and where it sits on the frame (0-100% of the width and height). */
export function TextInspector({ selection }: { selection: Selection }) {
  const t = useT();
  const headingId = useId();
  const o = useProjectStore((s) => s.project?.textOverlays.find((x) => x.id === selection.id));
  if (!o) return null;
  return (
    <section className="tx-section" aria-labelledby={headingId} data-testid="text-inspector">
      <h3 id={headingId}>{t('text.inspector.title')}</h3>
      <TextAreaField label={t('text.inspector.content')} testId="text-content" value={o.text} maxLength={MAX_TEXT_CHARS} onCommit={(text) => patchTextOverlay(o.id, { text })} />
      <TextStyleFields style={o.style} onChange={(style) => patchTextOverlay(o.id, { style })} />
      <div className="tx-row">
        <NumberField label={t('text.position.x')} testId="text-x" value={percent(o.position.x)} min={0} max={100} step={1} onCommit={(v) => patchTextOverlay(o.id, { position: { x: v / 100 } })} />
        <NumberField label={t('text.position.y')} testId="text-y" value={percent(o.position.y)} min={0} max={100} step={1} onCommit={(v) => patchTextOverlay(o.id, { position: { y: v / 100 } })} />
      </div>
      <SelectField label={t('text.position.anchor')} testId="text-anchor" value={o.position.anchor} options={ANCHORS.map((a) => ({ value: a, label: t(`text.position.anchor.${a}`) }))} onCommit={(anchor) => patchTextOverlay(o.id, { position: { anchor } })} />
    </section>
  );
}
