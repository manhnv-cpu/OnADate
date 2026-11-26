// Maps an app://beto/<path> request to a file under the built renderer directory, or null (-> 404).
// Electron-free so it can be unit tested. Rules: exact origin, plain segments only (no `.`/`..`/empty/`/`/`\`/NUL after
// decoding), the canonical target must stay inside the canonical renderer dir (symlinks out are refused), regular file,
// no dotfiles / dot directories, and the extension (path.extname) must be on the MIME allow-list (no guessing, no
// application/octet-stream, no source maps).
import { statSync } from 'node:fs';
import { basename, extname, isAbsolute, join, relative } from 'node:path';
import { isAppUrl } from '../security/app-origin';
import { canonicalPath } from '../security/path-guard';

const MIME: Record<string, string> = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  mjs: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  ico: 'image/x-icon',
  woff2: 'font/woff2',
  woff: 'font/woff',
  ttf: 'font/ttf',
  otf: 'font/otf',
  txt: 'text/plain; charset=utf-8',
};

export interface AppFile {
  path: string;
  mime: string;
}

/** Decoded path segments of a URL pathname, or null when any segment could address anything but a plain name. */
export function segmentsFromPathname(pathname: string): string[] | null {
  if (pathname === '/' || pathname === '') return ['index.html'];
  const decoded: string[] = [];
  for (const part of pathname.split('/').slice(1)) {
    let segment: string;
    try {
      segment = decodeURIComponent(part);
    } catch {
      return null;
    }
    if (segment === '' || segment === '.' || segment === '..' || /[/\\]/.test(segment) || segment.includes('\u0000')) return null;
    decoded.push(segment);
  }
  return decoded;
}

function segmentsOf(url: string): string[] | null {
  try {
    const parsed = new URL(url);
    return isAppUrl(parsed) ? segmentsFromPathname(parsed.pathname) : null;
  } catch {
    return null;
  }
}

const isDotName = (name: string): boolean => name.startsWith('.');

export function resolveAppRequest(rendererDir: string, url: string): AppFile | null {
  const segments = segmentsOf(url);
  if (!segments || segments.some(isDotName)) return null;
  const root = canonicalPath(rendererDir);
  const target = canonicalPath(join(rendererDir, ...segments));
  if (root === null || target === null) return null;
  const rel = relative(root, target);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) return null;
  if (isDotName(basename(target))) return null; // a visible name that is a symlink to a dotfile
  const mime = MIME[extname(target).slice(1).toLowerCase()];
  if (!mime) return null;
  try {
    if (!statSync(target).isFile()) return null;
  } catch {
    return null;
  }
  return { path: target, mime };
}
