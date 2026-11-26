import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PROJECT_EXTENSIONS } from '../../../src/main/dialog/allowed-extensions';
import { vetMediaPaths, vetPaths } from '../../../src/main/dialog/vet-media-paths';

let dir: string;
let granted: string[];
const grant = (canonical: string): string => {
  granted.push(canonical);
  return canonical;
};
beforeEach(() => {
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-vet-')));
  granted = [];
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('vetMediaPaths', () => {
  it('test_vetMediaPaths_regular_media_file_is_granted_and_returned', () => {
    // Arrange
    writeFileSync(join(dir, 'clip.mp4'), 'x');
    // Act
    const result = vetMediaPaths([join(dir, 'clip.mp4')], grant);
    // Assert
    expect(result).toEqual({ paths: [join(dir, 'clip.mp4')], skipped: [] });
    expect(granted).toEqual([join(dir, 'clip.mp4')]);
  });

  it('test_vetMediaPaths_wrong_extension_is_skipped_and_not_granted', () => {
    writeFileSync(join(dir, 'notes.txt'), 'x');
    const result = vetMediaPaths([join(dir, 'notes.txt')], grant);
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'notes.txt')] });
    expect(granted).toEqual([]);
  });

  it('test_vetMediaPaths_directory_named_like_media_is_skipped', () => {
    mkdirSync(join(dir, 'looks-like.mp4'));
    const result = vetMediaPaths([join(dir, 'looks-like.mp4')], grant);
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'looks-like.mp4')] });
    expect(granted).toEqual([]);
  });

  it('test_vetMediaPaths_missing_file_is_skipped', () => {
    const result = vetMediaPaths([join(dir, 'gone.mp4')], grant);
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'gone.mp4')] });
    expect(granted).toEqual([]);
  });

  it('test_vetMediaPaths_symlink_to_non_media_is_skipped_and_reports_the_picked_path_not_the_target', () => {
    // Arrange: media-looking name, secret target
    writeFileSync(join(dir, 'secret.txt'), 'x');
    symlinkSync(join(dir, 'secret.txt'), join(dir, 'link.mp4'));
    // Act
    const result = vetMediaPaths([join(dir, 'link.mp4')], grant);
    // Assert
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'link.mp4')] });
    expect(granted).toEqual([]);
  });

  it('test_vetMediaPaths_symlink_to_real_media_is_granted_on_the_canonical_target', () => {
    writeFileSync(join(dir, 'real.mov'), 'x');
    symlinkSync(join(dir, 'real.mov'), join(dir, 'alias.mp4'));
    const result = vetMediaPaths([join(dir, 'alias.mp4')], grant);
    expect(result).toEqual({ paths: [join(dir, 'real.mov')], skipped: [] });
    expect(granted).toEqual([join(dir, 'real.mov')]);
  });

  it('test_vetMediaPaths_mixed_batch_splits_into_granted_and_skipped_without_overlap', () => {
    // Arrange
    writeFileSync(join(dir, 'a.mp4'), 'x');
    writeFileSync(join(dir, 'b.wav'), 'x');
    writeFileSync(join(dir, 'c.txt'), 'x');
    const input = [join(dir, 'a.mp4'), join(dir, 'c.txt'), join(dir, 'b.wav'), join(dir, 'nope.mp4')];
    // Act
    const result = vetMediaPaths(input, grant);
    // Assert
    expect(result.paths).toEqual([join(dir, 'a.mp4'), join(dir, 'b.wav')]);
    expect(result.skipped).toEqual([join(dir, 'c.txt'), join(dir, 'nope.mp4')]);
    expect(result.skipped.filter((p) => granted.includes(p))).toEqual([]);
  });

  it('test_vetMediaPaths_relative_or_unusable_path_is_skipped', () => {
    const result = vetMediaPaths(['relative/clip.mp4', 'bad\u0000.mp4'], grant);
    expect(result).toEqual({ paths: [], skipped: ['relative/clip.mp4', 'bad\u0000.mp4'] });
    expect(granted).toEqual([]);
  });

  it('test_vetMediaPaths_empty_input_returns_empty_lists', () => {
    expect(vetMediaPaths([], grant)).toEqual({ paths: [], skipped: [] });
  });

  it('test_vetMediaPaths_symlink_to_a_directory_is_skipped', () => {
    mkdirSync(join(dir, 'real-dir'));
    symlinkSync(join(dir, 'real-dir'), join(dir, 'dirlink.mp4'));
    const result = vetMediaPaths([join(dir, 'dirlink.mp4')], grant);
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'dirlink.mp4')] });
    expect(granted).toEqual([]);
  });

  it('test_vetMediaPaths_mixed_case_extension_is_accepted', () => {
    writeFileSync(join(dir, 'Clip.MP4'), 'x');
    expect(vetMediaPaths([join(dir, 'Clip.MP4')], grant)).toEqual({ paths: [join(dir, 'Clip.MP4')], skipped: [] });
  });

  it('test_vetMediaPaths_same_file_spelled_several_ways_is_returned_and_granted_once', () => {
    // Arrange: the file, a link to it, the file again, and a `..` spelling of it
    writeFileSync(join(dir, 'clip.mp4'), 'x');
    mkdirSync(join(dir, 'sub'));
    symlinkSync(join(dir, 'clip.mp4'), join(dir, 'alias.mov'));
    const input = [join(dir, 'clip.mp4'), join(dir, 'alias.mov'), join(dir, 'clip.mp4'), join(dir, 'sub', '..', 'clip.mp4')];
    // Act
    const result = vetMediaPaths(input, grant);
    // Assert: first occurrence wins, repeats are neither returned nor reported as skipped
    expect(result).toEqual({ paths: [join(dir, 'clip.mp4')], skipped: [] });
    expect(granted).toEqual([join(dir, 'clip.mp4')]);
  });

  it('test_vetMediaPaths_grant_that_returns_another_path_than_the_vetted_one_is_skipped', () => {
    // Arrange: the file was swapped for a link between the check and the grant, so the guard canonicalised elsewhere
    writeFileSync(join(dir, 'clip.mp4'), 'x');
    const result = vetMediaPaths([join(dir, 'clip.mp4')], () => join(dir, 'elsewhere.txt'));
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'clip.mp4')] });
  });
});

describe('vetPaths for project files', () => {
  it('test_vetPaths_symlink_to_a_non_project_file_is_skipped_even_when_the_link_name_ends_beto_json', () => {
    writeFileSync(join(dir, 'secret.txt'), 'x');
    symlinkSync(join(dir, 'secret.txt'), join(dir, 'evil.beto.json'));
    const result = vetPaths([join(dir, 'evil.beto.json')], PROJECT_EXTENSIONS, grant);
    expect(result).toEqual({ paths: [], skipped: [join(dir, 'evil.beto.json')] });
    expect(granted).toEqual([]);
  });

  it('test_vetPaths_symlink_to_a_real_beto_json_is_granted_on_the_canonical_target', () => {
    writeFileSync(join(dir, 'real.BETO.json'), '{}');
    symlinkSync(join(dir, 'real.BETO.json'), join(dir, 'alias.beto.json'));
    const result = vetPaths([join(dir, 'alias.beto.json')], PROJECT_EXTENSIONS, grant);
    expect(result).toEqual({ paths: [join(dir, 'real.BETO.json')], skipped: [] });
  });

  it('test_vetPaths_plain_json_and_directory_are_skipped', () => {
    writeFileSync(join(dir, 'settings.json'), '{}');
    mkdirSync(join(dir, 'folder.beto.json'));
    const input = [join(dir, 'settings.json'), join(dir, 'folder.beto.json')];
    expect(vetPaths(input, PROJECT_EXTENSIONS, grant)).toEqual({ paths: [], skipped: input });
    expect(granted).toEqual([]);
  });
});
