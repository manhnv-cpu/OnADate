// app://beto/<file>: serves the built renderer (out/renderer) and nothing else. Registered as a privileged scheme before
// 'ready'; the handler is installed after 'ready' on the main window's session only (beto-session.ts) and answers 404 for
// anything resolveAppRequest() refuses.
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CustomScheme } from 'electron';
import { log } from '../logging/logger';
import { APP_SCHEME } from '../security/app-origin';
import { resolveAppRequest } from './app-file-resolver';
import { betoSession } from './beto-session';
import { errorCode } from '../jobs/error-code';

/** Built renderer directory (`__dirname` is out/main inside the bundle). */
export const rendererDir = (): string => join(__dirname, '../renderer');

export function appSchemeRegistration(): CustomScheme {
  return { scheme: APP_SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true } };
}

const HEADERS = { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-cache' };

export function registerAppProtocolHandler(dir: string): void {
  betoSession().protocol.handle(APP_SCHEME, async (request) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { ...HEADERS, Allow: 'GET, HEAD' } });
    const file = resolveAppRequest(dir, request.url);
    if (!file) return new Response('Not found', { status: 404, headers: HEADERS });
    try {
      const body = await readFile(file.path);
      return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: { ...HEADERS, 'Content-Type': file.mime } });
    } catch (err) {
      log.warn('app protocol read failed', { code: errorCode(err) });
      return new Response('Not found', { status: 404, headers: HEADERS });
    }
  });
}
