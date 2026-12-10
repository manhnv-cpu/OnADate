// The closed list of filters and options an export graph may use (security audit S-01, T-014). Anything not listed here is
// rejected by validate-filter-script.ts, so no user text can ever become an option name or an unchecked option value.
// Rules: every key is a filter enabled in scripts/ffmpeg/configure-flags.txt and NOT in its @test-only block (filter-policy.test.ts
// keeps both true). A value is one of exactly 4 kinds, never a free string:
//   'number'  - a plain decimal (NUMBER);          'size' - `WxH` (SIZE);
//   an enum   - one of a fixed list of literals the compiler writes itself;
//   a closed-regex kind ('lutyuv-linear' P12, 'adelay-samples' T-065) - the one shape of a value the compiler writes. A new such kind (D2) needs: an
//     anchored `^...$` regex with no `m` flag, no separator (quote, comma, colon, semicolon, bracket, backslash) and no whitespace in its alphabet,
//     ASCII only (`\d` is ASCII in JS; never `\w`, `.` or `\s`), a length bound on every repeated part, hostile rows in a test (see
//     validate-filter-script-lutyuv-hostile.test.ts), and a security-auditor review before merge.
// A later phase (P10 text overlay, P11 audio gain, P12 transitions) adds its filters here, in the same change as its tests.
export type FilterOptionKind = 'number' | 'size' | 'lutyuv-linear' | 'adelay-samples' | readonly string[];

export const FILTER_OPTION_SCHEMA: Readonly<Record<string, Readonly<Record<string, FilterOptionKind>>>> = {
  // video, per clip
  setpts: { expr: ['PTS-STARTPTS'] },
  trim: { end_frame: 'number' },
  fps: { fps: 'number', start_time: 'number', eof_action: ['pass'] },
  scale: { w: 'number', h: 'number', force_original_aspect_ratio: ['decrease'], force_divisible_by: 'number' },
  pad: { w: 'number', h: 'number', x: ['(ow-iw)/2'], y: ['(oh-ih)/2'] },
  format: { pix_fmts: ['yuv420p', 'yuva420p'] },
  setsar: { sar: 'number' },
  // video colour + transitions (P12); 'lutyuv-linear' = `(val-128)*C±K`, closed regex in validate-filter-script.ts
  lutyuv: { y: 'lutyuv-linear' },
  hue: { s: 'number' },
  xfade: { transition: ['fade'], duration: 'number', offset: 'number' },
  fade: { t: ['in', 'out'], start_frame: 'number', nb_frames: 'number', color: ['black'] },
  // join + gaps + layers
  color: { c: ['black', 'black@0'], s: 'size', r: 'number', d: 'number' },
  concat: { n: 'number', v: 'number', a: 'number' },
  overlay: { x: 'number', y: 'number', format: ['auto'] },
  // audio, whole timeline
  asetpts: { expr: ['PTS-STARTPTS', 'N/SR/TB'] }, // N/SR/TB: re-stamp by sample count, right after `adelay` (T-065)
  aresample: { osr: ['48000'] },
  // The leading gap of a clip (T-065): a sample count + `S` (1..999 999 999), one delay for all channels. Streams the silence, RAM stays flat.
  adelay: { delays: 'adelay-samples', all: ['1'] },
  aformat: { sample_fmts: ['fltp'], channel_layouts: ['stereo'] },
  volume: { volume: 'number' },
  afade: { t: ['in', 'out'], st: 'number', d: 'number', curve: ['tri'] },
  amix: { inputs: 'number', normalize: ['0'], duration: ['longest'] },
  apad: {},
  atrim: { end: 'number' },
};
