// The closed list of filters and options an export graph may use (security audit S-01, T-014). Anything not listed here is
// rejected by validate-filter-script.ts, so no user text can ever become an option name or an unchecked option value.
// Rules: every key is a filter enabled in scripts/ffmpeg/configure-flags.txt and NOT in its @test-only block (filter-policy.test.ts
// keeps both true). A value is a number, a WxH size, or one of a fixed list of literals (the constant expressions the compiler writes
// itself). Never a free string: a later phase (P10 text overlay, P11 audio gain, P12 transitions) adds its filters here, in the same
// change as its tests, using only 'number', 'size' or an enum.
export type FilterOptionKind = 'number' | 'size' | readonly string[];

export const FILTER_OPTION_SCHEMA: Readonly<Record<string, Readonly<Record<string, FilterOptionKind>>>> = {
  // video, per clip
  setpts: { expr: ['PTS-STARTPTS'] },
  trim: { end_frame: 'number' },
  fps: { fps: 'number', start_time: 'number', eof_action: ['pass'] },
  scale: { w: 'number', h: 'number', force_original_aspect_ratio: ['decrease'], force_divisible_by: 'number' },
  pad: { w: 'number', h: 'number', x: ['(ow-iw)/2'], y: ['(oh-ih)/2'] },
  format: { pix_fmts: ['yuv420p', 'yuva420p'] },
  setsar: { sar: 'number' },
  // join + gaps + layers
  color: { c: ['black', 'black@0'], s: 'size', r: 'number', d: 'number' },
  concat: { n: 'number', v: 'number', a: 'number' },
  overlay: { x: 'number', y: 'number', format: ['auto'] },
  // audio, whole timeline
  asetpts: { expr: ['PTS-STARTPTS'] },
  aresample: { osr: 'number' },
  aformat: { sample_fmts: ['fltp'], channel_layouts: ['stereo'] },
  adelay: { delays: 'number', all: ['1'] },
  amix: { inputs: 'number', normalize: ['0'], duration: ['longest'] },
  apad: {},
  atrim: { end: 'number' },
};
