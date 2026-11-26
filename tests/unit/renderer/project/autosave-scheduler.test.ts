import { describe, expect, it } from 'vitest';
import { createAutosaveScheduler } from '../../../../src/renderer/features/project/autosave-scheduler';

/** Manual clock: timers fire only when the test advances time. */
function harness(opts: { intervalMs?: number } = {}) {
  let now = 0;
  let nextId = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const state: { pending: boolean; saveResults: boolean[]; saves: number; saving: number; maxConcurrent: number; holdSave?: boolean; editedDuringSave?: boolean } = { pending: false, saveResults: [] as boolean[], saves: 0, saving: 0, maxConcurrent: 0 };
  let release: (() => void) | null = null;
  const scheduler = createAutosaveScheduler({
    intervalMs: async () => opts.intervalMs ?? 20_000,
    hasPending: () => state.pending,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { at: now + ms, fn });
      return id;
    },
    clearTimer: (id) => void timers.delete(id as number),
    save: async () => {
      state.saves += 1;
      state.saving += 1;
      state.maxConcurrent = Math.max(state.maxConcurrent, state.saving);
      if (state.holdSave) await new Promise<void>((r) => (release = r));
      state.saving -= 1;
      const ok = state.saveResults.shift() ?? true;
      if (ok && !state.editedDuringSave) state.pending = false; // a save only captures edits made before it started
      return ok;
    },
  });
  return {
    scheduler,
    state,
    release: () => release?.(),
    timerCount: () => timers.size,
    async advance(ms: number) {
      now += ms;
      for (const [id, t] of [...timers]) {
        if (t.at <= now) {
          timers.delete(id);
          t.fn();
        }
      }
      await new Promise((r) => setTimeout(r, 0)); // let the async save settle
    },
    async flush() {
      await new Promise((r) => setTimeout(r, 0));
    },
  };
}

describe('autosaveScheduler', () => {
  it('test_autosaveScheduler_pending_change_saves_after_the_interval', async () => {
    // Arrange
    const h = harness();
    h.state.pending = true;
    // Act
    h.scheduler.notifyChange();
    await h.flush();
    await h.advance(19_999);
    expect(h.state.saves).toBe(0);
    await h.advance(1);
    // Assert
    expect(h.state.saves).toBe(1);
    expect(h.timerCount()).toBe(0);
  });

  it('test_autosaveScheduler_more_edits_do_not_postpone_the_save', async () => {
    // Arrange: continuous editing must not starve autosave (lose <= interval, not "until the user stops")
    const h = harness();
    h.state.pending = true;
    h.scheduler.notifyChange();
    await h.flush();
    // Act: an edit every 5 s
    for (let i = 0; i < 3; i++) {
      await h.advance(5_000);
      h.scheduler.notifyChange();
    }
    await h.advance(5_000);
    // Assert: saved once at t = 20 s
    expect(h.state.saves).toBe(1);
  });

  it('test_autosaveScheduler_clean_state_cancels_the_pending_timer', async () => {
    const h = harness();
    h.state.pending = true;
    h.scheduler.notifyChange();
    await h.flush();
    expect(h.timerCount()).toBe(1);
    h.state.pending = false; // the user saved by hand
    h.scheduler.notifyChange();
    expect(h.timerCount()).toBe(0);
    await h.advance(60_000);
    expect(h.state.saves).toBe(0);
  });

  it('test_autosaveScheduler_edit_during_a_save_schedules_another_save', async () => {
    // Arrange
    const h = harness();
    h.state.pending = true;
    h.state.holdSave = true;
    h.scheduler.notifyChange();
    await h.flush();
    await h.advance(20_000);
    expect(h.state.saving).toBe(1);
    // Act: edit while the save is in flight, then let it finish (its snapshot did not include the edit)
    h.scheduler.notifyChange();
    expect(h.state.maxConcurrent).toBe(1);
    h.state.holdSave = false;
    h.state.editedDuringSave = true;
    h.release();
    await h.flush();
    await h.flush();
    h.state.editedDuringSave = false;
    // Assert: one more timer is armed because changes are still pending after the save
    expect(h.timerCount()).toBe(1);
    await h.advance(20_000);
    expect(h.state.saves).toBe(2);
    expect(h.state.maxConcurrent).toBe(1);
  });

  it('test_autosaveScheduler_failed_save_retries_at_the_next_interval', async () => {
    const h = harness();
    h.state.pending = true;
    h.state.saveResults = [false, true];
    h.scheduler.notifyChange();
    await h.flush();
    await h.advance(20_000);
    expect(h.state.saves).toBe(1);
    expect(h.timerCount()).toBe(1);
    await h.advance(20_000);
    expect(h.state.saves).toBe(2);
    expect(h.timerCount()).toBe(0);
  });

  it('test_autosaveScheduler_interval_is_clamped_to_1_30_seconds', async () => {
    const tiny = harness({ intervalMs: 0 });
    tiny.state.pending = true;
    tiny.scheduler.notifyChange();
    await tiny.flush();
    await tiny.advance(999);
    expect(tiny.state.saves).toBe(0);
    await tiny.advance(1);
    expect(tiny.state.saves).toBe(1);
    const huge = harness({ intervalMs: 600_000 });
    huge.state.pending = true;
    huge.scheduler.notifyChange();
    await huge.flush();
    await huge.advance(30_000);
    expect(huge.state.saves).toBe(1);
  });

  it('test_autosaveScheduler_dispose_cancels_the_timer', async () => {
    const h = harness();
    h.state.pending = true;
    h.scheduler.notifyChange();
    await h.flush();
    h.scheduler.dispose();
    expect(h.timerCount()).toBe(0);
    await h.advance(60_000);
    expect(h.state.saves).toBe(0);
  });
});
