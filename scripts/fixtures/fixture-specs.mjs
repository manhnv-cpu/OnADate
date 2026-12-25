// Declarative fixture table. File names are a contract: phases 04, 08, 11, 12 open these files by name.
export const VFR_TICKS_PER_FRAME = 3000; // 90 kHz timebase at a nominal 30 fps
export const VFR_JITTER_TICKS = 1200; // +-13 ms, below half a frame so timestamps stay strictly increasing
// Same maths as vfrPts(), evaluated by ffmpeg's setpts after `settb=1/90000`.
export const VFR_SETPTS_EXPR = `N*${VFR_TICKS_PER_FRAME}+${VFR_JITTER_TICKS}*sin(0.9*N)`;

/** Presentation timestamp (90 kHz ticks) of frame n in the controlled-VFR clips (setpts truncates to integer ticks). */
export const vfrPts = (n) => n * VFR_TICKS_PER_FRAME + Math.trunc(VFR_JITTER_TICKS * Math.sin(0.9 * n));

const coded = (name, p) => ({ name, kind: 'coded-video', params: { audio: false, vfr: false, ...p } });
/** Still image (T-111). `orientation` is the EXIF value written into the file; `displayed` is the size after it is applied. */
const image = (name, p) => {
  const turned = p.orientation >= 5;
  return { name, kind: 'image', params: { codec: 'mjpeg', orientation: 1, ...p, displayed: turned ? { width: p.height, height: p.width } : { width: p.width, height: p.height } } };
};
const beep = (name, p) => ({ name, kind: 'beepflash', params: { width: 1920, height: 1080, fps: 30, vfr: false, ...p } });

export function listFixtureSpecs({ long = false } = {}) {
  const specs = [
    coded('coded-1080p30-h264-10s.mp4', { width: 1920, height: 1080, fps: 30, seconds: 10, codec: 'h264_videotoolbox', bitrate: '6M', audio: 'sine 1 kHz -20 dBFS' }),
    coded('coded-1080p60-h264-10s.mp4', { width: 1920, height: 1080, fps: 60, seconds: 10, codec: 'h264_videotoolbox', bitrate: '10M' }),
    coded('coded-960x720p30-h264-5s.mp4', { width: 960, height: 720, fps: 30, seconds: 5, codec: 'h264_videotoolbox', bitrate: '4M' }), // 4:3 source (T-110 golden)
    coded('coded-2160p30-hevc-vfr-60s.mp4', { width: 3840, height: 2160, fps: 30, seconds: 60, codec: 'hevc_videotoolbox', bitrate: '12M', vfr: true, scaledFrom: '1920x1080' }),
    beep('beepflash-1080p30-30s.mp4', { seconds: 30 }),
    beep('beepflash-1080p30-vfr-5min.mp4', { seconds: 300, vfr: true }),
    { name: 'music-7min.m4a', kind: 'audio', params: { seconds: 420, codec: 'aac', bitrate: '128k', content: 'three-tone chord, 0.5 Hz tremolo' } },
    { name: 'sine-1khz-10s.wav', kind: 'audio', params: { seconds: 10, codec: 'pcm_s16le', content: 'sine 1 kHz, -20 dBFS peak' } },
    { name: 'audio-only-30s.m4a', kind: 'audio', params: { seconds: 30, codec: 'aac', bitrate: '128k', content: 'two-tone steps every 2 s' } },
    { name: 'silent-video-1080p30-5s.mp4', kind: 'silent-video', params: { width: 1920, height: 1080, fps: 30, seconds: 5, codec: 'h264_videotoolbox', bitrate: '6M', content: 'testsrc2' } },
    { name: 'corrupt-truncated.mp4', kind: 'corrupt', params: { source: 'coded-1080p30-h264-10s.mp4', keepFraction: 0.4 } },
    { name: 'not-media.mp4', kind: 'not-media', params: { content: 'plain text with an .mp4 extension' } },
    image('img-landscape-4000x3000.jpg', { width: 4000, height: 3000, content: 'testsrc2, grey 800x800 centre' }),
    image('img-portrait-exif6-4000x3000.jpg', { width: 4000, height: 3000, orientation: 6, content: 'grey, red marker in the displayed top-left' }),
    image('img-portrait-3000x4000.jpg', { width: 3000, height: 4000, content: 'testsrc2, grey 800x800 centre' }),
    image('img-square-alpha.png', { width: 1000, height: 1000, codec: 'png', content: 'green at 50% alpha' }),
    image('img-a%03d.jpg', { width: 640, height: 480, content: 'grey (image2 pattern trap: the name holds %03d)' }),
    image('img-too-large-9000x6000.jpg', { width: 9000, height: 6000, content: 'grey (54 MP, over the 50 MP cap)' }),
    { name: 'not-image.jpg', kind: 'not-image', params: { content: 'plain text with a .jpg extension' } },
    // audit T-111 S-02: the header check passes (first SOF0 = 16x16), the decoder fails, ffprobe shows no frame
    image('img-double-sof-16x16.jpg', { width: 16, height: 16, secondSof: { marker: 0xc0, width: 16000, height: 16000 }, content: 'grey 16x16, then a second SOF0 of 16000x16000' }),
    image('img-jpegls-sof55-16x16.jpg', { width: 16, height: 16, secondSof: { marker: 0xf7, width: 16, height: 16 }, content: 'grey 16x16, then a JPEG-LS SOF55' }),
  ];
  if (long) specs.push(beep('beepflash-1080p30-60min.mp4', { seconds: 3600 }));
  return specs;
}
