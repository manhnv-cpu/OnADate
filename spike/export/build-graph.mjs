#!/usr/bin/env node
// THROWAWAY spike (P00 steps 12/14/15). Generates a filter_complex graph file + a runnable command script.
//   node build-graph.mjs project --repeat 1  --name e3-20s            (the frozen 20 s shared project x repeat)
//   node build-graph.mjs clips   --n 50 --join xfade|concat --name e6-50   (E6: N sequential 1080p clips)
// Outputs (git-ignored) in out/: <name>.graph.txt, <name>.cmd.sh, <name>.mp4 (when cmd.sh is run)
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SPIKE = resolve(HERE, '..')
const FFMPEG = `${SPIKE}/ffmpeg/out/bin/ffmpeg`
const OUT = `${HERE}/out`
const [mode, ...rest] = process.argv.slice(2)
const opt = (k, d) => { const i = rest.indexOf(`--${k}`); return i < 0 ? d : rest[i + 1] }
const name = opt('name', mode)
const q = opt('quality', '60')
const proj = JSON.parse(readFileSync(`${SPIKE}/project/spike-project.json`, 'utf8'))
const { width: W, height: H } = proj.canvas
const media = (id) => proj.media[id].path
const sec = (us) => us / 1e6
const inputs = [] // { opts: string[], path }
const addInput = (opts, path) => inputs.push({ opts, path }) - 1
// display size (rotation applied) via ffprobe; cached
const dispCache = {}
function display(id) {
  if (dispCache[id]) return dispCache[id]
  const j = JSON.parse(execFileSync(`${SPIKE}/ffmpeg/out/bin/ffprobe`, ['-v', 'error', '-select_streams', 'v:0', '-show_entries',
    'stream=width,height:stream_side_data=rotation', '-of', 'json', media(id)], { encoding: 'utf8' }))
  const st = j.streams[0], rot = Math.abs(st.side_data_list?.find((d) => 'rotation' in d)?.rotation ?? 0)
  return (dispCache[id] = rot === 90 || rot === 270 ? { w: st.height, h: st.width } : { w: st.width, h: st.height })
}
// contain-fit computed here (NOT force_original_aspect_ratio: it rounds one dim up and then pad fails
// "Padded dimensions cannot be smaller" on rotated/odd boxes, e.g. 400x711 -> 400x712)
const fit = (id, w, h) => {
  const d = display(id), s = Math.min(w / d.w, h / d.h)
  const sw = Math.min(w, Math.round(d.w * s)), sh = Math.min(h, Math.round(d.h * s))
  // pad on yuv420p rounds its OUTPUT size DOWN to even => odd box (400x711) fails "Padded dimensions cannot be smaller".
  // So: no pad when the scaled size already equals the box; else pad to even-up dims.
  const pad = sw === w && sh === h ? '' : `pad=${w + (w % 2)}:${h + (h % 2)}:(ow-iw)/2:(oh-ih)/2:color=black,`
  return `fps=30,scale=${sw}:${sh},${pad}format=yuv420p,setsar=1`
}
const AF = 'aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo'
const ms = (s) => Math.round(s * 1000)
const delay = (s) => `adelay=${ms(s)}|${ms(s)}`
const g = [] // graph statements

// text PNGs: real (spike/media/text/<id>.png) if ALL present, else stand-ins
function textPngs() {
  const ids = proj.texts.map((t) => t.id)
  const real = ids.map((id) => `${SPIKE}/media/text/${id}.png`)
  const useReal = real.every(existsSync)
  const standin = ids.map((id) => `${OUT}/text-standin/${id}.png`)
  return { useReal, files: useReal ? real : standin }
}

function projectGraph(R, extra) {
  const [c1, c2] = proj.tracks[0].clips
  const c3 = proj.tracks[1].clips[0]
  const tr = proj.transitions[0]
  const D = sec(proj.durationUs)
  const musicPath = existsSync(`${SPIKE}/media/music.m4a`) ? `${SPIKE}/media/music.m4a` : `${OUT}/music.m4a`
  const { useReal, files } = textPngs()
  console.error(`text PNGs: ${useReal ? 'REAL spike/media/text' : 'STAND-IN export/out/text-standin'}; music: ${musicPath}`)
  const audio = []
  const v1 = []
  const c3s = []
  for (let k = 0; k < R; k++) {
    const T = k * D
    const i1 = addInput(['-ss', sec(c1.inUs), '-t', sec(c1.durUs)], media(c1.media))
    const i2 = addInput(['-ss', sec(c2.inUs), '-t', sec(c2.durUs)], media(c2.media))
    const i3 = addInput(['-ss', sec(c3.inUs), '-t', sec(c3.durUs)], media(c3.media))
    const im = addInput([], musicPath)
    g.push(`[${i1}:v:0]setpts=PTS-STARTPTS,${fit(c1.media, W, H)}[c1v${k}]`)
    g.push(`[${i2}:v:0]setpts=PTS-STARTPTS,${fit(c2.media, W, H)}[c2v${k}]`)
    g.push(`[c1v${k}][c2v${k}]xfade=transition=${tr.xfade}:duration=${sec(tr.durUs)}:offset=${sec(tr.startUs) - sec(c1.startUs)}[v1_${k}]`)
    g.push(`[${i3}:v:0]setpts=PTS-STARTPTS,${fit(c3.media, c3.box.w, c3.box.h)},setpts=PTS+${T + sec(c3.startUs)}/TB[c3v${k}]`)
    v1.push(`[v1_${k}]`); c3s.push({ k, T })
    g.push(`[${i1}:a:0]asetpts=PTS-STARTPTS,${AF},afade=t=out:st=${sec(c1.durUs) - sec(tr.durUs)}:d=${sec(tr.durUs)},${delay(T + sec(c1.startUs))}[a1_${k}]`)
    g.push(`[${i2}:a:0]asetpts=PTS-STARTPTS,${AF},afade=t=in:st=0:d=${sec(tr.durUs)},${delay(T + sec(c2.startUs))}[a2_${k}]`)
    g.push(`[${im}:a:0]asetpts=PTS-STARTPTS,${AF},volume=${proj.music.gainDb}dB,${delay(T)}[am_${k}]`)
    audio.push(`[a1_${k}][a2_${k}][am_${k}]`)
  }
  g.push(R > 1 ? `${v1.join('')}concat=n=${R}:v=1:a=0[base]` : `[v1_0]null[base]`)
  let cur = 'base'
  for (const { k, T } of c3s) {
    g.push(`[${cur}][c3v${k}]overlay=x=${c3.box.x}:y=${c3.box.y}:eof_action=pass:enable='between(t,${T + sec(c3.startUs)},${T + sec(c3.startUs) + sec(c3.durUs)})'[o3_${k}]`)
    cur = `o3_${k}`
  }
  // text cues: 3 per repeat, plus `extra` additional cues (first repeats, 4 s..5 s) re-using the PNGs
  const cues = []
  for (let k = 0; k < R; k++) proj.texts.forEach((t, j) => cues.push({ png: files[j], a: k * D + sec(t.startUs), b: k * D + sec(t.endUs) }))
  for (let e = 0; e < extra; e++) cues.push({ png: files[e % files.length], a: e * D + 4, b: e * D + 5 })
  cues.forEach((c, n) => {
    const ip = addInput([], c.png)
    g.push(`[${cur}][${ip}:v:0]overlay=0:0:enable='between(t,${c.a},${c.b})'[ot${n}]`)
    cur = `ot${n}`
  })
  g.push(`[${cur}]format=yuv420p[v]`)
  g.push(`${audio.join('')}amix=inputs=${3 * R}:normalize=0:duration=longest[aout]`)
  return { cues: cues.length }
}

function clipsGraph(N, join) {
  const CD = 4, XF = 0.5, picks = ['A', 'B', 'C']
  const vs = [], as = []
  let len = 0
  for (let i = 0; i < N; i++) {
    const m = picks[i % 3], ss = (i % 3) * 4
    const ix = addInput(['-ss', ss, '-t', CD], media(m))
    const start = join === 'xfade' ? i * (CD - XF) : i * CD
    g.push(`[${ix}:v:0]setpts=PTS-STARTPTS,${fit(m, W, H)}[cv${i}]`)
    const fades = join === 'xfade' ? `${i > 0 ? `afade=t=in:st=0:d=${XF},` : ''}${i < N - 1 ? `afade=t=out:st=${CD - XF}:d=${XF},` : ''}` : ''
    g.push(`[${ix}:a:0]asetpts=PTS-STARTPTS,${AF},${fades}${delay(start)}[ca${i}]`)
    vs.push(`[cv${i}]`); as.push(`[ca${i}]`)
  }
  if (join === 'concat') {
    g.push(`${vs.join('')}concat=n=${N}:v=1:a=0[v0]`)
  } else {
    let cur = 'cv0'; len = CD
    for (let i = 1; i < N; i++) {
      g.push(`[${cur}][cv${i}]xfade=transition=fade:duration=${XF}:offset=${len - XF}[x${i}]`)
      cur = `x${i}`; len += CD - XF
    }
    g.push(`[${cur}]null[v0]`)
  }
  g.push(`[v0]format=yuv420p[v]`)
  g.push(`${as.join('')}amix=inputs=${N}:normalize=0:duration=longest[aout]`)
}

let info = {}
if (mode === 'project') info = projectGraph(Number(opt('repeat', '1')), Number(opt('extra', '0')))
else if (mode === 'clips') clipsGraph(Number(opt('n', '10')), opt('join', 'xfade'))
else { console.error('usage: build-graph.mjs project|clips ...'); process.exit(2) }

mkdirSync(OUT, { recursive: true })
const graphFile = `${OUT}/${name}.graph.txt`
writeFileSync(graphFile, g.join(';\n') + '\n')
const sh = (s) => `'${String(s).replaceAll("'", "'\\''")}'`
const args = ['-hide_banner', '-y', '-nostdin', '-stats_period', '10']
for (const i of inputs) args.push(...i.opts.map(String), '-i', i.path)
args.push('-/filter_complex', graphFile, '-map', '[v]', '-map', '[aout]',
  '-c:v', 'h264_videotoolbox', '-q:v', q, '-pix_fmt', 'yuv420p', '-r', '30', '-fps_mode', 'cfr',
  '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', `${OUT}/${name}.mp4`)
writeFileSync(`${OUT}/${name}.cmd.sh`, `#!/bin/bash\nulimit -n 4096\nexec ${sh(FFMPEG)} ${args.map(sh).join(' ')}\n`, { mode: 0o755 })
console.error(`wrote ${graphFile} (${g.length} statements, ${inputs.length} inputs) ${JSON.stringify(info)}`)
