// Review H1: jobs must die when the app really exits (will-quit), not when a quit starts (before-quit): Cmd+Q with unsaved
// edits is cancelled by the close guard and the app, and its jobs, must live on.
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { installCancelOnQuit } from '../../../../src/main/jobs/cancel-on-quit';

describe('cancelOnQuit', () => {
  it('test_cancelOnQuit_before_quit_keeps_jobs_alive_and_will_quit_cancels_them_synchronously', () => {
    // Arrange
    const app = new EventEmitter();
    const cancelAll = vi.fn(() => Promise.resolve());
    installCancelOnQuit(app, { cancelAll });
    // Act + Assert: the quit may still be vetoed by a window, nothing is cancelled yet
    app.emit('before-quit');
    expect(cancelAll).not.toHaveBeenCalled();
    // Act + Assert: all windows are closed, the quit is certain; SIGTERM goes out before the handler returns
    app.emit('will-quit');
    expect(cancelAll).toHaveBeenCalledTimes(1);
  });

  it('test_cancelOnQuit_a_failing_cancelAll_does_not_throw_out_of_the_quit_handler', async () => {
    // Arrange
    const app = new EventEmitter();
    const warn = vi.fn();
    installCancelOnQuit(app, { cancelAll: () => Promise.reject(new Error('boom')) }, { warn });
    // Act + Assert
    expect(() => app.emit('will-quit')).not.toThrow();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    // the log carries the error name only, never the error object (its message may hold a path)
    expect(warn.mock.calls[0]?.[1]).toEqual({ code: 'Error' });
  });
});
