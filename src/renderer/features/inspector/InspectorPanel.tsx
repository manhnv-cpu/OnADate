import { useProjectStore } from '../../state/project-store';
import { useT } from '../../i18n/i18n';
import { collectInspectorSections, sectionsFor } from './inspector-registry';
import type { InspectorSection } from './inspector-section-types';

// Plug point: a feature adds src/renderer/features/<name>/inspector-section.tsx (default export: InspectorSection).
const sections = collectInspectorSections(import.meta.glob<{ default: InspectorSection }>('../*/inspector-section.tsx', { eager: true }));

export function InspectorPanel() {
  const t = useT();
  const selection = useProjectStore((s) => s.selection);
  const project = useProjectStore((s) => s.project);
  const visible = selection && project ? sectionsFor(sections, selection, project) : [];
  return (
    <aside className="panel inspector" aria-label={t('panel.inspector')}>
      <h2>{t('panel.inspector')}</h2>
      {visible.length === 0 ? <p className="muted">{t('inspector.empty')}</p> : null}
      {selection ? visible.map(({ id, Component }) => <Component key={id} selection={selection} />) : null}
    </aside>
  );
}
