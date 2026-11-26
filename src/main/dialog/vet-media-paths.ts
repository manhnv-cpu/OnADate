// Decides which user-chosen paths (system dialog or Finder drop) become read grants.
// A path is granted only if its canonical (symlink-free) target is a regular file with an allowed extension. Everything else
// is reported back as `skipped` (the string the user picked, nothing else: no reason, no symlink target) and gets no grant.
// The same rule serves media (MEDIA_EXTENSIONS) and project files (PROJECT_EXTENSIONS).
import { lstatSync } from 'node:fs';
import { canonicalPath } from '../security/path-guard';
import { MEDIA_EXTENSIONS, hasExtension } from './allowed-extensions';

export interface VettedPaths {
  paths: string[];
  skipped: string[];
}

function isRegularFile(canonical: string): boolean {
  try {
    return lstatSync(canonical).isFile(); // canonical has no links; lstat so a swap to a link after canonicalisation is not followed
  } catch {
    return false;
  }
}

/**
 * `grant` receives the canonical path and returns the string the renderer must use later (the path guard's allowRead).
 * `paths` holds each canonical file once (first occurrence wins); a repeat is neither returned nor reported as skipped.
 */
export function vetPaths(picked: readonly string[], allowed: readonly string[], grant: (canonical: string) => string): VettedPaths {
  const paths: string[] = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const p of picked) {
    const canonical = canonicalPath(p); // check and use the same string
    if (canonical !== null && seen.has(canonical)) continue;
    if (canonical === null || !hasExtension(canonical, allowed) || !isRegularFile(canonical)) {
      skipped.push(p);
      continue;
    }
    const granted = grant(canonical);
    if (granted !== canonical) skipped.push(p); // the guard canonicalised somewhere else (file swapped meanwhile): do not hand it out
    else {
      seen.add(canonical);
      paths.push(granted);
    }
  }
  return { paths, skipped };
}

export function vetMediaPaths(picked: readonly string[], grant: (canonical: string) => string): VettedPaths {
  return vetPaths(picked, MEDIA_EXTENSIONS, grant);
}
