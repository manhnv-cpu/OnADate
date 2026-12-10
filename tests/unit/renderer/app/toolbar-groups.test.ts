// P14c (UI-04): the toolbar is drawn group by group (Dự án · Chỉnh sửa · Thêm · SRT · Xuất); actions placed on the timeline bar are
// kept out of the toolbar. groupToolbarActions is the pure part of that, tested without a DOM.
import { describe, expect, it } from 'vitest';
import { groupToolbarActions } from '../../../../src/renderer/app/toolbar-registry';
import type { ToolbarAction, ToolbarGroup } from '../../../../src/renderer/app/toolbar-action-types';

const action = (id: string, order: number, group: ToolbarGroup, placement?: 'toolbar' | 'timeline'): ToolbarAction => ({
  id,
  order,
  labelKey: id,
  group,
  icon: 'plus',
  placement,
  isEnabled: () => true,
  run: () => undefined,
});

describe('groupToolbarActions', () => {
  it('test_groupToolbarActions_orders_groups_project_edit_insert_srt_export', () => {
    // Arrange: one action per group, given in a scrambled order (the "order" field is not group-aware)
    const actions = [action('export', 6, 'export'), action('srt', 61, 'srt'), action('undo', 10, 'edit'), action('text', 60, 'insert'), action('new', 1, 'project')];
    // Act
    const groups = groupToolbarActions(actions, 'toolbar');
    // Assert
    expect(groups.map((g) => g.group)).toEqual(['project', 'edit', 'insert', 'srt', 'export']);
  });

  it('test_groupToolbarActions_keeps_action_order_inside_a_group', () => {
    // Arrange: the input is already sorted by `order` (collectToolbarActions); two actions share a group and their ids are NOT in alphabetical
    // order, so a regrouping that sorts by id (or by label) would swap them
    const actions = [action('z', 1, 'project'), action('m', 2, 'project'), action('c', 3, 'edit')];
    // Act
    const groups = groupToolbarActions(actions, 'toolbar');
    // Assert
    expect(groups.find((g) => g.group === 'project')?.actions.map((a) => a.id)).toEqual(['z', 'm']);
  });

  it('test_groupToolbarActions_timeline_placement_excluded_from_toolbar', () => {
    // Arrange: a toolbar action and two timeline-bar actions (the "edit" group is shared by both places)
    const actions = [action('undo', 10, 'edit'), action('split', 30, 'edit', 'timeline'), action('trash', 40, 'edit', 'timeline')];
    // Act
    const toolbar = groupToolbarActions(actions, 'toolbar');
    const timeline = groupToolbarActions(actions, 'timeline');
    // Assert: each placement sees only its own actions
    expect(toolbar.flatMap((g) => g.actions.map((a) => a.id))).toEqual(['undo']);
    expect(timeline.flatMap((g) => g.actions.map((a) => a.id))).toEqual(['split', 'trash']);
  });

  it('test_groupToolbarActions_drops_empty_groups', () => {
    // Arrange: only two of the five groups have an action
    const actions = [action('new', 1, 'project'), action('export', 6, 'export')];
    // Act
    const groups = groupToolbarActions(actions, 'toolbar');
    // Assert
    expect(groups.map((g) => g.group)).toEqual(['project', 'export']);
    expect(groupToolbarActions([], 'toolbar')).toEqual([]);
  });
});
