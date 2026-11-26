// Ceilings on what one ffmpeg process of an export may open (audit S-02, PM ruling). Every `-i` is a demuxer thread plus a decoder, so
// a project of thousands of one-frame clips would exhaust memory. compileExport refuses above these (VALIDATION_ERROR `too-many-inputs`);
// the project schema has no `maxItems` on purpose (contract change). Re-tune after the P14 200-clip run.
export const MAX_VIDEO_INPUTS_PER_SEGMENT = 64;
export const MAX_AUDIO_INPUTS = 256;
