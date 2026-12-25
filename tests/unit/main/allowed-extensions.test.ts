import { describe, expect, it } from 'vitest';
import { IMAGE_EXTENSIONS, MEDIA_EXTENSIONS, PROJECT_EXTENSIONS, PROJECT_PANEL_FILTER_EXTENSIONS, ensureExtension, hasExtension } from '../../../src/main/dialog/allowed-extensions';
import { IMAGE_CODEC_BY_EXTENSION } from '../../../src/main/media/image-probe';

describe('allowedExtensions', () => {
  it('test_allowedExtensions_image_extensions_are_media', () => {
    // Arrange + Act + Assert: T-111, JPG/PNG are media; HEIC stays out (spike: this ffmpeg build cannot decode it) as do other picture formats
    expect([...IMAGE_EXTENSIONS]).toEqual(['jpg', 'jpeg', 'png']);
    for (const ext of IMAGE_EXTENSIONS) expect(MEDIA_EXTENSIONS).toContain(ext);
    expect(Object.keys(IMAGE_CODEC_BY_EXTENSION)).toEqual([...IMAGE_EXTENSIONS]); // the probe has a decoder for each, and only for these
    expect(hasExtension('/a/IMG_0001.JPG', MEDIA_EXTENSIONS)).toBe(true);
    expect(hasExtension('/a/scan.Jpeg', MEDIA_EXTENSIONS)).toBe(true);
    for (const name of ['/a/x.heic', '/a/x.tif', '/a/x.webp', '/a/x.gif', '/a/x.jp2']) expect(hasExtension(name, MEDIA_EXTENSIONS), name).toBe(false);
  });

  it('test_allowedExtensions_hasExtension_is_case_insensitive_and_exact', () => {
    expect(hasExtension('/a/Clip.MP4', MEDIA_EXTENSIONS)).toBe(true);
    expect(hasExtension('/a/clip.mp4.exe', MEDIA_EXTENSIONS)).toBe(false);
    expect(hasExtension('/a/mp4', MEDIA_EXTENSIONS)).toBe(false);
    expect(hasExtension('/a/.mp4', MEDIA_EXTENSIONS)).toBe(false);
    expect(hasExtension('/a/clip.txt', MEDIA_EXTENSIONS)).toBe(false);
  });

  it('test_allowedExtensions_ensureExtension_appends_when_missing_and_keeps_when_present', () => {
    expect(ensureExtension('/a/out', 'mp4')).toBe('/a/out.mp4');
    expect(ensureExtension('/a/out.txt', 'mp4')).toBe('/a/out.txt.mp4');
    expect(ensureExtension('/a/out.MP4', 'mp4')).toBe('/a/out.MP4');
  });

  it('test_allowedExtensions_project_extension_is_beto_json_only', () => {
    // Arrange + Act + Assert
    expect(PROJECT_EXTENSIONS).toEqual(['beto.json']);
    expect(hasExtension('/a/p.beto.json', PROJECT_EXTENSIONS)).toBe(true);
    expect(hasExtension('/a/P.Beto.JSON', PROJECT_EXTENSIONS)).toBe(true);
    expect(hasExtension('/a/p.json', PROJECT_EXTENSIONS)).toBe(false);
    expect(hasExtension('/a/p.beto', PROJECT_EXTENSIONS)).toBe(false);
    expect(hasExtension('/a/pbeto.json', PROJECT_EXTENSIONS)).toBe(false);
    expect(hasExtension('/a/.beto.json', PROJECT_EXTENSIONS)).toBe(false); // no name before the extension
    expect(hasExtension('/a/p.beto.json.txt', PROJECT_EXTENSIONS)).toBe(false);
  });

  it('test_allowedExtensions_panel_filter_for_projects_is_plain_json_because_macos_cannot_filter_multi_dot', () => {
    expect(PROJECT_PANEL_FILTER_EXTENSIONS).toEqual(['json']);
  });

  it('test_allowedExtensions_ensureExtension_beto_json_appends_or_converts_a_panel_added_json', () => {
    expect(ensureExtension('/a/vlog', 'beto.json')).toBe('/a/vlog.beto.json');
    expect(ensureExtension('/a/vlog.beto.json', 'beto.json')).toBe('/a/vlog.beto.json');
    expect(ensureExtension('/a/vlog.BETO.JSON', 'beto.json')).toBe('/a/vlog.BETO.JSON');
    expect(ensureExtension('/a/vlog.json', 'beto.json')).toBe('/a/vlog.beto.json'); // the panel added ".json" to a bare name
    expect(ensureExtension('/a/vlog.txt', 'beto.json')).toBe('/a/vlog.txt.beto.json');
    expect(ensureExtension('/a.dir.json/vlog', 'beto.json')).toBe('/a.dir.json/vlog.beto.json'); // only the file name is looked at
  });

  it('test_allowedExtensions_ensureExtension_beto_json_edge_names_are_pinned', () => {
    expect(ensureExtension('/a/a.beto.json.json', 'beto.json')).toBe('/a/a.beto.json'); // not a.beto.json.beto.json
    expect(ensureExtension('/a/.beto.json', 'beto.json')).toBe('/a/.beto.json'); // unchanged (not a usable project name: hasExtension needs a stem)
    expect(ensureExtension('/a/A.BETO.JSON', 'beto.json')).toBe('/a/A.BETO.JSON');
    expect(ensureExtension('/a/v.', 'beto.json')).toBe('/a/v.beto.json'); // trailing dots and spaces are trimmed first
    expect(ensureExtension('/a/v ', 'beto.json')).toBe('/a/v.beto.json');
    expect(ensureExtension('/a/v. .', 'beto.json')).toBe('/a/v.beto.json');
    expect(ensureExtension('/a/v.beto.json.', 'beto.json')).toBe('/a/v.beto.json');
    expect(ensureExtension('/a/vlog.json', 'beto.json')).toBe('/a/vlog.beto.json');
    expect(ensureExtension('/a/vlog', 'beto.json')).toBe('/a/vlog.beto.json');
    expect(ensureExtension('/a/out.', 'mp4')).toBe('/a/out.mp4');
  });
});
