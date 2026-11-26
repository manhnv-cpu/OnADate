import type { ProjectV1 } from '@shared/project/project-types';
import type { Selection } from '../../state/project-store';
import type { InspectorSection } from './inspector-section-types';

/** Orders the sections found by glob by `order` then `id`; duplicate ids are a programming error. */
export function collectInspectorSections(modules: Record<string, { default: InspectorSection }>): InspectorSection[] {
  const all = Object.values(modules).map((m) => m.default);
  const seen = new Set<string>();
  for (const s of all) {
    if (seen.has(s.id)) throw new Error(`duplicate inspector section id "${s.id}"`);
    seen.add(s.id);
  }
  return all.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export function sectionsFor(sections: InspectorSection[], selection: Selection, project: ProjectV1): InspectorSection[] {
  return sections.filter((s) => s.appliesTo(selection, project));
}
