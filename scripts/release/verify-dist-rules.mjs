// Pure rules behind verify-dist.mjs (no file system, no codesign): each returns an array of violation strings, [] = clean.
export const BUNDLE_ID = 'vn.beto.editor';
/** Absolute path of a macOS system tool: PATH (node_modules/.bin comes first under npm run) never answers for codesign (audit S-05). */
export const sysTool = (name) => `/usr/bin/${name}`;
export const MIN_SYSTEM_VERSION = '13.0';
export const FUSE_SENTINEL = 'dL7pKGdnNz796PbbjQWNKmHXBZaB9tsX'; // Electron fuse wire: sentinel, version byte, length byte, one ASCII byte per fuse
export const ALLOWED_RUNTIME_ENTITLEMENTS = ['com.apple.security.cs.allow-jit', 'com.apple.security.cs.disable-library-validation'];

// Fuse positions (Electron fuse schema v1) asserted against `electronFuses` in electron-builder.yml. 6 and 8 are not asserted.
const EXPECTED_FUSES = [
  [0, 'runAsNode', '0'], [1, 'enableCookieEncryption', '1'], [2, 'enableNodeOptionsEnvironmentVariable', '0'],
  [3, 'enableNodeCliInspectArguments', '0'], [4, 'enableEmbeddedAsarIntegrityValidation', '1'], [5, 'onlyLoadAppFromAsar', '1'],
  [7, 'grantFileProtocolExtraPrivileges', '0'],
];
const MIN_FUSE_LENGTH = 8;

/** Checks the fuse wire inside the Electron Framework binary (S-05, R-06). Reads positions by index, never by length. */
export function evaluateFuses(buffer) {
  const sentinel = Buffer.from(FUSE_SENTINEL);
  const offsets = [];
  for (let at = buffer.indexOf(sentinel); at !== -1; at = buffer.indexOf(sentinel, at + 1)) offsets.push(at);
  if (offsets.length === 0) return ['fuse sentinel not found'];
  if (offsets.length > 1) return [`fuse sentinel found ${offsets.length} times, expected exactly 1`];
  const start = offsets[0] + sentinel.length;
  const version = buffer[start];
  const length = buffer[start + 1];
  if (version !== 1) return [`fuse wire version ${version}, expected 1`];
  if (!(length >= MIN_FUSE_LENGTH)) return [`fuse wire length ${length}, expected >= ${MIN_FUSE_LENGTH}`];
  const bytes = buffer.subarray(start + 2, start + 2 + length).toString('latin1');
  return EXPECTED_FUSES.filter(([i, , want]) => bytes[i] !== want).map(([i, name, want]) => `fuse ${name} (position ${i}) is ${JSON.stringify(bytes[i])}, expected ${want}`);
}

export const parseEntitlementKeys = (xml) => [...xml.matchAll(/<key>([^<]+)<\/key>/g)].map((m) => m[1]);
export const parseSignatureFlags = (text) => ({ runtime: /flags=0x[0-9a-f]+\([^)]*\bruntime\b[^)]*\)/i.test(text) });

/** One Mach-O: `status`/`stdout` are from `codesign -d --entitlements - --xml`, `runtime` from `codesign -dvv` (S-01, R-05). */
export function evaluateEntitlements({ file, runtime, status, stdout }) {
  if (status !== 0) return [`${file}: codesign exit ${status} reading entitlements (cannot prove 0 keys)`];
  const keys = parseEntitlementKeys(stdout);
  const allowed = runtime ? ALLOWED_RUNTIME_ENTITLEMENTS : [];
  return keys.filter((k) => !allowed.includes(k)).map((k) => `${file}: entitlement ${k} not allowed (${runtime ? 'hardened runtime: only jit + library-validation' : 'no hardened runtime: none'})`);
}

/** `codesign -dvv` text of the app: identifier, and ad-hoc iff no identity was requested. */
export function evaluateIdentity({ text, identityExpected }) {
  const violations = [];
  const id = /^Identifier=(.*)$/m.exec(text)?.[1];
  if (id !== BUNDLE_ID) violations.push(`Identifier=${id ?? 'missing'}, expected ${BUNDLE_ID}`);
  const adhoc = /^Signature=adhoc$/m.test(text);
  if (identityExpected && adhoc) violations.push('signature is adhoc but BETO_SIGN_IDENTITY was given');
  if (!identityExpected && !adhoc) violations.push('signature is not adhoc but BETO_SIGN_IDENTITY is empty');
  return violations;
}

export function evaluateInfoPlist(info) {
  const violations = [];
  if (info.CFBundleIdentifier !== BUNDLE_ID) violations.push(`CFBundleIdentifier ${info.CFBundleIdentifier}, expected ${BUNDLE_ID}`);
  if (info.LSMinimumSystemVersion !== MIN_SYSTEM_VERSION) violations.push(`LSMinimumSystemVersion ${info.LSMinimumSystemVersion}, expected ${MIN_SYSTEM_VERSION}`);
  const algorithm = info.ElectronAsarIntegrity?.['Resources/app.asar']?.algorithm;
  if (algorithm !== 'SHA256') violations.push(`ElectronAsarIntegrity["Resources/app.asar"].algorithm ${algorithm}, expected SHA256`);
  return violations;
}

export function evaluateAsarLayout({ hasAsar, hasAppDir, hasDefaultAppAsar }) {
  return [
    ...(hasAsar ? [] : ['Resources/app.asar missing']),
    ...(hasAppDir ? ['Resources/app/ exists (unpacked app source)'] : []),
    ...(hasDefaultAppAsar ? ['Resources/default_app.asar exists'] : []),
  ];
}

/** CDHash (hex) from `codesign -dvvv` text, or null. Same hash = same signed content. */
export const parseCdHash = (text) => /^CDHash=([0-9a-f]+)$/m.exec(text)?.[1] ?? null;

export const hasQuarantine = (listing) => listing.includes('com.apple.quarantine');
