// SUSPEND_GAP_MS (5 s) and the dispose guard of startLimitTimers, on the fake clock (T-041 review M1, L3).
// The process-level sleep scenarios live in run-process-host-sleep.test.ts.
import { describe, expect, it, vi } from 'vitest';
import { startLimitTimers } from '../../../../src/main/ffmpeg/suspend-aware-timers';
import { FakeClock } from './fake-suspend-clock';

describe('startLimitTimers suspend threshold (SUSPEND_GAP_MS = 5 s)', () => {
  // [name, which limit, awake ms before the sleep, sleep ms, awake ms after the sleep, limit fires?]. Wall limit 10 s, watchdog 60 s.
  const cases = [
    ['test_startLimitTimers_4s_gap_does_not_extend_the_wall_clock_limit', 'wall', 3_000, 4_000, 4_000, true],
    ['test_startLimitTimers_6s_gap_extends_the_wall_clock_limit', 'wall', 3_000, 6_000, 4_000, false],
    ['test_startLimitTimers_4s_gap_does_not_rearm_the_watchdog', 'watchdog', 58_000, 4_000, 0, true],
    ['test_startLimitTimers_6s_gap_rearms_the_watchdog', 'watchdog', 58_000, 6_000, 0, false],
  ] as const;
  for (const [name, limit, before, gap, after, fires] of cases) {
    it(name, () => {
      // Arrange
      const fired = vi.fn();
      const fake = new FakeClock();
      startLimitTimers({ clock: fake, wallClockMs: limit === 'wall' ? 10_000 : 600_000, watchdogMs: limit === 'watchdog' ? 60_000 : undefined, onWallClock: limit === 'wall' ? fired : vi.fn(), onStalled: fired });
      // Act
      fake.advance(before);
      fake.sleep(gap);
      fake.advance(after);
      // Assert
      expect(fired).toHaveBeenCalledTimes(fires ? 1 : 0);
    });
  }
});

describe('startLimitTimers dispose', () => {
  it('test_startLimitTimers_armWatchdog_after_dispose_creates_no_timer', () => {
    // Arrange
    const fake = new FakeClock();
    const timers = startLimitTimers({ clock: fake, wallClockMs: 10_000, watchdogMs: 60_000, onWallClock: vi.fn(), onStalled: vi.fn() });
    timers.dispose();
    // Act: a late progress update after the process ended
    timers.armWatchdog();
    // Assert
    expect(fake.pending()).toBe(0);
  });
});
