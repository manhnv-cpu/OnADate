// Web Audio: background music + master clock = AudioContext.currentTime (throwaway spike code).
// MASTER_GAIN only lowers the speaker volume for whoever is sitting next to the Mac; it does not
// change timing. The -12 dB music gain from the project JSON is applied before it.
const MASTER_GAIN = 0.15;

export class AudioClock {
  async init(musicUrl, gainDb) {
    this.ctx = new AudioContext({ latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = MASTER_GAIN;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 10 ** (gainDb / 20);
    this.musicGain.connect(this.master);
    const res = await fetch(musicUrl);
    this.musicBuf = await this.ctx.decodeAudioData(await res.arrayBuffer());
    this.src = null;
  }

  // route a <video> element's audio through a per-clip gain node
  attachVideo(videoEl) {
    const node = this.ctx.createGain();
    this.ctx.createMediaElementSource(videoEl).connect(node);
    node.connect(this.master);
    return node;
  }

  async start(rate) {
    if (this.ctx.state !== 'running') await this.ctx.resume();
    this.stop();
    this.src = this.ctx.createBufferSource();
    this.src.buffer = this.musicBuf;
    this.src.loop = true;
    this.src.playbackRate.value = rate;
    this.src.connect(this.musicGain);
    this.t0 = this.ctx.currentTime;
    this.src.start(this.t0);
  }

  // timeline seconds elapsed on the audio clock
  now(rate) { return (this.ctx.currentTime - this.t0) * rate; }

  stop() {
    if (this.src) { try { this.src.stop(); } catch { /* already stopped */ } this.src.disconnect(); this.src = null; }
  }
}
