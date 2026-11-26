// beto-media:// registration. The request handling is in media-protocol-handler.ts (Electron-free, tested in
// tests/integration/media/protocol-*.test.ts).
//
// beto-media://local/<percent-encoded absolute path> serves DERIVED media to the renderer (proxies, thumbnail sprites,
// waveform peaks). The renderer page origin is app://beto (see window/app-protocol.ts). Security audit S-04 requirements,
// as amended by the P04 audit (owner decisions D7/D8), plus the P00 spike facts:
//  1. Path: fromMediaUrl(url) -> resolveAllowed(p, 'read') (security/path-guard.ts). Open the RETURNED canonical string with
//     O_RDONLY|O_NOFOLLOW|O_NONBLOCK, fstat().isFile() (no FIFO/device), else 404. Missing and denied paths get the same 404.
//     Serve ONLY files under the app derived dirs (proxies/thumbs/waveforms): never originals, never other files under a
//     read-granted folder, never userData (D8). The preview phase uses proxies; if it ever needs an original it must be
//     added as an exact read-granted file, never a read directory.
//  2. Methods: GET and HEAD only (405 otherwise).
//  3. Range: accept a single `bytes=a-b | a- | -n`; reject multi-range; clamp to the file size. 206 + Content-Range +
//     Accept-Ranges: bytes; 416 with `Content-Range: bytes */size` for an unsatisfiable range. `net.fetch(file://)` ignores
//     Range (spike), so answer it yourself: fs.createReadStream(path, { start, end }) -> Readable.toWeb -> Response.
//  4. Content-Type from an extension allow-list (video/mp4, video/quicktime, audio/mp4, audio/mpeg, audio/aac, audio/wav,
//     image/png, image/jpeg, application/octet-stream for waveform bins) + `X-Content-Type-Options: nosniff`.
//     Never text/html or JavaScript. `Cache-Control: no-cache` (derived files are regenerated under the same name).
//  5. CORS/caller: every response carries `Access-Control-Allow-Origin: app://beto` exactly + `Vary: Origin`, never `*`/`null`.
//     A request with an `Origin` header other than app://beto (including `null`) gets 403. A request WITHOUT `Origin` is
//     served: Electron 45 `protocol.handle` does not pass `Origin` for `fetch` and `<video crossorigin>` (measured in P04).
//     ACAO is NOT a barrier: Electron 45 does not apply CORS to `protocol.handle` responses (measured in T-023: a document
//     of origin `evil://x` or `null` read the whole body, from a Worker too). The real barrier: the `app` and `beto-media`
//     handlers are registered on the dedicated session `session.fromPartition('persist:beto')` (window/beto-session.ts) that
//     only the main window uses (`webPreferences.session`), NOT on `defaultSession`. The permission handler
//     (`denyAllPermissions`) is installed for that session too, and `sendToRenderer` only talks to the main window. Keep
//     blocking navigation, `window.open`, webview and frames (AC-039). Test:
//     test_mediaProtocol_window_in_default_session_cannot_fetch_beto_media (tests/e2e/security).
//     The renderer must use crossorigin="anonymous" on <video>/<img> so WebGL texImage2D is not tainted (spike: a
//     cross-origin video without CORS throws SecurityError).
//  6. Abort: destroy the read stream when `request.signal` aborts (fd leak / DoS); at most 64 streams are open at once (503).
//  7. The scheme needs `stream: true`, `supportFetchAPI`, `corsEnabled` (declared below).
// Still to add by the preview phase: test_preview_webgl_upload_from_beto_media_succeeds (renderer-side, needs <video crossorigin>).
import type { CustomScheme } from 'electron';
import { MEDIA_SCHEME } from '@shared/media-url';
import { appPaths } from '../paths/app-paths';
import { APP_ORIGIN } from '../security/app-origin';
import { resolveAllowed } from '../security/path-guard';
import { betoSession } from '../window/beto-session';
import { createDerivedDirsMatcher } from '../cache/derived-dirs';
import { createMediaHandler } from './media-protocol-handler';

export { MEDIA_SCHEME };

/** Passed to protocol.registerSchemesAsPrivileged together with the app scheme (see index.ts); must happen before 'ready'. */
export function mediaSchemeRegistration(): CustomScheme {
  return { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } };
}

/** Must run after app 'ready'. Registered on the main window's session only (beto-session.ts). */
export function registerMediaProtocolHandler(): void {
  const paths = appPaths();
  const handler = createMediaHandler({ resolveAllowed, appOrigin: APP_ORIGIN, isDerivedPath: createDerivedDirsMatcher([paths.proxies, paths.thumbs, paths.waveforms]) });
  betoSession().protocol.handle(MEDIA_SCHEME, handler);
}
