// Web Audio side of the preview: every pooled `<video>` is routed through its own GainNode into one master bus, so the
// element's volume never fights the mix (a muted element runs on the wall clock and drifts, P00 spike finding 2) and the
// audio clock (AudioContext.currentTime) is the master clock of playback. A MediaElementAudioSourceNode can be created
// only once per element, hence one node pair per pooled element for its whole life.

/** Time constant of the gain ramp: reaches ~63% of a change in 10 ms, ~99% in 46 ms. */
const GAIN_SMOOTHING_S = 0.01;

interface Chain {
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  last: number;
}

export interface AudioEngine {
  /** Routes `el` into the graph (idempotent). Its gain starts at 0. */
  attach(el: HTMLMediaElement): void;
  detach(el: HTMLMediaElement): void;
  setGain(el: HTMLMediaElement, linear: number): void;
  /** Resolves when the context runs (true) or could not be resumed (false). */
  resume(): Promise<boolean>;
  /** Monotonic seconds: AudioContext.currentTime, or the wall clock when no context exists. */
  timeSeconds(): number;
  state(): string;
  sourceCount(): number;
  dispose(): void;
}

export function createAudioEngine(): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  const chains = new Map<HTMLMediaElement, Chain>();
  let disposed = false;

  function context(): AudioContext | null {
    if (ctx) return ctx;
    if (disposed) return null; // a step that outlived dispose() must not open a new audio device
    try {
      ctx = new AudioContext({ latencyHint: 'interactive', sampleRate: 48_000 });
      master = ctx.createGain();
      master.connect(ctx.destination);
    } catch {
      ctx = null; // no audio device: the preview still plays, on the wall clock, silent
    }
    return ctx;
  }

  return {
    attach(el) {
      const c = context();
      if (!c || !master || chains.has(el)) return;
      const source = c.createMediaElementSource(el);
      const gain = c.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(master);
      chains.set(el, { source, gain, last: 0 });
    },
    detach(el) {
      const chain = chains.get(el);
      if (!chain) return;
      chain.source.disconnect();
      chain.gain.disconnect();
      chains.delete(el);
    },
    setGain(el, linear) {
      const chain = chains.get(el);
      if (!chain || !ctx || chain.last === linear) return;
      chain.last = linear;
      chain.gain.gain.setTargetAtTime(linear, ctx.currentTime, GAIN_SMOOTHING_S); // a fade must not step at frame rate (D4)
    },
    async resume() {
      const c = context();
      if (!c) return false;
      const running = (): boolean => (c.state as string) === 'running'; // state changes while resume() is pending
      if (running()) return true;
      try {
        await c.resume();
      } catch {
        return false;
      }
      return running();
    },
    timeSeconds: () => (ctx ? ctx.currentTime : performance.now() / 1000),
    state: () => ctx?.state ?? 'none',
    sourceCount: () => chains.size,
    dispose() {
      disposed = true;
      for (const el of [...chains.keys()]) this.detach(el);
      const closing = ctx;
      ctx = null;
      master = null;
      if (closing && closing.state !== 'closed') void closing.close();
    },
  };
}
