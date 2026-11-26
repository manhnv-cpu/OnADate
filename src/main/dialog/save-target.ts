// Vets the path a save panel returned before it receives a write grant (security re-audit N-01).
// The OS panel asks "Replace?" only for the name the user typed. When main appends the extension the final name was never
// confirmed, so a pre-existing file at the extended name is refused instead of silently granted. An export must also never
// target a file the session reads (the source media) while it is being read. The write grant lands on the canonical path, so
// that path (not just the name the panel returned) must carry the extension: a link `x.beto.json -> notes.txt` is refused.
import { lstatSync } from 'node:fs';
import { canonicalPath } from '../security/path-guard';
import { ensureExtension, hasExtension } from './allowed-extensions';

export type SaveTargetResult = { ok: true; path: string } | { ok: false; reason: 'exists' | 'is-input' | 'unresolvable' | 'extension-mismatch' };

export interface SaveTargetOptions {
  /** Called with the canonical target; true means "this file is an input that must not be overwritten". */
  isInput?: (canonical: string) => boolean;
}

function exists(path: string): boolean {
  try {
    lstatSync(path); // lstat: a dangling symlink counts as existing
    return true;
  } catch {
    return false;
  }
}

export function checkSaveTarget(panelPath: string, ext: string, options: SaveTargetOptions = {}): SaveTargetResult {
  const path = ensureExtension(panelPath, ext);
  if (path !== panelPath && exists(path)) return { ok: false, reason: 'exists' };
  const canonical = canonicalPath(path);
  if (canonical === null) return { ok: false, reason: 'unresolvable' };
  if (!hasExtension(canonical, [ext])) return { ok: false, reason: 'extension-mismatch' };
  if (options.isInput?.(canonical)) return { ok: false, reason: 'is-input' };
  return { ok: true, path };
}
