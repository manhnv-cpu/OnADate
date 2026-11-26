// One <video> per timeline clip: arm/seek/play bookkeeping + requestVideoFrameCallback tracking.
import { US } from './project.js';

const FRAME = 1 / 30;
export const FRAME_TOL = FRAME + 0.003;

export class ClipVideo {
  constructor(clip, url, comp, audio) {
    this.clip = clip;
    this.inSec = clip.inUs * US;
    this.state = 'armed'; // armed (paused at inSec) | playing
    this.lastMedia = -1;  // mediaTime of the last frame presented (rVFC metadata)
    this.fresh = false;   // a new frame arrived since the last texture upload
    this.uploaded = false;
    this.rvfcCount = 0;
    this.waiter = null;
    this.tex = comp.createTexture();
    const v = document.createElement('video');
    v.className = 'vid';
    v.muted = false; // volumeDb -96 is applied as a (near-silent) gain, not element.muted: see report (30 Hz rAF mode)
    v.preload = 'auto';
    v.playsInline = true;
    v.src = url;
    document.body.appendChild(v);
    this.v = v;
    this.gainNode = v.muted ? null : audio.attachVideo(v);
  }

  async load() {
    const v = this.v;
    await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error(`video error ${v.error && v.error.code} ${v.src}`)); });
    this.vw = v.videoWidth; this.vh = v.videoHeight; // displayed size (rotation baked into the proxy)
    const cb = (_now, meta) => {
      this.lastMedia = meta.mediaTime;
      this.fresh = true;
      if (this.state === 'playing') this.rvfcCount++;
      const w = this.waiter;
      if (w && Math.abs(meta.mediaTime - w.expected) <= FRAME_TOL) { clearTimeout(w.timer); this.waiter = null; w.resolve({ ok: true }); }
      v.requestVideoFrameCallback(cb);
    };
    v.requestVideoFrameCallback(cb);
    await this.seekAndWait(this.inSec);
  }

  // set currentTime and resolve when a frame within one frame of `expected` is presented (rVFC)
  seekAndWait(expected, timeoutMs = 2000) {
    const v = this.v;
    if (!v.seeking && Math.abs(v.currentTime - expected) < 0.002 && Math.abs(this.lastMedia - expected) <= FRAME_TOL) {
      return Promise.resolve({ ok: true, instant: true });
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => { this.waiter = null; resolve({ ok: false, timeout: true }); }, timeoutMs);
      this.waiter = { expected, resolve, timer };
      v.currentTime = expected + 0.001; // nudge into the frame interval so the intended frame is chosen
    });
  }

  arm() {
    if (this.state === 'playing') this.v.pause();
    this.state = 'armed';
    this.uploaded = false;
    if (Math.abs(this.v.currentTime - this.inSec) > 0.01) this.v.currentTime = this.inSec;
  }
}
