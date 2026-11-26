// Audio engine lifecycle with a stand-in AudioContext (M2 of the code review: a step that outlives dispose() must not open
// a new audio device).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudioEngine } from '../../../../src/renderer/preview-engine/audio-engine';

let created = 0;
class FakeAudioContext {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  constructor() {
    created += 1;
  }
  createGain() {
    return { gain: { value: 0, setValueAtTime: () => undefined }, connect: (n: unknown) => n, disconnect: () => undefined };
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
});
