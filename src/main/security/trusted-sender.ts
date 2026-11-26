// Which page may talk to the IPC router: only our own renderer, i.e. the exact origin app://beto (packaged and unpackaged
// builds) or the electron-vite dev server origin (unpackaged only, see window/renderer-url.ts). file: pages are never trusted.
import { isAppUrl } from './app-origin';

export interface TrustedOrigins {
  devServerUrl?: string | undefined;
}

// Only http(s) dev servers have a real origin. file:/data:/blob: URLs have the opaque origin "null", which would equal
// every other opaque-origin page, so a dev URL with such a scheme trusts nothing.
const isTcpOrigin = (u: URL): boolean => (u.protocol === 'http:' || u.protocol === 'https:') && u.host !== '';

export function isTrustedUrl(url: string | undefined | null, origins: TrustedOrigins): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (isAppUrl(parsed)) return true;
    if (origins.devServerUrl === undefined) return false;
    const dev = new URL(origins.devServerUrl);
    return isTcpOrigin(dev) && isTcpOrigin(parsed) && parsed.origin === dev.origin;
  } catch {
    return false;
  }
}
