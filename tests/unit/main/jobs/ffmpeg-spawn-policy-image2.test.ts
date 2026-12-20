// Audit T-111 p04 S-03: image2 reads a name holding `%d` as a pattern of OTHER files (past the path guard). The spawn policy, the last line of
// defence, refuses any image2 input that does not carry `-pattern_type none` in its own option group.
import { describe, expect, it } from 'vitest';
import { buildInputArgs, validateFfmpegArgs } from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';

const image = (path: string): string[] => buildInputArgs(path, 'image2');

describe('ffmpegSpawnPolicy image2 inputs', () => {
  it('test_validateFfmpegArgs_image2_input_without_pattern_type_none_is_refused', () => {
    // Arrange
    const bare = [...image('/m/a%03d.png'), '-f', 'null', '-'];
    const otherValue = ['-pattern_type', 'glob', ...image('/m/a.png')];
    const onPreviousInput = ['-pattern_type', 'none', ...image('/m/a.png'), '-loop', '1', ...image('/m/b%03d.png')]; // the option does not carry over to the next -i
    const afterInput = [...image('/m/a.png'), '-pattern_type', 'none'];
    // Act + Assert
    for (const args of [bare, otherValue, onPreviousInput, afterInput]) expect(validateFfmpegArgs(args), args.join(' ')).toMatchObject({ ok: false });
  });

  it('test_validateFfmpegArgs_image2_input_with_pattern_type_none_and_media_inputs_pass', () => {
    // Arrange: the app's own shapes (probe, export picture, still frame next to a media input)
    const probe = ['-max_pixels', '50000000', '-pattern_type', 'none', ...image('/m/a%03d.jpg'), '-show_frames'];
    const exportInputs = [...buildInputArgs('/m/clip.mp4'), '-pattern_type', 'none', '-loop', '1', '-framerate', '30', '-t', '1.000000', ...image('/t/raster.png')];
    // Act + Assert: a media (mov) input needs no pattern option
    expect(validateFfmpegArgs(probe)).toEqual({ ok: true });
    expect(validateFfmpegArgs(exportInputs)).toEqual({ ok: true });
  });
});
