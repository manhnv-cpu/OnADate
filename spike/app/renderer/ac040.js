// AC-040 prototype (throwaway): open a 200-clip / 60 min project (read + parse + validate + index + build 200 DOM
// blocks + first paint) and drag a clip block with snapping, measuring pointer event -> paint latency.
const PX_PER_SEC = 4;
const SNAP_PX = 8;
const US = 1e-6;

function fail(msg) { throw new Error('invalid project: ' + msg); }
const isInt = (n) => Number.isInteger(n);

export function validate(p) {
  if (p.schemaVersion !== 0) fail('schemaVersion');
  if (!isInt(p.canvas?.width) || !isInt(p.canvas?.height) || p.canvas.width <= 0 || p.canvas.height <= 0) fail('canvas');
  if (!isInt(p.durationUs) || p.durationUs <= 0) fail('durationUs');
  const ids = new Set();
  for (const tr of p.tracks) {
    if (typeof tr.id !== 'string' || !isInt(tr.z)) fail('track ' + tr.id);
    let prevEnd = 0;
    const sorted = [...tr.clips].sort((a, b) => a.startUs - b.startUs);
    for (const c of sorted) {
      if (ids.has(c.id)) fail('duplicate clip id ' + c.id);
      ids.add(c.id);
      if (!p.media[c.media]) fail('unknown media ' + c.media);
      if (!isInt(c.inUs) || c.inUs < 0 || !isInt(c.startUs) || c.startUs < 0 || !isInt(c.durUs) || c.durUs <= 0) fail('clip times ' + c.id);
      if (!['contain', 'cover'].includes(c.fit)) fail('fit ' + c.id);
      if (c.startUs < prevEnd) fail('overlap ' + c.id);
      prevEnd = c.startUs + c.durUs;
    }
  }
  for (const t of p.transitions) if (!ids.has(t.from) || !ids.has(t.to)) fail('transition ' + t.id);
  for (const x of p.texts) if (typeof x.text !== 'string' || x.endUs <= x.startUs) fail('text ' + x.id);
}

export function buildIndex(p) {
  const byId = new Map();
  const edges = []; // sorted clip edges (us) over all tracks, for snapping
  const trackStarts = p.tracks.map((tr) => {
    const s = [...tr.clips].sort((a, b) => a.startUs - b.startUs);
    for (const c of s) { byId.set(c.id, c); edges.push(c.startUs, c.startUs + c.durUs); }
    return Float64Array.from(s.map((c) => c.startUs));
  });
  edges.sort((a, b) => a - b);
  return { byId, trackStarts, edges };
}

const postPaint = () => new Promise((res) => requestAnimationFrame(() => { const ch = new MessageChannel(); ch.port1.onmessage = () => res(performance.now()); ch.port2.postMessage(0); }));

function buildDom(p) {
  const ruler = document.getElementById('ruler');
  const tracksEl = document.getElementById('tracks');
  const total = p.durationUs * US;
  document.getElementById('timeline').style.width = `${Math.ceil(total * PX_PER_SEC)}px`;
  const rf = document.createDocumentFragment();
  for (let s = 0; s <= total; s += 10) { const d = document.createElement('div'); d.className = 'tick'; d.style.left = `${s * PX_PER_SEC}px`; d.textContent = `${s}s`; rf.appendChild(d); }
  ruler.replaceChildren(rf);
  const tf = document.createDocumentFragment();
  for (const tr of p.tracks) {
    const row = document.createElement('div'); row.className = 'track'; row.dataset.track = tr.id;
    for (const c of tr.clips) {
      const el = document.createElement('div');
      el.className = 'clip'; el.dataset.id = c.id; el.dataset.track = tr.id;
      const w = Math.max(2, c.durUs * US * PX_PER_SEC);
      el.style.left = `${c.startUs * US * PX_PER_SEC}px`; el.style.width = `${w}px`;
      const th = document.createElement('div'); th.className = 'thumbs';
      for (let i = 0; i < Math.min(12, Math.floor(w / 40)); i++) th.appendChild(document.createElement('i'));
      const lb = document.createElement('b'); lb.textContent = `${c.id} ${c.media}`;
      el.append(th, lb); row.appendChild(el);
    }
    tf.appendChild(row);
  }
  tracksEl.replaceChildren(tf);
}

let lat = [];
let state = null;
let index = null;
let project = null;

function snap(startUs, durUs, selfId) {
  const cand = [startUs, startUs + durUs];
  let best = null; let bestD = SNAP_PX / PX_PER_SEC / US;
  for (const tr of project.tracks) for (const c of tr.clips) {
    if (c.id === selfId) continue;
    for (const e of [c.startUs, c.startUs + c.durUs]) {
      for (let k = 0; k < 2; k++) { const d = Math.abs(cand[k] - e); if (d < bestD) { bestD = d; best = e - (k === 1 ? durUs : 0); } }
    }
  }
  return best === null ? startUs : best;
}

document.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.clip');
  if (!el) return;
  el.setPointerCapture(e.pointerId);
  const c = index.byId.get(el.dataset.id);
  state = { el, c, x0: e.clientX, id: e.pointerId };
  el.classList.add('drag');
});
document.addEventListener('pointermove', (e) => {
  if (!state) return;
  const h0 = performance.now();
  const dxUs = ((e.clientX - state.x0) / PX_PER_SEC) / US;
  const ns = Math.max(0, snap(Math.round(state.c.startUs + dxUs), state.c.durUs, state.c.id));
  state.el.style.transform = `translateX(${(ns - state.c.startUs) * US * PX_PER_SEC}px)`;
  const ts = e.timeStamp;
  postPaint().then((done) => lat.push({ fromEvent: done - ts, fromHandler: done - h0 }));
});
document.addEventListener('pointerup', () => { if (state) { state.el.classList.remove('drag'); state = null; } });

window.ac040 = {
  async open(url = 'spike-media://local/media/ac040-project-200clips.json') {
    document.getElementById('tracks').replaceChildren();
    await new Promise((r) => setTimeout(r, 50));
    const t0 = performance.now();
    const text = await (await fetch(url)).text();
    const t1 = performance.now();
    project = JSON.parse(text);
    const t2 = performance.now();
    validate(project);
    const t3 = performance.now();
    index = buildIndex(project);
    const t4 = performance.now();
    buildDom(project);
    const t5 = performance.now();
    const t6 = await postPaint();
    return { clips: index.byId.size, bytes: text.length, readMs: t1 - t0, parseMs: t2 - t1, validateMs: t3 - t2, indexMs: t4 - t3, domMs: t5 - t4, paintMs: t6 - t5, openMs: t6 - t0, domNodes: document.getElementsByTagName('*').length };
  },
  reset() { lat = []; },
  latencies() { return lat; },
  center(trackIdx, idx) {
    const c = project.tracks[trackIdx].clips[idx];
    const el = document.querySelector(`.clip[data-id="${c.id}"]`);
    document.getElementById('scroller').scrollLeft = Math.max(0, c.startUs * US * PX_PER_SEC - 200);
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  },
};
