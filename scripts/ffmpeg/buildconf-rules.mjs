// Pure rules of the licence + attack-surface gate. Input = ffmpeg's text output; policy = configure-flags.txt.
export const EXPECTED_VERSION = '9.0.2';
// Substrings that are always a violation, so the message is explicit even though the allow-list would catch them too.
export const FORBIDDEN_FLAGS = ['--enable-gpl', '--enable-nonfree', '--enable-version3', '--enable-static', 'libx264', 'libx265', 'libfdk'];
export const FORBIDDEN_ENCODERS = ['libx264', 'libx265', 'libfdk_aac'];
// Filters whose options read or write a file by name (S-05, review N1): a string reaching a filter option could read local files
// (movie, lut3d, ...) or overwrite one (metadata:file). They are named so the message is explicit even though the allow-list catches them too.
// `ssim` (option stats_file writes a file) is deliberately NOT listed: golden tests need it and app code never sets stats_file
// (security-auditor rules on keeping it).
export const FORBIDDEN_FILTERS = [
  'movie', 'amovie', 'lut3d', 'haldclut', 'sendcmd', 'asendcmd', 'sofalizer',
  'curves', 'arnndn', 'fieldhint', 'psnr', 'vmafmotion', 'metadata', 'ametadata',
];
// libavfilter compiles these four in whatever --enable-filter says (libavfilter/allfilters.c "buffer*"); ffmpeg cannot build a graph without them.
export const ALWAYS_ON_FILTERS = ['buffer', 'buffersink', 'abuffer', 'abuffersink'];
export const REQUIRED_ENCODERS = ['h264_videotoolbox', 'hevc_videotoolbox', 'aac', 'png'];
export const LICENSE_MARKERS = ['GNU Lesser General Public', 'version 2.1']; // LGPL 2.1 only; `-L` prints v3 text for --enable-version3

export const TEST_ONLY_BEGIN = '# @test-only-begin';
export const TEST_ONLY_END = '# @test-only-end';

/** Names of the `--enable-filter=` lines between the test-only markers (C-1). Throws on missing/unbalanced/foreign content: fail closed. */
function parseTestOnlyBlock(flagsText) {
  const fail = (why) => { throw new Error(`policy error: test-only filter block in configure-flags.txt ${why}`); };
  let state = 'before';
  const names = [];
  for (const raw of flagsText.split('\n')) {
    const line = raw.trim();
    if (line.includes('@test-only') && line !== TEST_ONLY_BEGIN && line !== TEST_ONLY_END) fail(`has a malformed marker: ${JSON.stringify(line)}`);
    if (line === TEST_ONLY_BEGIN) { if (state !== 'before') fail('has more than one begin marker'); state = 'inside'; continue; }
    if (line === TEST_ONLY_END) { if (state !== 'inside') fail('has an end marker without a matching begin before it, or a second end'); state = 'after'; continue; }
    if (state !== 'inside' || !line || line.startsWith('#')) continue;
    if (!line.startsWith('--enable-filter=')) fail(`may only hold --enable-filter= lines, found ${line}`);
    names.push(...line.slice('--enable-filter='.length).split(','));
  }
  if (state === 'before') fail('is missing (no markers)');
  if (state === 'inside') fail('is not closed (no end marker)');
  if (names.length === 0) fail('is empty');
  return new Set(names);
}

/** Flags (no comments) of configure-flags.txt, plus the demuxers/protocols/filters they enable. */
export function parsePolicy(flagsText) {
  const testOnlyFilters = parseTestOnlyBlock(flagsText);
  const flags = flagsText.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
  const listed = (prefix) => flags.filter((f) => f.startsWith(prefix)).flatMap((f) => f.slice(prefix.length).split(','));
  return {
    flags,
    demuxers: new Set([...listed('--enable-demuxer='), ...listed('--enable-indev=')]),
    protocols: new Set(listed('--enable-protocol=')),
    filters: new Set([...listed('--enable-filter='), ...ALWAYS_ON_FILTERS]), // `eq` is GPL-only (OQ-016): colour uses lutyuv + hue
    testOnlyFilters, // enabled only for tests (ssim, fixture sources); app graphs must never use them
  };
}

const names = (text, re) => new Set(text.split('\n').flatMap((line) => { const m = line.match(re); return m ? [m[1]] : []; }));
const encoderNames = (t) => { const s = names(t, /^\s*[VAS][.F][.S][.X][.B][.D]\s+(\S+)/); s.delete('='); return s; };

// Strict listings (review L1): rows after the header must ALL match, otherwise a drifted line could hide a component. Exact 9.0.2 layout:
//   -filters   " TS name          VV->V      description"   (2 flags, I/O column; header ends with a "------" line)
//   -demuxers  " D   mov,mp4,..   description" / " D d lavfi ..." (D, blank, device flag; header ends with "---")
//   -protocols "Supported file protocols:", "Input:", "Output:", then "  name"
const FILTER_ROW = /^ [T.][S.] (\S+) +[AVN|]+->[AVN|]+(?: .*)?$/;
const DEMUXER_ROW = /^ D [d ] (\S+)(?: .*)?$/; // "mov,mp4,m4a,..." -> primary name "mov"
const PROTOCOL_ROW = /^ {2}(\S+)$/;
const PROTOCOL_HEADERS = new Set(['Supported file protocols:', 'Input:', 'Output:']);

function parseListing(label, text, rowRe, violations, { headerOnly = false } = {}) {
  const lines = text.split('\n').map((l) => l.replace(/\r$/, ''));
  let body = lines;
  if (!headerOnly) {
    const sep = lines.findIndex((l) => /^\s*-{3,}\s*$/.test(l));
    if (sep < 0) { violations.push(`no separator line in the ${label} listing (cannot parse it)`); return new Set(); }
    body = lines.slice(sep + 1);
  }
  const found = new Set();
  for (const line of body) {
    if (line.trim() === '' || (headerOnly && PROTOCOL_HEADERS.has(line))) continue;
    const m = line.match(rowRe);
    if (m) found.add(m[1].split(',')[0]);
    else violations.push(`unparsed ${label} line (layout drift?): ${JSON.stringify(line.slice(0, 60))}`);
  }
  return found;
}

const buildconfFlags = (text) => text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('--')).map((l) => l.replaceAll("'", ''));

function checkFlags(buildconf, policy, violations) {
  for (const flag of FORBIDDEN_FLAGS) if (buildconf.includes(flag)) violations.push(`buildconf contains ${flag}`);
  const actual = buildconfFlags(buildconf);
  if (actual.length === 0) { violations.push('buildconf is empty or unreadable (cannot prove the licence)'); return; }
  const prefixes = actual.filter((f) => f.startsWith('--prefix='));
  if (prefixes.length !== 1) violations.push(`buildconf must have exactly one --prefix, found ${prefixes.length}`);
  for (const flag of policy.flags) if (!actual.includes(flag)) violations.push(`buildconf lacks required flag ${flag}`);
  for (const flag of actual) {
    if (!flag.startsWith('--prefix=') && !policy.flags.includes(flag)) violations.push(`unexpected buildconf flag ${flag}`);
  }
}

function checkAllowList(label, found, allowed, violations, missing) {
  if (found.size === 0) violations.push(`no ${label}s listed (cannot prove the attack surface)`);
  for (const name of found) if (!allowed.has(name)) violations.push(`${label} ${name} is not in the allow-list`);
  for (const name of allowed) if (!found.has(name)) missing.push(`${label}:${name}`);
}

/** Pure evaluation of ffmpeg's text output. Never throws on odd text. */
export function evaluateBuild(input, policy) {
  const violations = [];
  const missing = [];
  const found = (input.version.match(/ffmpeg version (\S+)/) ?? [])[1] ?? 'unknown';
  if (found !== EXPECTED_VERSION) violations.push(`version ${found} != ${EXPECTED_VERSION}`);
  checkFlags(input.buildconf, policy, violations);
  if (!LICENSE_MARKERS.every((m) => input.license.includes(m))) violations.push(`license text from -L is not "${LICENSE_MARKERS.join('" + "')}"`);

  const encoders = encoderNames(input.encoders);
  for (const name of FORBIDDEN_ENCODERS) if (encoders.has(name)) violations.push(`encoder ${name} is present (GPL / non-free)`);
  for (const name of REQUIRED_ENCODERS) if (!encoders.has(name)) missing.push(`encoder:${name}`);

  const filters = parseListing('filter', input.filters, FILTER_ROW, violations);
  for (const name of FORBIDDEN_FILTERS) if (filters.has(name)) violations.push(`filter ${name} is present (reads or writes files named in an option)`);
  checkAllowList('filter', filters, policy.filters, violations, missing);
  checkAllowList('demuxer', parseListing('demuxer', input.demuxers, DEMUXER_ROW, violations), policy.demuxers, violations, missing);
  checkAllowList('protocol', parseListing('protocol', input.protocols, PROTOCOL_ROW, violations, { headerOnly: true }), policy.protocols, violations, missing);
  return { violations, missing };
}
