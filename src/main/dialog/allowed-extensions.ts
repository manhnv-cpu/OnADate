// Per-channel extension allow-lists. Dialog filters are UI hints only; main re-checks what comes back.
// An extension is written without the leading dot and may have several segments ('beto.json').
/** Still pictures (T-111): decoded by image2 with mjpeg/png only (src/main/media/image-probe.ts). HEIC is out: this ffmpeg build cannot decode it. */
export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png'] as const;
export const MEDIA_EXTENSIONS = ['mp4', 'mov', 'm4v', 'mp3', 'm4a', 'aac', 'wav', ...IMAGE_EXTENSIONS] as const;
export const PROJECT_EXTENSIONS = ['beto.json'] as const;
export const SUBTITLE_EXTENSIONS = ['srt'] as const;
/**
 * What the project open/save panels are asked for. macOS cannot filter a multi-dot extension (UTType(filenameExtension:
 * "beto.json") is nil, checked 2026-11-14), so the panel shows every `.json` and main enforces PROJECT_EXTENSIONS.
 */
export const PROJECT_PANEL_FILTER_EXTENSIONS = ['json'] as const;

/** True when the file name ends in `.<ext>` (case-insensitive, whole segments) and has a non-empty name before it. */
export function hasExtension(path: string, allowed: readonly string[]): boolean {
  const name = path.slice(path.lastIndexOf('/') + 1).toLowerCase();
  return allowed.some((ext) => name.length > ext.length + 1 && name.endsWith(`.${ext.toLowerCase()}`));
}

const endsWithExtension = (name: string, ext: string): boolean => name.toLowerCase().endsWith(`.${ext.toLowerCase()}`);

/**
 * macOS save panels append the chosen extension; do the same when the returned name lacks it.
 * Trailing dots and spaces are trimmed first (`v.` -> `v.beto.json`). For a multi-segment extension a panel-added last
 * segment is converted, not stacked: `vlog.json` -> `vlog.beto.json`, `a.beto.json.json` -> `a.beto.json`.
 * The result can differ from what the panel confirmed, so callers must re-check that it does not exist (save-target.ts).
 */
export function ensureExtension(path: string, ext: string): string {
  const trimmed = path.replace(/[. ]+$/, '');
  const p = trimmed === '' || trimmed.endsWith('/') ? path : trimmed; // a name made only of dots/spaces is left alone
  if (endsWithExtension(p, ext)) return p;
  const dot = ext.lastIndexOf('.');
  const lastSegment = ext.slice(dot + 1);
  if (dot >= 0 && endsWithExtension(p, lastSegment)) {
    const stem = p.slice(0, -lastSegment.length - 1);
    return endsWithExtension(stem, ext) ? stem : `${stem}.${ext}`;
  }
  return `${p}.${ext}`;
}
