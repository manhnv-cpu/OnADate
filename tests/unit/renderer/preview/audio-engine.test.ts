// Audio engine lifecycle with a stand-in AudioContext (M2 of the code review: a step that outlives dispose() must not open
// a new audio device).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from '../../../../src/renderer/preview-engine/audio-engine';

let created = 0;
let ramps: unknown[][] = [];
let steps: unknown[][] = [];
class FakeAudioContext {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  constructor() {
    created += 1;
  }
  createGain() {
    const gain = {
      value: 0,
      setValueAtTime: (...args: unknown[]) => void steps.push(args),
      setTargetAtTime: (...args: unknown[]) => void ramps.push(args),
    };
    return { gain, connect: (n: unknown) => n, disconnect: () => undefined };
  }
  createMediaElementSource() {
    return { connect: (n: unknown) => n, disconnect: () => undefined };
  }
  resume() {
    this.state = 'running';
    return Promise.resolve();
  }
  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

beforeEach(() => {
  created = 0;
  ramps = [];
  steps = [];
  vi.stubGlobal('AudioContext', FakeAudioContext);
});
afterEach(() => vi.unstubAllGlobals());

describe('audioEngine', () => {
  it('test_audioEngine_resume_opens_one_context_and_reports_running', async () => {
    // Arrange
    const audio = createAudioEngine();
    // Act
    const running = await audio.resume();
    // Assert
    expect([running, created, audio.state()]).toEqual([true, 1, 'running']);
  });

  it('test_audioEngine_resume_and_attach_after_dispose_open_no_new_context', async () => {
    // Arrange
    const audio = createAudioEngine();
    await audio.resume();
    audio.dispose();
    // Act
    const running = await audio.resume();
    audio.attach({} as HTMLMediaElement);
    // Assert: still the one context from before dispose, nothing leaked
    expect(running).toBe(false);
    expect(created).toBe(1);
    expect(audio.sourceCount()).toBe(0);
    expect(audio.state()).toBe('none');
  });

  it('test_audioEngine_setGain_ramps_with_10ms_time_constant', () => {
    // Arrange: one attached element (the stand-in context's time is 0)
    const audio = createAudioEngine();
    const el = {} as HTMLMediaElement;
    audio.attach(el);
    // Act: gain goes to 0.5, a repeat of the same value, then to 0.25
    audio.setGain(el, 0.5);
    audio.setGain(el, 0.5);
    audio.setGain(el, 0.25);
    // Assert: a smoothed ramp (time constant 10 ms) instead of a step per frame; an unchanged gain is not scheduled again
    expect(ramps).toEqual([[0.5, 0, 0.01], [0.25, 0, 0.01]]);
    expect(steps).toEqual([]);
  });
});
