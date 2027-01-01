// beto-cli on a schema-v3 project with a still-image clip, through the real launcher and the real Electron on out/main/cli.js:
// import (the picture becomes a `kind: 'image'` asset) -> validate -> render, then ffprobe and one decoded pixel read the mp4 back.
// One picture is named `img-a%03d.jpg`: FFmpeg image2 reads a `%03d` name as a numbered sequence unless the input carries `-pattern_type none`
// (clip-source-chain.ts sets it; the spawn policy refuses an image2 input without it), so dropping that flag turns this test red.
// The pictures are made at test time in the test's own folder; nothing binary is committed. Needs a build: run under the out/ lock after `npm run build`.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ProjectV1 } from '@shared/project/project-types';
import { makeClip, makeTrack } from '../../support/project-builder';
import { ffprobeJson, VENDOR_BIN } from '../media/media-harness';

const REPO = resolve(__dirname, '../../..');
const LAUNCHER = join(REPO, 'scripts/cli/beto-cli.mjs');
const ENTRY = join(REPO, 'out/main/cli.js');
const CLIP_SECONDS = 2;
const PRESET = { id: '1080p', width: 1920, height: 1080 };

let dir = '';
let tmpRoot = '';
beforeAll(() => {
  if (!existsSync(ENTRY)) throw new Error('out/main/cli.js is missing: run `npm run build` (under the out/ lock) before this test');
  dir = realpathSync(mkdtempSync(join(tmpdir(), 'beto-cli-image-clip-it-')));
  tmpRoot = join(dir, 'tmp'); // the CLI's os.tmpdir(): a leftover folder is attributable to this test
  mkdirSync(tmpRoot);
  mkdirSync(join(dir, 'media'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true })); // the folder made above

const env = (): NodeJS.ProcessEnv => {
  const { ELECTRON_RUN_AS_NODE: _drop, ...rest } = process.env;
  return { ...rest, TMPDIR: tmpRoot };
};
const cli = (...args: string[]) => spawnSync(process.execPath, [LAUNCHER, ...args], { encoding: 'utf8', env: env(), timeout: 90_000 });
const lastJson = (text: string): Record<string, unknown> => JSON.parse(text.trim().split('\n').at(-1) ?? '{}') as Record<string, unknown>;

/** A solid 640x480 JPEG named exactly `name` (`-update 1`: the image2 muxer writes the name as given, `%03d` included). */
function makePicture(name: string, color: 'red' | 'blue'): string {
  const staged = join(dir, 'media', 'staged.jpg');
  execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', '-f', 'lavfi', '-i', `color=c=${color}:s=640x480`, '-frames:v', '1', '-c:v', 'mjpeg', '-pix_fmt', 'yuvj420p', '-q:v', '3', '-update', '1', staged]);
  const path = join(dir, 'media', name);
  renameSync(staged, path);
  return path;
}

/** RGB of the 16x16 block at the centre of frame `atS` (the picture is letterboxed, so the centre is picture, the edges are black bars). */
function centreRgb(file: string, atS: number): number[] {
  const out = execFileSync(join(VENDOR_BIN, 'ffmpeg'), ['-v', 'error', '-nostdin', '-ss', String(atS), '-i', file, '-vf', 'crop=w=16:h=16:x=(iw-16)/2:y=(ih-16)/2,scale=w=1:h=1', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  return [...out.subarray(0, 3)];
}

describe('cliImageClipRender', () => {
  it.each([
    ['name_with_printf_pattern', 'img-a%03d.jpg'],
    ['plain_name', 'img-plain.jpg'],
  ])('test_cliImageClip_%s_import_validate_render_writes_an_mp4_showing_the_picture', (label, fileName) => {
    // Arrange: a picture on disk and an empty folder for the project (the CLI never creates folders)
    const picture = makePicture(fileName, 'red');
    // The trap: FFmpeg's default image2 reading finds a numbered sequence for `img-a%03d.jpg` only when a numbered sibling exists (with none, it falls
    // back to the literal file and the flag makes no difference). This blue sibling is what a missing `-pattern_type none` would read instead.
    if (fileName.includes('%03d')) makePicture(fileName.replace('%03d', '001'), 'blue');
    const projectDir = join(dir, `proj-${label}`);
    mkdirSync(projectDir);
    const project = join(projectDir, 'clip.beto.json');
    const output = join(projectDir, 'out.mp4');

    // Act 1: import makes a new 16:9 project with one image asset
    const imported = cli('import', picture, '--project', project, '--aspect', '16:9');
    expect(imported.status, imported.stderr).toBe(0);
    const added = (lastJson(imported.stdout).added as string[]) ?? [];
    expect(added).toHaveLength(1);
    const doc = JSON.parse(readFileSync(project, 'utf8')) as ProjectV1;
    expect(doc.schemaVersion).toBe(3);
    expect(doc.assets).toMatchObject([{ id: added[0], kind: 'image' }]);

    // Act 2: the CLI has no "add clip" command, so the clip goes into the file by hand (a video track holding the picture for 2 s)
    const track = makeTrack('video');
    const clip = makeClip({ trackId: track.id, assetId: added[0] ?? '', timelineStartUs: 0, sourceInUs: 0, sourceOutUs: CLIP_SECONDS * 1_000_000 });
    writeFileSync(project, JSON.stringify({ ...doc, tracks: [track], clips: [clip] }));
    const validated = cli('validate', project);
    expect(validated.status, validated.stderr).toBe(0);
    expect(lastJson(validated.stdout)).toMatchObject({ ok: true, errors: [] });

    // Act 3: render
    const rendered = cli('render', project, output, '--preset', PRESET.id, '--quality', '0');

    // Assert: exit 0, `done` event, the file is an h264 video of the preset size and the clip length, and the centre shows the (red) picture
    expect(rendered.status, `${rendered.stdout}\n${rendered.stderr}`).toBe(0);
    expect(lastJson(rendered.stdout)).toEqual({ type: 'done', outputPath: output });
    expect(existsSync(output)).toBe(true);
    const facts = ffprobeJson(output, 'stream=codec_type,codec_name,width,height:format=duration');
    const video = facts.streams.find((s) => s.codec_type === 'video');
    expect(video).toMatchObject({ codec_name: 'h264', width: PRESET.width, height: PRESET.height });
    expect(Number(facts.format.duration)).toBeCloseTo(CLIP_SECONDS, 1);
    const [r = 0, g = 255, b = 255] = centreRgb(output, 1);
    expect(r).toBeGreaterThan(180);
    expect(g).toBeLessThan(70);
    expect(b).toBeLessThan(70);
    // Assert: the CLI cleaned up after itself (no `beto-cli-*` folder in its TMPDIR)
    expect(readdirSync(tmpRoot).filter((n) => n.startsWith('beto-cli-'))).toEqual([]);
  }, 300_000); // up to 3 CLI spawns at 90 s each
});
