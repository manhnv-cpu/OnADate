// Preview player: N <video> + WebGL2 compositor + canvas-text layers + Web Audio master clock.
// Throwaway spike code (P00 steps 8-11).
import { US, proxyUrl, fitContain, incomingAlpha, activeClips, expectedClipTime } from './project.js';
import { createCompositor } from './gl-compositor.js';
import { rasterizeAllAndSave } from './text-raster.js';
import { AudioClock } from './audio-clock.js';
import { ClipVideo } from './clip-video.js';

const FRAME = 1 / 30;
// A/V sync tuning (tunable at runtime via window.spike.player.opts).
// BEFORE the step-11 optimisation round: { nudgeMax: 0.1, nudgeGain: 1, deadbandFrames: 1, hardSeekSec: 0.25 } plus c3 as element.muted.
// AFTER: no playbackRate nudging (it made the decoder drop frames), hard re-seek at >= 0.12 s, every video (also -96 dB c3) goes
// through WebAudio so all <video> are audio-clocked.
// lagFrames: a slot counts as presented when each active video shows a frame within +-lagFrames of the audio clock.
const DEFAULT_OPTS = { nudgeMax: 0, nudgeGain: 1, deadbandFrames: 1.5, hardSeekSec: 0.12, lagFrames: 2 };
const pct = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

export class Player {
  constructor(project, canvas) {
    this.project = project;
    this.canvas = canvas;
    this.W = project.canvas.width; this.H = project.canvas.height;
    this.dur = project.durationUs * US;
    this.comp = createCompositor(canvas);
    this.audio = new AudioClock();
    this.cv = {};
    this.textTex = {};
    this.opts = { ...DEFAULT_OPTS };
  }

  async init() {
    const p = this.project;
    await this.audio.init('spike-media://local/media/music.m4a', p.music.gainDb);
    const bitmaps = await rasterizeAllAndSave(p);
    for (const t of p.texts) {
      this.textTex[t.id] = this.comp.createTexture();
      this.comp.upload(this.textTex[t.id], bitmaps[t.id], true); // canvas 2D is premultiplied
    }
    for (const tr of p.tracks) for (const c of tr.clips) this.cv[c.id] = new ClipVideo(c, proxyUrl(p, c.media), this.comp, this.audio);
    await Promise.all(Object.values(this.cv).map((c) => c.load()));
  }

  // opacity of a clip at t (incoming: linear 0..1; outgoing audio: 1-p)
  audioFactor(clip, t) {
    const out = this.project.transitions.find((tr) => tr.from === clip.id);
    if (out) return 1 - incomingAlpha(this.project, out.to, t);
    return incomingAlpha(this.project, clip.id, t);
  }

  drawFrame(t, force) {
    const { comp, W, H } = this;
    comp.clear();
    const act = activeClips(this.project, t).sort((a, b) => a.track.z - b.track.z);
    for (const { clip, track } of act) {
      const cv = this.cv[clip.id];
      if (this.counting && cv.lastMedia !== cv.lastDrawn) { cv.lastDrawn = cv.lastMedia; cv.drawn++; } // distinct video frames that reached the canvas
      if (force || cv.fresh || !cv.uploaded) { comp.upload(cv.tex, cv.v, false); cv.fresh = false; cv.uploaded = true; }
      if (track.z === 0) {
        const content = fitContain(cv.vw, cv.vh, 0, 0, W, H);
        comp.draw(cv.tex, { x: 0, y: 0, w: W, h: H }, content, incomingAlpha(this.project, clip.id, t), 1);
      } else {
        const b = clip.box;
        const content = fitContain(cv.vw, cv.vh, b.x, b.y, b.w, b.h);
        comp.draw(cv.tex, content, content, 1, 0);
      }
    }
    const full = { x: 0, y: 0, w: W, h: H };
    for (const tx of this.project.texts) {
      if (t >= tx.startUs * US && t < tx.endUs * US) comp.draw(this.textTex[tx.id], full, full, 1, 0);
    }
  }

  // keep each <video> in step with the audio clock; returns nothing, mutates stats
  syncVideos(t, rate, st) {
    for (const { clip, track } of [].concat(...this.project.tracks.map((tr) => tr.clips.map((c) => ({ clip: c, track: tr }))))) {
      const cv = this.cv[clip.id];
      const s = clip.startUs * US;
      const active = t >= s && t < s + clip.durUs * US;
      if (!active) { if (cv.state === 'playing') cv.arm(); continue; }
      const expected = expectedClipTime(clip, t);
      if (cv.state === 'armed') { cv.v.playbackRate = rate; cv.v.play().catch(() => {}); cv.state = 'playing'; continue; }
      const drift = cv.v.currentTime - expected;
      const ad = Math.abs(drift);
      st.maxDriftMs = Math.max(st.maxDriftMs, ad * 1000);
      const o = this.opts;
      if (ad >= o.hardSeekSec) { cv.v.currentTime = expected; st.hardSeeks++; }
      else if (ad > FRAME * o.deadbandFrames) { cv.v.playbackRate = rate * (1 - Math.max(-o.nudgeMax, Math.min(o.nudgeMax, drift * o.nudgeGain))); st.nudges++; }
      else if (cv.v.playbackRate !== rate) cv.v.playbackRate = rate;
      if (cv.gainNode) cv.gainNode.gain.value = 10 ** (clip.volumeDb / 20) * this.audioFactor(clip, t);
    }
  }

  // every active clip shows a frame within [-1, +2] frames of where it should be
  framesOk(t) {
    const act = activeClips(this.project, t);
    if (!act.length) return false;
    return act.every(({ clip }) => {
      const lag = expectedClipTime(clip, t) - this.cv[clip.id].lastMedia;
      return lag >= -this.opts.lagFrames * FRAME - 0.004 && lag <= this.opts.lagFrames * FRAME + 0.004;
    });
  }

  async armAll() {
    await Promise.all(Object.values(this.cv).map((c) => { c.arm(); return c.seekAndWait(c.inSec); }));
  }

  // E1: play `timelineSec` of timeline time at `rate` x speed (timeline loops every project duration).
  async runPlayback({ rate = 1, timelineSec = 60 } = {}) {
    await this.armAll();
    const N = Math.floor(timelineSec * 30);
    const slotOk = new Uint8Array(N);
    const intervals = []; const js = [];
    const st = { maxDriftMs: 0, hardSeeks: 0, nudges: 0, stalls: [], badLags: [], tJumps: [] };
    this.lastT = undefined;
    this.counting = true;
    for (const c of Object.values(this.cv)) { c.drawn = 0; c.lastDrawn = -1; c.rvfcCount = 0; c.droppedBase = c.v.getVideoPlaybackQuality().droppedVideoFrames; }
    await this.audio.start(rate);
    const wall0 = performance.now();
    return new Promise((resolve) => {
      let last = 0; let raf = 0;
      const tick = (ts) => {
        const c0 = performance.now();
        const T = this.audio.now(rate);
        if (T >= timelineSec) return this.finishRun(resolve, { rate, timelineSec, N, slotOk, intervals, js, st, wall0, raf });
        const t = T % this.dur;
        this.syncVideos(t, rate, st);
        this.drawFrame(t, false);
        const k = Math.floor(T * 30);
        if (k < N && !slotOk[k]) {
          if (this.framesOk(t)) slotOk[k] = 1;
          else if (st.badLags.length < 40) st.badLags.push({ T: +T.toFixed(2), lagMs: activeClips(this.project, t).map((a) => Math.round(1000 * (expectedClipTime(a.clip, t) - this.cv[a.clip.id].lastMedia))), driftMs: activeClips(this.project, t).map((a) => Math.round(1000 * (this.cv[a.clip.id].v.currentTime - expectedClipTime(a.clip, t)))) });
        }
        if (this.lastT !== undefined && T - this.lastT > 1 / 30 * rate && st.tJumps.length < 20) st.tJumps.push({ T: +T.toFixed(3), dtMs: +((T - this.lastT) * 1000).toFixed(1), rafMs: +(ts - last).toFixed(1) });
        this.lastT = T;
        if (last) { intervals.push(ts - last); if (ts - last > 33.5) st.stalls.push({ T: +T.toFixed(2), ms: +(ts - last).toFixed(1) }); }
        last = ts; raf++;
        js.push(performance.now() - c0);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  finishRun(resolve, r) {
    const wallSec = (performance.now() - r.wall0) / 1000;
    this.audio.stop();
    this.counting = false;
    // frame loss between decoder and canvas: expected content frames per clip = loops * clip seconds * 30
    const loops = r.timelineSec / this.dur;
    let expF = 0; let drawnF = 0;
    const perClip = {};
    for (const [id, c] of Object.entries(this.cv)) {
      const e = Math.round(loops * c.clip.durUs * US * 30);
      expF += e; drawnF += Math.min(c.drawn, e);
      perClip[id] = { expected: e, delivered: c.rvfcCount, drawn: c.drawn };
    }
    for (const c of Object.values(this.cv)) if (c.state === 'playing') c.arm();
    let ok = 0; for (let i = 0; i < r.N; i++) ok += r.slotOk[i];
    // missed slots grouped per timeline second (only seconds with misses) to see whether drops are startup, seams or steady
    const missBySec = {};
    for (let i = 0; i < r.N; i++) if (!r.slotOk[i]) { const s = Math.floor(i / 30); missBySec[s] = (missBySec[s] || 0) + 1; }
    r.st.stalls = r.st.stalls.slice(0, 30);
    const med = pct(r.intervals, 0.5);
    resolve({
      rate: r.rate, timelineSec: r.timelineSec, wallSec,
      frameLossPct: (100 * (expF - drawnF)) / expF, drawnFps: (drawnF / expF) * 30 * r.rate, // effective presented content fps = nominal content fps (30*rate) x fraction of frames that reached the canvas frames: perClip,
      missBySec, expectedSlots: r.N, okSlots: ok, dropPct: (100 * (r.N - ok)) / r.N,
      presentedFps: ok / wallSec, expectedFps: 30 * r.rate,
      rafCount: r.raf, rafHz: r.raf / wallSec,
      rafIntervalMs: { p50: med, p95: pct(r.intervals, 0.95), p99: pct(r.intervals, 0.99), max: Math.max(...r.intervals) },
      rafAt30HzPct: (100 * r.intervals.filter((x) => x > 28 && x < 40).length) / r.intervals.length, // share of rAF intervals ~33 ms
      rafOver2xMedian: r.intervals.filter((x) => x > 2 * med).length,
      jsMsPerFrame: { mean: r.js.reduce((a, b) => a + b, 0) / r.js.length, p95: pct(r.js, 0.95), max: Math.max(...r.js) },
      sync: r.st,
      rvfc: Object.fromEntries(Object.entries(this.cv).map(([id, c]) => [id, c.rvfcCount])),
      decoderDropped: Object.fromEntries(Object.entries(this.cv).map(([id, c]) => [id, c.v.getVideoPlaybackQuality().droppedVideoFrames - c.droppedBase])),
      opts: { ...this.opts },
      dpr: window.devicePixelRatio, canvas: `${this.W}x${this.H}`, innerWidth: window.innerWidth,
    });
  }

  // E2 / capture: paused seek of the whole timeline to T seconds; resolves after the frame is drawn + painted
  async seekTo(T) {
    const t0 = performance.now();
    const t = T % this.dur;
    const act = new Set(activeClips(this.project, t).map((a) => a.clip.id));
    const waits = [];
    for (const [id, cv] of Object.entries(this.cv)) {
      if (act.has(id)) {
        if (cv.state === 'playing') { cv.v.pause(); cv.state = 'armed'; }
        waits.push(cv.seekAndWait(expectedClipTime(cv.clip, t)));
      } else cv.arm();
    }
    const res = await Promise.all(waits);
    const tFrames = performance.now();
    this.drawFrame(t, true);
    await new Promise((r) => requestAnimationFrame(r));
    return { ms: performance.now() - t0, msToFrames: tFrames - t0, ok: res.every((x) => x.ok), instant: res.some((x) => x.instant) };
  }

  async randomSeeks(n, seed) {
    let s = seed >>> 0;
    const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const out = [];
    for (let i = 0; i < n; i++) {
      const T = Math.floor(rnd() * this.dur * 30) / 30; // frame-aligned
      const r = await this.seekTo(T);
      out.push({ T, ...r });
      await new Promise((r2) => setTimeout(r2, 50)); // idle gap between user seeks
    }
    return out;
  }

  // render-only throughput: scene at t=9.5 (3 videos + crossfade + 2 texts), forced re-upload + draw + gl.finish, no vsync
  async renderOnly(sec) {
    await this.seekTo(9.5);
    const per = [];
    const end = performance.now() + sec * 1000;
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        const a = performance.now();
        this.drawFrame(9.5, true); this.comp.gl.finish();
        per.push(performance.now() - a);
        if (performance.now() < end) ch.port2.postMessage(0); else resolve({ iterations: per.length, fps: per.length / sec, msP50: pct(per, 0.5), msP95: pct(per, 0.95), msMax: Math.max(...per) });
      };
      ch.port2.postMessage(0);
    });
  }

  // 1920x1080 PNG (base64) of the preview at T seconds, for SSIM (wave 3)
  async capture(T) {
    const r = await this.seekTo(T);
    this.drawFrame(T % this.dur, true);
    const blob = await new Promise((res) => this.canvas.toBlob(res, 'image/png')); // snapshot is taken synchronously
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let bin = ''; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { seek: r, png: btoa(bin) };
  }
}
