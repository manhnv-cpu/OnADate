// UI icon set (P14b, UI-05): 16 px grid, 1.5 stroke, drawn with currentColor so a button's text colour tints the icon.
// Drawings are copied from the <symbol id="i-*"> blocks of design/refresh/editor-ui-refresh-demo.html (T-075); the six demo icons
// without a place in the UI (sun, moon, check, info, clock, sliders) are left out. `settings` (P14h) is not from the demo: an 8-tooth gear drawn on the same grid. Inline SVG: the CSP needs no change.
export type IconName =
  'new' | 'open' | 'save' | 'saveas' | 'import' | 'undo' | 'redo' | 'split' | 'trash' | 'text' | 'srt-in' | 'srt-out' | 'export' | 'play' | 'pause'
  | 'back' | 'fwd' | 'spk' | 'spk-off' | 'lock' | 'unlock' | 'eye' | 'eye-off' | 'magnet' | 'ripple' | 'zin' | 'zout' | 'plus' | 'x' | 'warn'
  | 'reset' | 'detach' | 'film' | 'cc' | 'music' | 'settings';

export const ICON_PATHS: Record<IconName, string> = {
  new: '<path d="M9 1.75H4.5c-.97 0-1.75.78-1.75 1.75v9c0 .97.78 1.75 1.75 1.75h7c.97 0 1.75-.78 1.75-1.75V6L9 1.75ZM9 1.75V6h4.25M8 8.25v3.5M6.25 10h3.5"/>',
  open: '<path d="M1.75 4.25c0-.83.67-1.5 1.5-1.5h3l1.5 1.75h5c.83 0 1.5.67 1.5 1.5v6.25c0 .83-.67 1.5-1.5 1.5h-9.5c-.83 0-1.5-.67-1.5-1.5Z"/>',
  save: '<path d="M3.25 2.25h7.5l3 3v7.5c0 .55-.45 1-1 1h-9.5c-.55 0-1-.45-1-1v-9.5c0-.55.45-1 1-1ZM5.25 2.25v3h5v-3M5 13.75v-4h6v4"/>',
  saveas: '<path d="M7 13.75H3.25c-.55 0-1-.45-1-1v-9.5c0-.55.45-1 1-1h7.5l3 3v2M5.25 2.25v3h5v-3M9.5 14l.45-1.8 3.3-3.3 1.35 1.35-3.3 3.3Z"/>',
  import: '<path d="M8 1.75v7.5M5 6.25l3 3 3-3M1.75 9.5h3l1 1.75h4.5l1-1.75h3v3c0 .69-.56 1.25-1.25 1.25H3c-.69 0-1.25-.56-1.25-1.25Z"/>',
  undo: '<path d="M5.5 3.5 2.5 6.5l3 3M2.75 6.5h6.75a3.75 3.75 0 0 1 0 7.5H7"/>',
  redo: '<path d="M10.5 3.5l3 3-3 3M13.25 6.5H6.5a3.75 3.75 0 0 0 0 7.5H9"/>',
  split: '<circle cx="4" cy="4.5" r="1.75"/><circle cx="4" cy="11.5" r="1.75"/><path d="M5.5 5.5 13.5 12M5.5 10.5 13.5 4"/>',
  trash: '<path d="M2.75 4.25h10.5M6.25 4.25v-1.5h3.5v1.5M4 4.25l.6 9.1c.05.5.46.9.97.9h4.86c.5 0 .92-.4.97-.9l.6-9.1M6.75 7v4.5M9.25 7v4.5"/>',
  text: '<path d="M3 3.25h10M8 3.25v10M6 13.25h4"/>',
  'srt-in': '<path d="M1.75 4.75h6M1.75 7.75h4M1.75 10.75h6M12 2.5v8M9.5 8.25 12 10.75l2.5-2.5M9.5 13.5h5"/>',
  'srt-out': '<path d="M1.75 4.75h6M1.75 7.75h4M1.75 10.75h6M12 10.75v-8M9.5 5 12 2.5 14.5 5M9.5 13.5h5"/>',
  export: '<path d="M8 10V1.75M5 4.75l3-3 3 3M5.5 7H3.75c-.55 0-1 .45-1 1v5.25c0 .55.45 1 1 1h8.5c.55 0 1-.45 1-1V8c0-.55-.45-1-1-1H10.5"/>',
  play: '<path d="M5 2.9v10.2c0 .4.45.65.8.43l8-5.1a.5.5 0 0 0 0-.86l-8-5.1A.5.5 0 0 0 5 2.9Z"/>',
  pause: '<rect x="3.75" y="2.75" width="3" height="10.5" rx=".75"/><rect x="9.25" y="2.75" width="3" height="10.5" rx=".75"/>',
  back: '<rect x="2.5" y="3" width="1.75" height="10" rx=".6"/><path d="M13 3.6v8.8c0 .4-.45.63-.78.4L5.9 8.4a.5.5 0 0 1 0-.8l6.32-4.4c.33-.23.78 0 .78.4Z"/>',
  fwd: '<rect x="11.75" y="3" width="1.75" height="10" rx=".6"/><path d="M3 3.6v8.8c0 .4.45.63.78.4l6.32-4.4a.5.5 0 0 0 0-.8L3.78 3.2C3.45 2.97 3 3.2 3 3.6Z"/>',
  spk: '<path d="M2.25 6v4h2.5l3.5 3V3l-3.5 3ZM10.5 5.75a3 3 0 0 1 0 4.5M12.25 3.75a5.5 5.5 0 0 1 0 8.5"/>',
  'spk-off': '<path d="M2.25 6v4h2.5l3.5 3V3l-3.5 3ZM10.5 6l4 4M14.5 6l-4 4"/>',
  lock: '<path d="M4 7.25h8v6.5H4ZM5.5 7.25V5a2.5 2.5 0 0 1 5 0v2.25"/>',
  unlock: '<path d="M4 7.25h8v6.5H4ZM5.5 7.25V5a2.5 2.5 0 0 1 4.9-.7"/>',
  eye: '<path d="M1.5 8S4 3.25 8 3.25 14.5 8 14.5 8 12 12.75 8 12.75 1.5 8 1.5 8Z"/><circle cx="8" cy="8" r="2"/>',
  'eye-off': '<path d="M1.5 8S4 3.25 8 3.25 14.5 8 14.5 8 12 12.75 8 12.75 1.5 8 1.5 8ZM2.5 2.5l11 11"/>',
  magnet: '<path d="M3 2.75v5a5 5 0 0 0 10 0v-5h-3v5a2 2 0 0 1-4 0v-5ZM3 5.25h3M10 5.25h3"/>',
  ripple: '<path d="M1.75 4.5h3.5v7h-3.5M14.25 4.5h-3.5v7h3.5M9.5 8H6.75M8 6.5 6.5 8 8 9.5"/>',
  zin: '<circle cx="7" cy="7" r="4.25"/><path d="M10.25 10.25l3.5 3.5M5 7h4M7 5v4"/>',
  zout: '<circle cx="7" cy="7" r="4.25"/><path d="M10.25 10.25l3.5 3.5M5 7h4"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  x: '<path d="M4 4l8 8M12 4l-8 8"/>',
  warn: '<path d="M8 2 14.5 13.5h-13ZM8 6.5v3M8 11.5v.01"/>',
  reset: '<path d="M2.75 3.25v3h3M3.1 6.25A5.25 5.25 0 1 1 3.75 10.5"/>',
  detach: '<path d="M7 4.25l1.25-1.25a2.65 2.65 0 0 1 3.75 3.75L10.75 8M9 11.75l-1.25 1.25a2.65 2.65 0 0 1-3.75-3.75L5.25 8M2 5.5h1.5M5.5 2v1.5M14 10.5h-1.5M10.5 14v-1.5"/>',
  film: '<path d="M2.25 2.75h11.5v10.5H2.25ZM5 2.75v10.5M11 2.75v10.5M2.25 6H5M2.25 10H5M11 6h2.75M11 10h2.75"/>',
  cc: '<path d="M1.75 3.75h12.5v8.5H1.75ZM4.25 9.25h4.5M10.25 9.25h1.5M4.25 6.75h1.5M7.25 6.75h4.5"/>',
  music: '<path d="M6 12V3.5l7-1.5v8.5"/><circle cx="4.5" cy="12" r="1.5"/><circle cx="11.5" cy="10.5" r="1.5"/>',
  settings: '<path d="M6.77 3.41 7.02 1.83 8.98 1.83 9.23 3.41 10.38 3.89 11.67 2.94 13.06 4.33 12.11 5.62 12.59 6.77 14.17 7.02 14.17 8.98 12.59 9.23 12.11 10.38 13.06 11.67 11.67 13.06 10.38 12.11 9.23 12.59 8.98 14.17 7.02 14.17 6.77 12.59 5.63 12.11 4.33 13.06 2.94 11.67 3.89 10.38 3.41 9.23 1.83 8.98 1.83 7.02 3.41 6.77 3.89 5.62 2.94 4.33 4.33 2.94 5.62 3.89Z"/><circle cx="8" cy="8" r="2"/>',
};

/** Solid shapes (transport): filled with currentColor, no outline. Everything else is a 1.5 px line drawing. */
const FILLED: ReadonlySet<IconName> = new Set<IconName>(['play', 'pause', 'back', 'fwd']);

/** Decorative: the button that holds it carries the accessible name. `data-icon` names the shape (e2e reads it). */
export function Icon({ name, size = 16 }: { name: IconName; size?: 16 | 20 }) {
  const filled = FILLED.has(name);
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill={filled ? 'currentColor' : 'none'}
      stroke={filled ? 'none' : 'currentColor'}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={name}
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] }}
    />
  );
}
