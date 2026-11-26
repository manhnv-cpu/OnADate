// Loads the FROZEN spike project and exposes layout helpers (throwaway spike code).
export const US = 1e-6;

export async function loadProject() {
  const res = await fetch('spike-media://local/project/spike-project.json');
  if (!res.ok) throw new Error('project load failed ' + res.status);
  return res.json();
}

// media key -> proxy URL. Proxy files are named after the source file base name (IMG_8884.mp4).
export function proxyUrl(project, mediaKey) {
  const base = project.media[mediaKey].path.split('/').pop().replace(/\.[^.]+$/, '');
  const hq = new URLSearchParams(location.search).get('proxy') === 'hq'; // E3 fix round: 1080-high proxies
  return hq ? `spike-media://local/proxies-hq/${base}.mp4` : `spike-media://local/media/proxies/${base}.mp4`;
}

// fit=contain, integer pixels, centred. Export (wave 3) must use the same formula:
//   s = min(bw/vw, bh/vh); w = round(vw*s); h = round(vh*s); x = bx + floor((bw-w)/2); y = by + floor((bh-h)/2)
export function fitContain(vw, vh, bx, by, bw, bh) {
  const s = Math.min(bw / vw, bh / vh);
  const w = Math.round(vw * s);
  const h = Math.round(vh * s);
  return { x: bx + Math.floor((bw - w) / 2), y: by + Math.floor((bh - h) / 2), w, h };
}

// crossfade (xfade=fade): linear opacity of the incoming clip across [startUs, startUs+durUs]
export function incomingAlpha(project, clipId, tSec) {
  for (const tr of project.transitions) {
    if (tr.to !== clipId) continue;
    const p = (tSec - tr.startUs * US) / (tr.durUs * US);
    return Math.min(1, Math.max(0, p));
  }
  return 1;
}

export function activeClips(project, tSec) {
  const out = [];
  for (const tr of project.tracks) {
    for (const c of tr.clips) {
      const s = c.startUs * US;
      if (tSec >= s && tSec < s + c.durUs * US) out.push({ clip: c, track: tr });
    }
  }
  return out;
}

export function expectedClipTime(clip, tSec) {
  return clip.inUs * US + (tSec - clip.startUs * US);
}
