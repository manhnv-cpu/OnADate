// R1-4: the drag's end-of-drag rules without a DOM: Esc / pointercancel restore and commit nothing, pointerup commits once,
// another pointer cannot end the drag, and a second drag cannot start while one is active.
import { describe, expect, it } from 'vitest';
import { createDragGuard, createDragSession, restoreItemStyle, snapshotItemStyle } from '../../../../src/renderer/features/timeline/drag-session';
import type { DragTarget } from '../../../../src/renderer/features/timeline/drag-session';

const MOVE: DragTarget = { type: 'move', trackId: 't1', startUs: 4_000_000 };

function harness(pointerId = 1) {
  const calls: string[] = [];
  const session = createDragSession({
    pointerId,
    removeListeners: () => void calls.push('removeListeners'),
    restore: () => void calls.push('restore'),
    releaseCapture: () => void calls.push('release'),
    commit: (t) => void calls.push(`commit:${t.type}`),
  });
  return { calls, session };
}

describe('drag session', () => {
  it('test_dragSession_escape_restores_and_commits_nothing', () => {
    const { calls, session } = harness();
    session.setTarget(MOVE);
    expect(session.key('Escape')).toBe(true);
    expect(calls).toEqual(['removeListeners', 'restore', 'release']);
    expect(session.isDone()).toBe(true);
  });

  it('test_dragSession_other_key_does_nothing', () => {
    const { calls, session } = harness();
    expect(session.key('a')).toBe(false);
    expect(calls).toEqual([]);
    expect(session.isDone()).toBe(false);
  });

  it('test_dragSession_pointercancel_restores_and_commits_nothing', () => {
    const { calls, session } = harness();
    session.setTarget(MOVE);
    session.cancel(1);
    expect(calls).toEqual(['removeListeners', 'restore', 'release']);
  });

  it('test_dragSession_pointerup_commits_once_after_restore', () => {
    const { calls, session } = harness();
    session.setTarget(MOVE);
    session.up(1);
    session.up(1);
    expect(calls).toEqual(['removeListeners', 'restore', 'release', 'commit:move']);
  });

  it('test_dragSession_pointerup_without_a_moved_target_restores_and_commits_nothing', () => {
    const { calls, session } = harness();
    session.up(1);
    expect(calls).toEqual(['removeListeners', 'restore', 'release']);
  });

  it('test_dragSession_escape_then_pointerup_commits_nothing', () => {
    const { calls, session } = harness();
    session.setTarget(MOVE);
    session.key('Escape');
    session.up(1);
    expect(calls.filter((c) => c.startsWith('commit'))).toEqual([]);
    expect(calls.filter((c) => c === 'restore')).toHaveLength(1);
  });

  it('test_dragSession_other_pointer_cannot_end_or_cancel_the_drag', () => {
    const { calls, session } = harness(1);
    session.setTarget(MOVE);
    session.up(2);
    session.cancel(2);
    expect(calls).toEqual([]);
    expect(session.isDone()).toBe(false);
  });
});

describe('item style snapshot', () => {
  it('test_dragSession_restore_item_style_puts_back_left_width_transform_and_clears_invalid', () => {
    const removed: string[] = [];
    const el = { style: { left: '10px', width: '50px', transform: '' }, removeAttribute: (n: string) => void removed.push(n) };
    const snap = snapshotItemStyle(el);
    el.style.left = '99px';
    el.style.width = '7px';
    el.style.transform = 'translate(5px, 6px)';
    restoreItemStyle(el, snap);
    expect(el.style).toEqual({ left: '10px', width: '50px', transform: '' });
    expect(removed).toEqual(['data-invalid']);
  });
});

describe('drag guard', () => {
  it('test_dragGuard_second_pointer_cannot_start_while_a_drag_is_active', () => {
    const guard = createDragGuard();
    const first = guard.tryStart(1, () => undefined);
    expect(first).not.toBeNull();
    expect(guard.tryStart(2, () => undefined)).toBeNull();
    first?.();
    expect(guard.tryStart(2, () => undefined)).not.toBeNull();
  });

  it('test_dragGuard_same_pointer_pressing_again_cancels_the_stale_drag_and_starts_the_new_one', () => {
    // A pointer cannot go down twice without going up: the old drag lost its pointerup and is stale.
    const guard = createDragGuard();
    let staleCancelled = 0;
    guard.tryStart(1, () => void (staleCancelled += 1));
    const next = guard.tryStart(1, () => undefined);
    expect(staleCancelled).toBe(1);
    expect(next).not.toBeNull();
  });

  it('test_dragGuard_release_of_a_replaced_drag_does_not_free_the_new_one', () => {
    const guard = createDragGuard();
    const old = guard.tryStart(1, () => undefined);
    guard.tryStart(1, () => undefined);
    old?.();
    expect(guard.isActive()).toBe(true);
  });
});
