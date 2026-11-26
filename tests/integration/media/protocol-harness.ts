// Shared setup of the beto-media handler tests: a granted original folder, a derived-cache folder, real Request/Response.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { toMediaUrl } from '@shared/media-url';
import { createMediaHandler } from '../../../src/main/media/media-protocol-handler';
import type { MediaHandlerDeps } from '../../../src/main/media/media-protocol-handler';
import { createPathGuard } from '../../../src/main/security/path-guard';

export const ORIGIN = 'app://beto';
export const bytes = Buffer.from(Array.from({ length: 1000 }, (_, i) => i % 251));

export interface ProtocolHarness {
  dir: string;
  /** Derived-media folder (app directory): the only place beto-media serves from (audit S-04). `cached.mp4` lives here. */
  cacheDir: string;
  guard: ReturnType<typeof createPathGuard>;
  handle: (r: Request) => Promise<Response>;
  get(path: string, headers?: Record<string, string>, init?: RequestInit): Promise<Response>;
  cleanup(): void;
}

export function createProtocolHarness(extra: Partial<MediaHandlerDeps> = {}): ProtocolHarness {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-proto-')));
  const cacheDir = join(dir, 'cache');
  mkdirSync(cacheDir);
  const guard = createPathGuard();
  guard.allowAppDirectory(cacheDir);
  const handle = createMediaHandler({ resolveAllowed: guard.resolveAllowed, appOrigin: ORIGIN, isDerivedPath: (p) => p.startsWith(`${cacheDir}/`), ...extra });
  writeFileSync(join(dir, 'clip.mp4'), bytes); // an original the user granted: must NOT be served
  writeFileSync(join(cacheDir, 'cached.mp4'), bytes);
  guard.allowRead(join(dir, 'clip.mp4'));
  return {
    dir,
    cacheDir,
    guard,
    handle,
    get: (path, headers = { Origin: ORIGIN }, init = {}) => handle(new Request(toMediaUrl(path), { headers, ...init })),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
export const body = async (r: Response): Promise<Buffer> => Buffer.from(await r.arrayBuffer());
