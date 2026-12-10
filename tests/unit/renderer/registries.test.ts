import { describe, expect, it } from 'vitest';
import { collectToolbarActions } from '../../../src/renderer/app/toolbar-registry';
import type { ToolbarAction } from '../../../src/renderer/app/toolbar-action-types';
import { collectInspectorSections, sectionsFor } from '../../../src/renderer/features/inspector/inspector-registry';
import type { InspectorSection } from '../../../src/renderer/features/inspector/inspector-section-types';
import { makeProject } from '../../support/project-builder';

const action = (id: string, order: number): ToolbarAction => ({ id, order, labelKey: id, group: 'edit', icon: 'plus', isEnabled: () => true, run: () => undefined });
const section = (id: string, order: number, kind: string): InspectorSection => ({
  id,
  order,
  appliesTo: (s) => s.kind === kind,
  Component: () => null,
});

describe('toolbarRegistry', () => {
  it('test_toolbarRegistry_collect_sorts_by_order_then_id_across_modules', () => {
    const actions = collectToolbarActions({ a: { default: [action('z', 20), action('b', 10)] }, b: { default: [action('a', 10)] } });
    expect(actions.map((x) => x.id)).toEqual(['a', 'b', 'z']);
  });

  it('test_toolbarRegistry_collect_duplicate_id_throws', () => {
    expect(() => collectToolbarActions({ a: { default: [action('x', 1)] }, b: { default: [action('x', 2)] } })).toThrow(/duplicate toolbar action id "x"/);
  });
});

describe('inspectorRegistry', () => {
  it('test_inspectorRegistry_collect_sorts_by_order_and_sectionsFor_filters_by_selection', () => {
    const sections = collectInspectorSections({ one: { default: section('text', 20, 'textOverlay') }, two: { default: section('clip', 10, 'clip') } });
    expect(sections.map((s) => s.id)).toEqual(['clip', 'text']);
    expect(sectionsFor(sections, { kind: 'clip', id: 'c1' }, makeProject()).map((s) => s.id)).toEqual(['clip']);
  });

  it('test_inspectorRegistry_collect_duplicate_id_throws', () => {
    expect(() => collectInspectorSections({ a: { default: section('x', 1, 'clip') }, b: { default: section('x', 2, 'clip') } })).toThrow(/duplicate inspector section id/);
  });
});
