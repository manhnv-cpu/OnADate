// Guard (T-107): an e2e test that needs vendor/ffmpeg or the generated fixture media must carry the Playwright tag `@media`,
// because CI runs `npm run test:e2e:ci` (= `--grep-invert @media`) and the CI runner has neither (both are git-ignored).
// Detection is textual: a test is "media" when its title says ffmpeg, its body, or a `beforeEach`/`beforeAll` hook of its file, mentions a seed helper,
// a literal (`vendor/ffmpeg`, `fixtures/media/generated`), or any function/const (helper file or same spec) that does.
// Env BETO_E2E_GUARD_ROOT points the scan at another checkout (negative control on a scratch copy); default = this repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = process.env.BETO_E2E_GUARD_ROOT ?? join(import.meta.dirname, '..', '..');
const SEEDS = ['fixturePath', 'importFixtures', 'importFixtureAssets', 'importWithProxies', 'waitForProxy', 'saveProjectAndMoveMedia', 'openSixtySecondProject'];
const LITERALS = ['vendor/ffmpeg', 'fixtures/media/generated'];
const word = (name) => new RegExp(`\\b${name}\\b`);

function skipString(src, i) {
  const q = src[i];
  for (let j = i + 1; j < src.length; j += 1) {
    if (src[j] === '\\') j += 1;
    else if (src[j] === q) return j + 1;
    else if (q === '`' && src[j] === '$' && src[j + 1] === '{') j = skipBraces(src, j + 1) - 1;
  }
  return src.length;
}
function skipBraces(src, i) {
  let depth = 0;
  for (let j = i; j < src.length; j += 1) {
    if (/["'`]/.test(src[j])) j = skipString(src, j) - 1;
    else if (src[j] === '{') depth += 1;
    else if (src[j] === '}' && (depth -= 1) === 0) return j + 1;
  }
  return src.length;
}
function skipRegex(src, i) {
  let inClass = false;
  for (let j = i + 1; j < src.length && src[j] !== '\n'; j += 1) {
    if (src[j] === '\\') j += 1;
    else if (src[j] === '[') inClass = true;
    else if (src[j] === ']') inClass = false;
    else if (src[j] === '/' && !inClass) return j + 1;
  }
  return i + 1;
}
const blank = (text) => text.replace(/[^\n]/g, ' ');

/** Source with comments and regex literals blanked (newlines kept, so offsets and line numbers stay the same). */
export function stripNoise(src) {
  let out = '';
  let prev = ';';
  for (let i = 0; i < src.length; ) {
    const c = src[i];
    let stop = i + 1;
    if (c === '/' && src[i + 1] === '/') {
      stop = src.indexOf('\n', i) < 0 ? src.length : src.indexOf('\n', i);
      out += blank(src.slice(i, stop));
    } else if (c === '/' && src[i + 1] === '*') {
      stop = src.indexOf('*/', i + 2) < 0 ? src.length : src.indexOf('*/', i + 2) + 2;
      out += blank(src.slice(i, stop));
    } else if (/["'`]/.test(c)) {
      stop = skipString(src, i);
      out += src.slice(i, stop);
      prev = c;
    } else if (c === '/' && /[(,=:[!&|?{};]/.test(prev) && skipRegex(src, i) > i + 1) {
      stop = skipRegex(src, i);
      out += blank(src.slice(i, stop));
      prev = ')';
    } else {
      out += c;
      if (!/\s/.test(c)) prev = c;
    }
    i = stop;
  }
  return out;
}

/** Index just after the bracket that closes the one at `open`. */
function matchClose(src, open) {
  let depth = 0;
  for (let j = open; j < src.length; j += 1) {
    if (/["'`]/.test(src[j])) j = skipString(src, j) - 1;
    else if ('([{'.includes(src[j])) depth += 1;
    else if (')]}'.includes(src[j]) && (depth -= 1) === 0) return j + 1;
  }
  return src.length;
}

const DECL = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function\s*\*?\s*|const\s+|let\s+|var\s+|class\s+)(\w+)/;
const HOOK = /^test\.(?:beforeEach|beforeAll)\(/;
const TEST_CALL = /(?<![\w.])test(?:\.(?:only|skip|fixme))?\s*\(\s*(?=["'`])/g;

/** Top-level chunks (a chunk starts at a column-0 letter): { name?, hook, text, start }. */
function chunks(stripped) {
  const out = [];
  let offset = 0;
  for (const line of stripped.split('\n')) {
    if (/^[A-Za-z]/.test(line)) out.push({ text: line, start: offset });
    else if (out.length > 0) out.at(-1).text += `\n${line}`;
    offset += line.length + 1;
  }
  return out.map((c) => ({ ...c, name: DECL.exec(c.text)?.[1], hook: HOOK.test(c.text) }));
}

const isMedia = (text, names) => LITERALS.some((l) => text.includes(l)) || [...names].some((n) => word(n).test(text));

/** Grows `names` with every declaration whose text mentions a name already in it, until nothing changes. */
function closeOver(decls, names) {
  for (let grew = true; grew; ) {
    grew = false;
    for (const d of decls) {
      if (!d.name || names.has(d.name) || !isMedia(d.text, names)) continue;
      names.add(d.name);
      grew = true;
    }
  }
}

function listTs(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? listTs(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : []));
}

/** Files = { relativePath: source }. Returns { offenders: ['file:line title'], missingSeeds: [name] }. */
export function scanMediaTags(files) {
  const parsed = Object.entries(files).map(([path, src]) => ({ path, stripped: stripNoise(src) }));
  const helpers = parsed.filter((f) => !f.path.endsWith('.spec.ts'));
  const globalNames = new Set(SEEDS);
  closeOver(helpers.flatMap((f) => chunks(f.stripped)), globalNames);
  const declared = new Set(parsed.flatMap((f) => chunks(f.stripped).map((c) => c.name)));
  const missingSeeds = SEEDS.filter((s) => !declared.has(s));
  const offenders = [];
  for (const { path, stripped } of parsed.filter((f) => f.path.endsWith('.spec.ts'))) {
    const parts = chunks(stripped);
    const names = new Set(globalNames);
    closeOver(parts.filter((c) => !c.hook), names);
    const hookUsesMedia = parts.some((c) => c.hook && isMedia(c.text, names));
    for (const m of stripped.matchAll(TEST_CALL)) {
      const open = m.index + m[0].lastIndexOf('(');
      const call = stripped.slice(open, matchClose(stripped, open));
      const arrow = call.indexOf('=>');
      const head = arrow < 0 ? '' : call.slice(0, arrow);
      const title = /^\(\s*(["'`])(.*?)\1/s.exec(call)?.[2] ?? '?';
      // A test generated by a loop (`for (const m of modals) test(...)`) is judged with its whole loop statement.
      const owner = parts.findLast((c) => c.start <= m.index);
      const scope = owner && !owner.text.startsWith('test') ? owner.text : call;
      const media = hookUsesMedia || /ffmpeg/i.test(title) || isMedia(scope, names);
      if (media && !/tag\s*:[^}]*@media/.test(head)) {
        offenders.push(`${path}:${stripped.slice(0, m.index).split('\n').length} ${title}`);
      }
    }
  }
  return { offenders, missingSeeds };
}

function readE2e() {
  const dir = join(ROOT, 'tests', 'e2e');
  return Object.fromEntries(listTs(dir).map((f) => [relative(ROOT, f), readFileSync(f, 'utf8')]));
}

test('test_e2eMediaTag_every_test_using_media_helpers_carries_the_media_tag', () => {
  // Arrange: every e2e spec and helper file of the checkout under test
  const files = readE2e();
  // Act
  const { offenders } = scanMediaTags(files);
  // Assert: an untagged media test would run on CI, where vendor/ffmpeg and the generated fixtures do not exist
  assert.ok(Object.keys(files).length > 0, `no .ts files found under ${ROOT}/tests/e2e`);
  assert.deepEqual(offenders, [], `add { tag: '@media' } to these tests:\n${offenders.join('\n')}`);
});

test('test_e2eMediaTag_every_seed_helper_is_still_declared_in_the_e2e_folder', () => {
  // Arrange + Act
  const { missingSeeds } = scanMediaTags(readE2e());
  // Assert: a renamed helper would otherwise blind the guard without a failure
  assert.deepEqual(missingSeeds, [], `update SEEDS in this file, these helpers no longer exist: ${missingSeeds.join(', ')}`);
});

test('test_e2eMediaTag_scanner_flags_an_untagged_media_test_and_accepts_a_tagged_one', () => {
  // Arrange: one helper that wraps a seed, a spec with an untagged and a tagged test, and a plain test
  const helper = "export async function openClips() { await importWithProxies(l, ['a.mp4']); }\nexport async function importWithProxies() {}\n";
  const spec = [
    "test('test_a_untagged', async () => {\n  await openClips();\n});",
    "test('test_b_tagged', { tag: '@media' }, async () => {\n  await openClips();\n});",
    "test('test_c_plain', async () => {\n  // importFixtures is only named in a comment\n  await page.click('x');\n});",
  ].join('\n');
  // Act
  const { offenders } = scanMediaTags({ 'tests/e2e/h.ts': helper, 'tests/e2e/s.spec.ts': spec });
  // Assert: only the untagged media test is reported
  assert.deepEqual(offenders, ['tests/e2e/s.spec.ts:1 test_a_untagged']);
});
