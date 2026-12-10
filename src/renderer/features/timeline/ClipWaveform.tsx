import { useEffect, useRef } from 'react';
import { useDerived } from '../../state/derived-store';

const PEAK_CACHE_LIMIT = 24;
/** Waveform files are tiny (1 byte per 10 ms), read once per URL. */
const peakCache = new Map<string, Promise<Uint8Array | null>>();

function loadPeaks(url: string): Promise<Uint8Array | null> {
  const cached = peakCache.get(url);
  if (cached) return cached;
  const p = fetch(url)
    .then((r) => (r.ok ? r.arrayBuffer() : null))
    .then((b) => (b ? new Uint8Array(b) : null))
    .catch(() => null);
  peakCache.set(url, p);
  if (peakCache.size > PEAK_CACHE_LIMIT) {
    const oldest = peakCache.keys().next();
    if (!oldest.done) peakCache.delete(oldest.value);
  }
  return p;
}

interface Props {
  assetId: string;
  sourceInUs: number;
  pxPerUs: number;
  heightPx: number;
  fromPx: number;
  toPx: number;
}

/** Peaks of the visible part of a clip, drawn on a canvas as wide as that part. Nothing until the waveform file exists. */
export function ClipWaveform({ assetId, sourceInUs, pxPerUs, heightPx, fromPx, toPx }: Props) {
  const derived = useDerived(assetId);
  const url = derived?.waveformUrl;
  const peakUs = ((derived?.samplesPerPeak ?? 80) / 8000) * 1_000_000;
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = Math.max(1, Math.ceil(toPx - fromPx));

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!url || !el || !ctx) return;
    let alive = true;
    void loadPeaks(url).then((peaks) => {
      if (!alive || !peaks) return;
      ctx.clearRect(0, 0, el.width, el.height);
      ctx.fillStyle = getComputedStyle(el).getPropertyValue('--wave').trim(); // token from tokens.css (P14a)
      for (let x = 0; x < el.width; x++) {
        const fromIdx = Math.floor((sourceInUs + (fromPx + x) / pxPerUs) / peakUs);
        const toIdx = Math.max(fromIdx + 1, Math.floor((sourceInUs + (fromPx + x + 1) / pxPerUs) / peakUs));
        let max = 0;
        for (let i = fromIdx; i < toIdx && i < peaks.length; i++) max = Math.max(max, peaks[i] ?? 0);
        const h = Math.max(1, Math.round((max / 255) * el.height));
        ctx.fillRect(x, (el.height - h) / 2, 1, h);
      }
    });
    return () => {
      alive = false;
    };
  }, [url, peakUs, sourceInUs, pxPerUs, fromPx, width, heightPx]);

  if (!url) return null;
  return <canvas ref={canvas} className="timeline-wave" style={{ left: fromPx }} width={width} height={heightPx} aria-hidden="true" />;
}
