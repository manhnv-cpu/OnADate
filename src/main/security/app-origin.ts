// The packaged renderer is served from a privileged custom scheme, not file:// (a file:// page can fetch/img/script any
// file the user can read without going through the path guard). Page origin = exactly `app://beto`.
export const APP_SCHEME = 'app';
export const APP_HOST = 'beto';
export const APP_ORIGIN = `${APP_SCHEME}://${APP_HOST}`;
export const APP_ENTRY_URL = `${APP_ORIGIN}/index.html`;

/** True for exactly app://beto (no port, no credentials). Hostname case matters: only the lowercase form is ours. */
export function isAppUrl(u: URL): boolean {
  return u.protocol === `${APP_SCHEME}:` && u.hostname === APP_HOST && u.port === '' && u.username === '' && u.password === '';
}
