// Frame statistics fed by the controller (AC-015, code review M-1): a wanted clip that delivers nothing is a drop, an empty
// timeline is a gap, a draw that fails is a drop. The renderer is a fake; the statistics are the real ones.
import { describe, expect, it } from 'vitest';
import { createHarness, settleMicrotasks } from './controller-fakes';

describe('playbackController frame statistics, stalls versus gaps (M-1)', () => {
  /** 60 animation frames at 30 fps slot spacing; `content` decides whether each draw uploaded a new frame. */
  async function run(h: ReturnType<typeof createHarness>, content: (k: number) => number[]): Promise<void> {
    h.behave.resumeNow = true;
    h.controller.play();
    await settleMicrotasks();
    for (let k = 0; k <= 60; k++) {
      h.clock.setNow(Math.round((k * 1_000_000) / 30) + 1_000); // 1 ms into slot k: every slot gets a tick
      h.behave.contentUs = content(k);
      h.frame();
      await settleMicrotasks();
    }
  }

  it('test_playbackController_stats_wanted_clip_that_never_delivers_a_frame_is_counted_as_dropped', async () => {
    // Arrange: a clip is wanted all the time, its element never produces new content
    const h = createHarness();
    h.behave.wanted = ['clip'];
    // Act
    await run(h, () => []);
    // Assert
    expect(h.stats.snapshot()).toMatchObject({ presented: 0, dropped: 60 });
  });

  it('test_playbackController_stats_nothing_wanted_is_a_gap_and_drops_nothing', async () => {
    // Arrange: the playhead is over empty timeline
    const h = createHarness();
    h.behave.wanted = [];
    // Act
    await run(h, () => []);
    // Assert
    expect(h.stats.snapshot().dropped).toBe(0);
  });

  it('test_playbackController_stats_a_draw_that_rejects_is_counted_as_dropped_even_over_a_gap', async () => {
    // Arrange: nothing wanted, but every draw fails
    const h = createHarness();
    h.behave.wanted = [];
    h.behave.drawRejects = true;
    h.behave.resumeNow = true;
    h.controller.play();
    await settleMicrotasks();
    // Act: 30 failing frames, fewer than the persistent-failure limit
    for (let k = 0; k <= 30; k++) {
      h.clock.setNow(Math.round((k * 1_000_000) / 30) + 1_000); // 1 ms into slot k: every slot gets a tick
      h.frame();
      await settleMicrotasks();
      await settleMicrotasks();
    }
    // Assert
    expect(h.stats.snapshot()).toMatchObject({ presented: 0, dropped: 30 });
  });
});
