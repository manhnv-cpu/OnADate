// The cache rules of the preview's still frames (phase 09a review M5): what identifies a picture, which pictures survive eviction and
// what dispose releases. Scheduling rules (redraw, ensure, failed decode) are in still-frames-scheduling.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stillKey } from '../../../../src/renderer/preview-engine/still-frames';
import type { StillRequest } from '../../../../src/renderer/preview-engine/still-frames';
import { S, asset, req, setup } from './still-frames-harness';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('stillFrames identity of a picture', () => {
  it('test_stillFrames_same_source_time_at_another_size_is_another_picture', async () => {
    // Arrange: the 1080p picture is cached
    const { stills, fetch, answer } = setup();
    stills.want([req(S)], () => undefined);
    await vi.advanceTimersByTimeAsync(200);
    await answer(0);
    // Act: a capture at 1280x720 asks for the same source time
    const served = stills.get(req(S, { width: 1280, height: 720 }));
    const done = stills.ensure([req(S, { width: 1280, height: 720 })]);
    await vi.advanceTimersByTimeAsync(0);
    // Assert: the 1080p picture is not served for it, a decode at its size is asked for
    expect(served).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fetch.mock.calls[1]?.[0]).toMatchObject({ width: 1280, height: 720 });
    await answer(1);
    await done;
  });

  it('test_stillFrames_relinked_file_with_the_same_asset_id_is_another_picture', () => {
    // Arrange: the same asset id and source time, but the file behind it changed (another fingerprint)
    const relinked = { ...asset, fingerprint: { ...asset.fingerprint, headTailSha256: 'b'.repeat(64) } };
    // Act
    const before = stillKey(req(S));
    const after = stillKey(req(S, { asset: relinked }));
    // Assert
    expect(after).not.toBe(before);
  });

  it.each([
    ['asset id', (r: StillRequest): StillRequest => ({ ...r, asset: { ...r.asset, id: '00000000-0000-4000-8000-0000000000ff' } })],
    ['source time', (r: StillRequest): StillRequest => ({ ...r, sourceUs: r.sourceUs + 1 })],
    ['width', (r: StillRequest): StillRequest => ({ ...r, width: 1280 })],
    ['height', (r: StillRequest): StillRequest => ({ ...r, height: 720 })],
  ])('test_stillFrames_key_changes_with_%s', (_name, change) => {
    // Arrange / Act / Assert
    expect(stillKey(change(req(S)))).not.toBe(stillKey(req(S)));
  });
});

describe('stillFrames eviction and release', () => {
  it('test_stillFrames_pictures_of_the_current_layer_set_are_never_closed_even_over_the_cap', async () => {
    // Arrange: cap 2 but three layers are on screen at once
    const { stills, made, answer } = setup(2);
    const set = [req(1 * S), req(2 * S), req(3 * S)];
    // Act
    stills.want(set, () => undefined);
    await vi.advanceTimersByTimeAsync(200);
    for (const i of [0, 1, 2]) await answer(i);
    // Assert: the cap yields to what the screen needs (a closed bitmap would be drawn as nothing)
    expect(made.map((b) => b.close.mock.calls.length)).toEqual([0, 0, 0]);
    expect(set.map((r) => stills.get(r) !== undefined)).toEqual([true, true, true]);
  });

  it('test_stillFrames_picture_stored_twice_under_one_key_closes_the_replaced_bitmap_once', async () => {
    // Arrange: two layers that show the same source frame at the same size (same key) in one want
    const { stills, made, answer } = setup();
    // Act
    stills.want([req(S), req(S)], () => undefined);
    await vi.advanceTimersByTimeAsync(200);
    await answer(0);
    await answer(1);
    // Assert: the first bitmap was replaced by the second and released, the second is the cached one
    expect(made[0]?.close).toHaveBeenCalledTimes(1);
    expect(made[1]?.close).not.toHaveBeenCalled();
    expect(stills.get(req(S))).toBe(made[1]);
  });

  it('test_stillFrames_dispose_closes_every_cached_bitmap_and_forgets_them', async () => {
    // Arrange: two pictures cached
    const { stills, made, answer, fetch } = setup();
    for (const [i, us] of [1 * S, 2 * S].entries()) {
      stills.want([req(us)], () => undefined);
      await vi.advanceTimersByTimeAsync(200);
      await answer(i);
    }
    // Act
    stills.dispose();
    stills.want([req(3 * S)], () => undefined);
    await vi.advanceTimersByTimeAsync(1_000);
    // Assert
    expect(made.map((b) => b.close.mock.calls.length)).toEqual([1, 1]);
    expect(stills.get(req(1 * S))).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(2); // nothing is fetched after dispose
  });
});
