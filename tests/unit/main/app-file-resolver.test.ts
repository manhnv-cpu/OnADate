import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { resolveAppRequest, segmentsFromPathname } from '../../../src/main/window/app-file-resolver';

let base: string;
let renderer: string;
beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'beto-app-')));
  renderer = join(base, 'renderer');
  mkdirSync(join(renderer, 'assets'), { recursive: true });
  writeFileSync(join(renderer, 'index.html'), '<html></html>');
  writeFileSync(join(renderer, 'assets', 'index-abc.js'), 'void 0');
  writeFileSync(join(renderer, 'assets', 'index-abc.css'), 'a{}');
  writeFileSync(join(base, 'secret.txt'), 'SECRET');
});
afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('appFileResolver', () => {
  it('test_appFileResolver_root_serves_index_html', () => {
    expect(resolveAppRequest(renderer, 'app://beto/')).toEqual({ path: join(renderer, 'index.html'), mime: 'text/html; charset=utf-8' });
    expect(resolveAppRequest(renderer, 'app://beto/index.html')?.path).toBe(join(renderer, 'index.html'));
  });

  it('test_appFileResolver_assets_get_extension_mime', () => {
    expect(resolveAppRequest(renderer, 'app://beto/assets/index-abc.js')?.mime).toBe('text/javascript; charset=utf-8');
    expect(resolveAppRequest(renderer, 'app://beto/assets/index-abc.css')?.mime).toBe('text/css; charset=utf-8');
  });

  it('test_appFileResolver_missing_file_returns_null', () => {
    expect(resolveAppRequest(renderer, 'app://beto/nope.js')).toBeNull();
  });

  it('test_appFileResolver_directory_returns_null', () => {
    expect(resolveAppRequest(renderer, 'app://beto/assets')).toBeNull();
    expect(resolveAppRequest(renderer, 'app://beto/assets/')).toBeNull();
  });

  // The WHATWG URL parser already collapses `..`/`%2e%2e` in a full URL, and the later "inside the renderer dir" check
  // catches the rest, so end-to-end cases cannot prove the resolver's own rules. These test segmentsFromPathname directly:
  // each case below fails when its own rule is deleted.
  it.each([
    ['dot-dot segment', '/../secret.txt'],
    ['percent-encoded dot-dot segment', '/%2e%2e/secret.txt'],
    ['mixed-case encoded dot-dot', '/assets/%2E%2e/secret.txt'],
    ['dot segment', '/assets/./index.js'],
    ['empty segment (double slash)', '//etc/hosts'],
    ['encoded slash', '/assets/..%2F..%2Fsecret.txt'],
    ['encoded backslash', '/assets/..%5C..%5Csecret.txt'],
    ['NUL byte', '/index.html%00.txt'],
    ['malformed percent escape', '/%E0%A4%A'],
  ])('test_appFileResolver_pathname_with_%s_is_rejected', (_rule, pathname) => {
    expect(segmentsFromPathname(pathname)).toBeNull();
  });

  it('test_appFileResolver_plain_pathnames_become_decoded_segments', () => {
    expect(segmentsFromPathname('/')).toEqual(['index.html']);
    expect(segmentsFromPathname('/assets/index-abc.js')).toEqual(['assets', 'index-abc.js']);
    expect(segmentsFromPathname('/a%20b.css')).toEqual(['a b.css']);
  });

  it.each(['app://beto/../secret.txt', 'app://beto/%2e%2e/secret.txt', 'app://beto/assets/..%2F..%2Fsecret.txt', 'app://beto//etc/hosts', 'app://beto/index.html%00.txt'])(
    'test_appFileResolver_traversal_url_%#_never_serves_a_file_outside_the_renderer_dir',
    (url) => {
      const file = resolveAppRequest(renderer, url);
      expect(file === null || file.path.startsWith(`${renderer}/`)).toBe(true);
      expect(file?.path).not.toBe(join(base, 'secret.txt'));
    },
  );

  it('test_appFileResolver_dotfiles_and_dot_directories_are_not_served_L7', () => {
    writeFileSync(join(renderer, '.hidden.js'), 'x');
    mkdirSync(join(renderer, '.git'));
    writeFileSync(join(renderer, '.git', 'config.js'), 'x');
    symlinkSync(join(renderer, '.hidden.js'), join(renderer, 'visible.js'));
    expect(resolveAppRequest(renderer, 'app://beto/.hidden.js')).toBeNull();
    expect(resolveAppRequest(renderer, 'app://beto/.git/config.js')).toBeNull();
    expect(resolveAppRequest(renderer, 'app://beto/visible.js')).toBeNull(); // alias to a dotfile
  });

  it('test_appFileResolver_source_maps_are_not_served_L7', () => {
    writeFileSync(join(renderer, 'assets', 'index-abc.js.map'), '{}');
    expect(resolveAppRequest(renderer, 'app://beto/assets/index-abc.js.map')).toBeNull();
  });

  it('test_appFileResolver_mime_comes_from_the_last_extension_only', () => {
    writeFileSync(join(renderer, 'evil.html.txt'), 'x');
    writeFileSync(join(renderer, 'UPPER.CSS'), 'a{}');
    writeFileSync(join(renderer, 'noext'), 'x');
    expect(resolveAppRequest(renderer, 'app://beto/evil.html.txt')?.mime).toBe('text/plain; charset=utf-8');
    expect(resolveAppRequest(renderer, 'app://beto/UPPER.CSS')?.mime).toBe('text/css; charset=utf-8');
    expect(resolveAppRequest(renderer, 'app://beto/noext')).toBeNull();
  });

  it('test_appFileResolver_symlink_out_of_renderer_dir_returns_null', () => {
    symlinkSync(join(base, 'secret.txt'), join(renderer, 'assets', 'leak.js'));
    symlinkSync(base, join(renderer, 'escape'));
    expect(resolveAppRequest(renderer, 'app://beto/assets/leak.js')).toBeNull();
    expect(resolveAppRequest(renderer, 'app://beto/escape/secret.txt')).toBeNull();
  });

  it('test_appFileResolver_symlink_inside_renderer_dir_is_served', () => {
    symlinkSync(join(renderer, 'assets', 'index-abc.js'), join(renderer, 'alias.js'));
    expect(resolveAppRequest(renderer, 'app://beto/alias.js')?.path).toBe(join(renderer, 'assets', 'index-abc.js'));
  });

  it('test_appFileResolver_other_host_scheme_port_or_userinfo_returns_null', () => {
    for (const url of ['app://evil/index.html', 'app://beto.evil.com/index.html', 'http://beto/index.html', 'file:///etc/hosts', 'app://beto:8080/index.html', 'app://user@beto/index.html', 'not a url']) {
      expect(resolveAppRequest(renderer, url)).toBeNull();
    }
  });

  it('test_appFileResolver_unknown_extension_returns_null_not_octet_stream', () => {
    writeFileSync(join(renderer, 'x.bin'), 'x');
    expect(resolveAppRequest(renderer, 'app://beto/x.bin')).toBeNull();
  });

  it('test_appFileResolver_query_and_fragment_are_ignored', () => {
    expect(resolveAppRequest(renderer, 'app://beto/index.html?x=1#y')?.path).toBe(join(renderer, 'index.html'));
  });
});
