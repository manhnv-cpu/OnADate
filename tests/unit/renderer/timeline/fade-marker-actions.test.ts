// focusCrossfadeOf (P14f): selects the clip before the crossfade, then polls a few frames for the crossfade field the inspector mounts a moment later.
// The browser is replaced by a tiny fake: a frame queue (requestAnimationFrame), a document that finds (or not) the field and dispatches capture listeners.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { focusCrossfadeOf } from '../../../../src/renderer/features/timeline/fade-marker-actions';
import { projectStore } from '../../../../src/renderer/state/project-store';
import { makeFixture } from './timeline-fixtures';

type Listener = () => void;
interface Env {
  mount: () => void;
  field: { focus: ReturnType<typeof vi.fn> };
  runFrame: () => void;
  pendingFrames: () => number;
  queries: () => number;
  fire: (type: string) => void;
  /** Listeners still registered on the document, as (type, capture); removal must match the capture flag, like the real DOM. */
  live: () => Array<{ type: string; capture: boolean }>;
}

function installFakeBrowser(): Env {
  let nextId = 1;
  const frames = new Map<number, () => void>();
  let listeners: Array<{ type: string; fn: Listener; capture: boolean }> = [];
  const field = { focus: vi.fn() };
  let mounted = false;
  let queries = 0;
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) => {
    frames.set(nextId, cb);
    return nextId++;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  vi.stubGlobal('document', {
    querySelector: () => {
      queries += 1;
      return mounted ? field : null;
    },
    addEventListener: (type: string, fn: Listener, capture?: boolean) => void listeners.push({ type, fn, capture: capture === true }),
    removeEventListener: (type: string, fn: Listener, capture?: boolean) => {
      listeners = listeners.filter((l) => !(l.type === type && l.fn === fn && l.capture === (capture === true)));
    },
  });
  return {
    mount: () => void (mounted = true),
    field,
    runFrame: () => {
      const queued = [...frames.entries()];
      frames.clear();
      queued.forEach(([, cb]) => cb());
    },
    pendingFrames: () => frames.size,
    queries: () => queries,
    fire: (type) => [...listeners].filter((l) => l.type === type).forEach((l) => l.fn()),
    live: () => listeners.map(({ type, capture }) => ({ type, capture })),
  };
}

let env: Env;
const fixture = makeFixture();
beforeEach(() => {
  projectStore.load(fixture.project, null);
  env = installFakeBrowser();
});
afterEach(() => {
  env.fire('pointerdown'); // drop any poll a test left behind
  vi.unstubAllGlobals();
});

describe('focusCrossfadeOf', () => {
  it('test_focusCrossfadeOf_field_mounts_on_frame_5_selects_clip_and_focuses_it', () => {
    // Arrange
    focusCrossfadeOf(fixture.clipA.id);
    // Act: the field appears before the 5th frame
    for (let i = 0; i < 4; i++) env.runFrame();
    expect(env.field.focus).not.toHaveBeenCalled();
    env.mount();
    env.runFrame();
    // Assert
    expect(projectStore.getState().selection).toEqual({ kind: 'clip', id: fixture.clipA.id });
    expect(env.field.focus).toHaveBeenCalledTimes(1);
    expect(env.pendingFrames()).toBe(0);
    expect(env.live()).toEqual([]);
  });

  it('test_focusCrossfadeOf_field_never_mounts_gives_up_after_20_frames_without_throw_or_focus', () => {
    // Arrange / Act
    expect(() => {
      focusCrossfadeOf(fixture.clipA.id);
      for (let i = 0; i < 40; i++) env.runFrame();
    }).not.toThrow();
    // Assert: 20 looks at most, then no frame is left queued; the selection still happened
    expect(env.queries()).toBe(20);
    expect(env.pendingFrames()).toBe(0);
    expect(env.field.focus).not.toHaveBeenCalled();
    expect(projectStore.getState().selection).toEqual({ kind: 'clip', id: fixture.clipA.id });
    expect(env.live()).toEqual([]);
  });

  it.each(['pointerdown', 'focusin'])('test_focusCrossfadeOf_%s_elsewhere_while_polling_cancels_the_late_focus', (eventType) => {
    // Arrange: polling, the user clicks / focuses something else, then the field mounts
    focusCrossfadeOf(fixture.clipA.id);
    env.runFrame();
    // Act
    env.fire(eventType);
    env.mount();
    for (let i = 0; i < 3; i++) env.runFrame();
    // Assert: focus is not stolen back
    expect(env.field.focus).not.toHaveBeenCalled();
    expect(env.pendingFrames()).toBe(0);
    expect(env.live()).toEqual([]);
  });

  it('test_focusCrossfadeOf_second_call_cancels_the_first_poll', () => {
    // Arrange: two calls before the field exists
    focusCrossfadeOf(fixture.clipA.id);
    env.runFrame();
    focusCrossfadeOf(fixture.clipB.id);
    // Act
    env.mount();
    env.runFrame();
    // Assert: one poll was alive, so one focus; the last call's clip is selected
    expect(env.field.focus).toHaveBeenCalledTimes(1);
    expect(projectStore.getState().selection).toEqual({ kind: 'clip', id: fixture.clipB.id });
    expect(env.live()).toEqual([]); // the first call's two listeners were removed, the second call's removed when it found the field
  });

  it('test_focusCrossfadeOf_while_polling_registers_exactly_two_capture_listeners', () => {
    // Arrange / Act
    focusCrossfadeOf(fixture.clipA.id);
    // Assert: capture, so a pointerdown that a child (trim handle) stops is still seen
    expect(env.live()).toEqual([
      { type: 'pointerdown', capture: true },
      { type: 'focusin', capture: true },
    ]);
  });

  it('test_focusCrossfadeOf_second_call_while_polling_leaves_two_listeners_not_four', () => {
    // Arrange
    focusCrossfadeOf(fixture.clipA.id);
    // Act
    focusCrossfadeOf(fixture.clipB.id);
    // Assert
    expect(env.live()).toHaveLength(2);
  });
});
