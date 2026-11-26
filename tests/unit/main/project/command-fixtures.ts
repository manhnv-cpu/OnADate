// Shared setup of the project-commands specs: temp dir, in-memory recent list, private path guard.
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach } from 'vitest';
import { createProjectCommands } from '../../../../src/main/project/project-commands';
import type { RecentLike } from '../../../../src/main/project/project-commands';
import { createPathGuard } from '../../../../src/main/security/path-guard';
import { makeProject } from '../../../support/project-builder';

export const paths = { dir: '', autosaveDir: '' };
export function useTempDirs(): void {
  beforeEach(() => {
    paths.dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cmd-')));
    paths.autosaveDir = join(paths.dir, 'app', 'autosave');
    mkdirSync(paths.autosaveDir, { recursive: true });
  });
  afterEach(() => rmSync(paths.dir, { recursive: true, force: true }));
}

export function memoryRecent(initial: string[] = []): RecentLike & { added: { path: string; name: string }[] } {
  const known = new Set(initial);
  const added: { path: string; name: string }[] = [];
  return { added, add: async (path, name) => void (known.add(path), added.push({ path, name })), has: async (path) => known.has(path) };
}
export function setup(recentPaths: string[] = []) {
  const guard = createPathGuard();
  const recent = memoryRecent(recentPaths);
  return { guard, recent, commands: createProjectCommands({ guard, autosaveDir: paths.autosaveDir, recent }) };
}
export const writeProject = (name: string, p = makeProject()): string => {
  const file = join(paths.dir, name);
  writeFileSync(file, JSON.stringify(p));
  return file;
};
