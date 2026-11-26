import { describe, expect, it } from 'vitest';
import { buildInputArgs, validateFfmpegArgs } from '../../../../src/main/ffmpeg/ffmpeg-spawn-policy';
import { assertTypedFilterGraph } from '../../../../src/main/ffmpeg/typed-filter-graph';
import { DERIVED_FILTERS, proxyArgs, proxyProfile, thumbnailArgs, waveformArgs } from '../../../../src/main/media/derived-jobs';
import type { MediaProbe } from '@shared/project/project-types';

const probe = (o: Partial<MediaProbe> = {}): MediaProbe => ({ durationUs: 60_000_000, width: 3840, height: 2160, fpsNum: 30, fpsDen: 1, isVfr: true, rotation: 0, videoCodec: 'hevc', hasAudio: true, sampleRate: 48000, channels: 2, ...o });
const valueAfter = (args: string[], flag: string): string | undefined => args[args.indexOf(flag) + 1];
const graphsOf = (args: string[]): string[] => args.flatMap((a, i) => (['-vf', '-af', '-filter_complex'].includes(a) ? [args[i + 1] ?? ''] : []));
const IN = '/cache/in.mp4';
const OUT = '/cache/out.part.mp4';

describe('derivedJobs proxy', () => {
  it('test_proxyArgs_contains_fps_project_scale_short_side_720_cfr_videotoolbox', () => {
    // Arrange: 4K landscape HEVC VFR, project at 60 fps
    const args = proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe(), fps: 60, arch: 'arm64' });
    // Assert
    expect(valueAfter(args, '-vf')).toBe('fps=fps=60,scale=w=-2:h=720,format=pix_fmts=yuv420p');
    expect(valueAfter(args, '-fps_mode')).toBe('cfr');
    expect(valueAfter(args, '-c:v')).toBe('h264_videotoolbox');
    expect(valueAfter(args, '-c:a')).toBe('aac');
    expect(valueAfter(args, '-ar')).toBe('48000');
    expect(args).toEqual(expect.arrayContaining(['-map', '0:v:0', '0:a:0', '-map_metadata', '-1']));
    expect(args.slice(args.indexOf('-i') - 4, args.indexOf('-i') + 2)).toEqual(buildInputArgs(IN));
    expect(args.at(-1)).toBe(OUT);
    expect(validateFfmpegArgs(args)).toEqual({ ok: true });
  });

  it.each([
    ['portrait 1080x1920', { width: 1080, height: 1920 }, 'scale=w=720:h=-2'],
    ['phone clip stored landscape with rotation 90 (displayed portrait)', { width: 1920, height: 1080, rotation: 90 as const }, 'scale=w=720:h=-2'],
    ['landscape with rotation 180', { width: 1920, height: 1080, rotation: 180 as const }, 'scale=w=-2:h=720'],
    ['already 640x360: no upscale, even size', { width: 641, height: 361 }, 'scale=w=640:h=360'],
    ['square 1000x1000', { width: 1000, height: 1000 }, 'scale=w=-2:h=720'],
  ])('test_proxyArgs_%s_uses_%s', (_name, size, scale) => {
    // Arrange + Act
    const graph = valueAfter(proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe(size), fps: 30, arch: 'arm64' }), '-vf');
    // Assert
    expect(graph).toContain(scale);
  });

  it('test_proxyArgs_quality_arm64_uses_qscale_and_intel_falls_back_to_bitrate', () => {
    // Arrange + Act
    const arm = proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe(), fps: 30, arch: 'arm64' });
    const intel = proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe(), fps: 30, arch: 'x64' });
    // Assert
    expect(valueAfter(arm, '-q:v')).toBe('60');
    expect(valueAfter(intel, '-b:v')).toBe('4M');
    expect(intel).not.toContain('-q:v');
  });

  it('test_proxyArgs_video_without_audio_drops_audio_mapping', () => {
    // Arrange + Act
    const args = proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe({ hasAudio: false }), fps: 30, arch: 'arm64' });
    // Assert
    expect(args).not.toContain('0:a:0');
    expect(args).toContain('-an');
  });

  it('test_proxyArgs_audio_only_asset_outputs_aac_48k', () => {
    // Arrange + Act
    const args = proxyArgs({ inputPath: '/cache/in.m4a', outputPath: '/cache/a.part.m4a', kind: 'audio', probe: probe({ width: undefined, height: undefined }), fps: 30, arch: 'arm64' });
    // Assert
    expect(args).toEqual(expect.arrayContaining(['-vn', '-c:a', 'aac', '-ar', '48000', '-ac', '2']));
    expect(args).not.toContain('-vf');
    expect(args).not.toContain('h264_videotoolbox');
    expect(args).toEqual(expect.arrayContaining(['-f', 'mp4']));
    expect(args.at(-1)).toBe('/cache/a.part.m4a');
  });

  it('test_proxyProfile_video_includes_project_fps_and_audio_does_not', () => {
    // Arrange + Act + Assert
    expect(proxyProfile('video', 30)).toBe('720p-cfr30-v1');
    expect(proxyProfile('video', 60)).toBe('720p-cfr60-v1');
    expect(proxyProfile('audio', 60)).toBe('audio-48k-v1');
  });
});

describe('derivedJobs filter policy (S-01 rule 4)', () => {
  const all = (): string[][] => [
    proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe(), fps: 30, arch: 'arm64' }),
    proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe({ width: 1080, height: 1920, rotation: 90 }), fps: 60, arch: 'x64' }),
    proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'video', probe: probe({ width: 321, height: 241 }), fps: 30, arch: 'arm64' }),
    proxyArgs({ inputPath: IN, outputPath: OUT, kind: 'audio', probe: probe(), fps: 30, arch: 'arm64' }),
    thumbnailArgs({ inputPath: IN, outputPath: OUT, durationUs: 12_345_678 }),
    waveformArgs({ inputPath: IN, pcmPath: '/cache/w.pcm', durationUs: 10_000_000 }),
  ];

  it('test_derivedJobs_filter_args_named_numeric_no_slash_option_no_test_only_filter', () => {
    // Arrange + Act + Assert: every graph the app builds passes the typed-graph rule, no option is "/name", no arg loads from a file
    const graphs = all().flatMap(graphsOf);
    expect(graphs).toHaveLength(4); // 3 video proxies + the sprite; the audio proxy and the waveform have no graph
    for (const g of graphs) expect(() => assertTypedFilterGraph(g, DERIVED_FILTERS), g).not.toThrow();
    for (const args of all()) {
      expect(args.some((a) => a.startsWith('-/') || a.includes('=/'))).toBe(false);
      expect(validateFfmpegArgs(args)).toEqual({ ok: true });
    }
    expect(graphs.join('\n')).not.toMatch(/\b(ssim|aevalsrc|sine|testsrc2|pan)\b/);
  });

  it.each([
    ['slash option', 'hue=/s=/tmp/x'],
    ['expression value', "lutyuv=y='while(1,1)'"],
    ['unnamed option', 'scale=720:-2'],
    ['test-only filter', 'ssim=stats_file=1'],
    ['pan filter', 'pan=mono|c0=c0'],
    ['filter outside the allow-list', 'movie=filename=2'],
    ['upper case option', 'scale=W=3:h=2'],
    ['unknown enum', 'format=pix_fmts=evil'],
    ['shell metacharacters', 'scale=w=1;h=2'],
    ['empty value', 'scale=w=:h=2'],
  ])('test_typedFilterGraph_rejects_%s', (_name, graph) => {
    // Arrange + Act + Assert
    expect(() => assertTypedFilterGraph(graph, new Set([...DERIVED_FILTERS, 'ssim', 'pan', 'hue', 'lutyuv']))).toThrow();
  });
});
