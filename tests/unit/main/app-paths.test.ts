import { describe, expect, it } from 'vitest';
import { resolveAppPaths } from '../../../src/main/paths/app-paths-resolve';

const base = { userDataDir: '/Users/an/Library/Application Support/BETO', cacheBaseDir: '/Users/an/Library/Caches', appName: 'BETO' };

describe('appPaths', () => {
  it('test_appPaths_default_layout_matches_database_design', () => {
    const p = resolveAppPaths({ ...base, isPackaged: true, env: {} });
    expect(p).toEqual({
      userData: '/Users/an/Library/Application Support/BETO',
      cache: '/Users/an/Library/Caches/BETO',
      autosave: '/Users/an/Library/Application Support/BETO/autosave',
      logs: '/Users/an/Library/Application Support/BETO/logs',
      proxies: '/Users/an/Library/Caches/BETO/proxies',
      thumbs: '/Users/an/Library/Caches/BETO/thumbs',
      waveforms: '/Users/an/Library/Caches/BETO/waveforms',
      exportTmp: '/Users/an/Library/Caches/BETO/export-tmp',
    });
  });

  it('test_appPaths_env_override_applies_when_not_packaged', () => {
    const p = resolveAppPaths({ ...base, isPackaged: false, env: { BETO_USER_DATA_DIR: '/tmp/ud', BETO_CACHE_DIR: '/tmp/cd' } });
    expect(p.userData).toBe('/tmp/ud');
    expect(p.cache).toBe('/tmp/cd');
    expect(p.autosave).toBe('/tmp/ud/autosave');
    expect(p.exportTmp).toBe('/tmp/cd/export-tmp');
  });

  it('test_appPaths_env_override_ignored_when_packaged', () => {
    const p = resolveAppPaths({ ...base, isPackaged: true, env: { BETO_USER_DATA_DIR: '/tmp/ud', BETO_CACHE_DIR: '/tmp/cd' } });
    expect(p.userData).toBe(base.userDataDir);
    expect(p.cache).toBe('/Users/an/Library/Caches/BETO');
  });

  it('test_appPaths_relative_env_override_is_ignored', () => {
    const p = resolveAppPaths({ ...base, isPackaged: false, env: { BETO_USER_DATA_DIR: 'relative/dir' } });
    expect(p.userData).toBe(base.userDataDir);
  });
});
