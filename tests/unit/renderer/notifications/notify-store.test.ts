// P14h: what the error toast stack holds: one toast per code, at most 3, each gone after TOAST_MS or when dismissed.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TOASTS, TOAST_MS, dismissToast, getToasts, holdToast, pushError, releaseToast } from '../../../../src/renderer/features/notifications/notify-store';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  for (const t of [...getToasts()]) dismissToast(t.id); // the store is a module singleton: leave it empty
  vi.useRealTimers();
});
const codes = (): string[] => getToasts().map((t) => t.code);

describe('notify-store', () => {
  it('test_notifyStore_pushError_adds_a_toast_that_holds_the_code_not_text', () => {
    // Arrange + Act
    pushError('DISK_FULL');
    // Assert
    expect(codes()).toEqual(['DISK_FULL']);
    expect(Object.keys(getToasts()[0] ?? {}).sort()).toEqual(['code', 'id']);
  });

  it('test_notifyStore_same_code_twice_shows_one_toast_and_restarts_its_timer', () => {
    // Arrange: first push at t=0, again at t=5 s
    pushError('JOB_RUNNING');
    const id = getToasts()[0]?.id;
    vi.advanceTimersByTime(5000);
    // Act
    pushError('JOB_RUNNING');
    vi.advanceTimersByTime(TOAST_MS - 1);
    // Assert: one toast (same id), still there 1 ms before the restarted timer ends, gone at the end
    expect(getToasts().map((t) => t.id)).toEqual([id]);
    vi.advanceTimersByTime(1);
    expect(getToasts()).toEqual([]);
  });

  it('test_notifyStore_fourth_distinct_code_drops_the_oldest_so_at_most_3_show', () => {
    // Arrange + Act
    for (const code of ['DISK_FULL', 'JOB_RUNNING', 'INTERNAL', 'MEDIA_NOT_FOUND'] as const) pushError(code);
    // Assert
    expect(MAX_TOASTS).toBe(3);
    expect(codes()).toEqual(['JOB_RUNNING', 'INTERNAL', 'MEDIA_NOT_FOUND']);
  });

  it('test_notifyStore_dropped_toast_leaves_no_timer_behind', () => {
    // Arrange: 4 pushes, the first is dropped
    for (const code of ['DISK_FULL', 'JOB_RUNNING', 'INTERNAL', 'MEDIA_NOT_FOUND'] as const) pushError(code);
    // Act + Assert: only the 3 shown toasts keep a timer
    expect(vi.getTimerCount()).toBe(3);
  });

  it('test_notifyStore_toast_goes_away_by_itself_after_TOAST_MS', () => {
    // Arrange
    pushError('INTERNAL');
    // Act + Assert
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(codes()).toEqual(['INTERNAL']);
    vi.advanceTimersByTime(1);
    expect(codes()).toEqual([]);
  });

  it('test_notifyStore_dismissToast_removes_it_and_cancels_its_timer', () => {
    // Arrange
    pushError('INTERNAL');
    pushError('DISK_FULL');
    const first = getToasts()[0];
    // Act
    if (first) dismissToast(first.id);
    // Assert
    expect(codes()).toEqual(['DISK_FULL']);
    expect(vi.getTimerCount()).toBe(1);
  });

  it('test_notifyStore_dismissToast_of_an_unknown_id_changes_nothing', () => {
    // Arrange
    pushError('INTERNAL');
    const before = getToasts();
    // Act
    dismissToast(987654);
    // Assert: same array object, so subscribers are not woken for nothing
    expect(getToasts()).toBe(before);
  });

  it('test_notifyStore_held_toast_does_not_expire_and_resumes_with_the_time_it_had_left', () => {
    // Arrange: 5 s into the 8 s timer the pointer enters the toast
    pushError('INTERNAL');
    const id = getToasts()[0]?.id ?? -1;
    vi.advanceTimersByTime(5000);
    // Act: held for a minute, then released
    holdToast(id, 'hover');
    vi.advanceTimersByTime(60_000);
    expect(codes()).toEqual(['INTERNAL']);
    releaseToast(id, 'hover');
    // Assert: the 3 s that were left, not a new 8 s and not zero
    vi.advanceTimersByTime(TOAST_MS - 5000 - 1);
    expect(codes()).toEqual(['INTERNAL']);
    vi.advanceTimersByTime(1);
    expect(codes()).toEqual([]);
  });

  it('test_notifyStore_toast_held_by_hover_and_focus_runs_again_only_when_both_let_go', () => {
    // Arrange
    pushError('DISK_FULL');
    const id = getToasts()[0]?.id ?? -1;
    holdToast(id, 'hover');
    holdToast(id, 'focus');
    // Act: the pointer leaves, focus stays
    releaseToast(id, 'hover');
    vi.advanceTimersByTime(TOAST_MS * 3);
    // Assert: still there; focus leaving restarts the clock
    expect(codes()).toEqual(['DISK_FULL']);
    releaseToast(id, 'focus');
    vi.advanceTimersByTime(TOAST_MS);
    expect(codes()).toEqual([]);
  });

  it('test_notifyStore_same_code_pushed_while_held_stays_until_release_then_gets_a_full_timer', () => {
    // Arrange
    pushError('JOB_RUNNING');
    const id = getToasts()[0]?.id ?? -1;
    holdToast(id, 'focus');
    vi.advanceTimersByTime(3000);
    // Act
    pushError('JOB_RUNNING');
    releaseToast(id, 'focus');
    // Assert: full TOAST_MS again after the release
    vi.advanceTimersByTime(TOAST_MS - 1);
    expect(codes()).toEqual(['JOB_RUNNING']);
    vi.advanceTimersByTime(1);
    expect(codes()).toEqual([]);
  });

  it('test_notifyStore_hold_or_release_of_an_unknown_toast_changes_nothing', () => {
    // Arrange
    pushError('INTERNAL');
    // Act
    holdToast(424242, 'hover');
    releaseToast(424242, 'hover');
    // Assert: one timer (the shown toast), no stray timer for the unknown id
    expect(vi.getTimerCount()).toBe(1);
  });

  it('test_notifyStore_dismissing_a_held_toast_leaves_no_timer_and_no_hold_behind', () => {
    // Arrange
    pushError('INTERNAL');
    const id = getToasts()[0]?.id ?? -1;
    holdToast(id, 'hover');
    // Act
    dismissToast(id);
    releaseToast(id, 'hover');
    // Assert
    expect(codes()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
