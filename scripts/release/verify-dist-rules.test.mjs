// verify-dist pure rules: fuse wire parser, entitlements, signature identity, Info.plist, layout, quarantine.
// No codesign, no macOS binary: runs on Linux CI.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FUSE_SENTINEL, evaluateFuses, parseEntitlementKeys, parseSignatureFlags, evaluateEntitlements,
  evaluateIdentity, evaluateInfoPlist, evaluateAsarLayout, hasQuarantine, parseCdHash,
} from './verify-dist-rules.mjs';

const GOOD_FUSES = '010011001'; // positions 0..8; 6 and 8 are not asserted
const wire = ({ version = 1, bytes = GOOD_FUSES, length = bytes.length, copies = 1 } = {}) =>
  Buffer.concat([Buffer.from('noise'), ...Array.from({ length: copies }, () => Buffer.concat([Buffer.from(FUSE_SENTINEL), Buffer.from([version, length]), Buffer.from(bytes, 'ascii'), Buffer.from('tail')]))]);
const plist = (...keys) => `<?xml version="1.0"?><plist version="1.0"><dict>${keys.map((k) => `<key>${k}</key><true/>`).join('')}</dict></plist>`;
const JIT = 'com.apple.security.cs.allow-jit';
const DLV = 'com.apple.security.cs.disable-library-validation';
const UNSIGNED_MEM = 'com.apple.security.cs.allow-unsigned-executable-memory';
const entitlements = (o) => evaluateEntitlements({ file: 'Contents/MacOS/BETO', runtime: false, status: 0, stdout: '', ...o });
const IDENT = 'Identifier=vn.beto.editor\nCodeDirectory v=20500 size=900 flags=0x2(adhoc) hashes=20+3\nSignature=adhoc\n';

test('test_verifyDist_fuse_wire_length_9_reads_first_8_by_index', () => {
  assert.deepEqual(evaluateFuses(wire()), []);
  assert.deepEqual(evaluateFuses(wire({ bytes: '010011000' })), []); // index 8 is not asserted
  assert.deepEqual(evaluateFuses(wire({ bytes: '01001100', length: 8 })), []);
});
test('test_verifyDist_fuse_wire_version_not_1_is_a_violation', () => {
  assert.match(evaluateFuses(wire({ version: 2 })).join('\n'), /version 2/);
});
test('test_verifyDist_fuse_wire_length_below_8_is_a_violation', () => {
  assert.match(evaluateFuses(wire({ bytes: '0100110', length: 7 })).join('\n'), /length 7/);
});
test('test_verifyDist_two_sentinels_is_a_violation', () => {
  assert.match(evaluateFuses(wire({ copies: 2 })).join('\n'), /2 times/);
});
test('test_verifyDist_missing_sentinel_is_a_violation', () => {
  assert.match(evaluateFuses(Buffer.from('no fuse wire here')).join('\n'), /sentinel not found/);
});
test('test_verifyDist_runAsNode_enabled_is_a_violation', () => {
  const v = evaluateFuses(wire({ bytes: '110011001' }));
  assert.equal(v.length, 1);
  assert.match(v[0], /runAsNode/);
});
test('test_verifyDist_fuse_removed_byte_is_a_violation', () => {
  assert.match(evaluateFuses(wire({ bytes: '01001r001' })).join('\n'), /onlyLoadAppFromAsar/);
});

test('test_verifyDist_entitlement_disable_library_validation_is_a_violation', () => {
  const v = entitlements({ stdout: plist(DLV), runtime: false });
  assert.equal(v.length, 1);
  assert.match(v[0], /disable-library-validation/);
});
test('test_verifyDist_empty_entitlements_output_or_empty_dict_passes', () => {
  assert.deepEqual(entitlements({ stdout: '' }), []);
  assert.deepEqual(entitlements({ stdout: plist() }), []);
  assert.deepEqual(entitlements({ stdout: '<plist version="1.0"><dict/></plist>' }), []);
});
test('test_verifyDist_runtime_flag_allows_only_jit_and_library_validation', () => {
  assert.deepEqual(entitlements({ runtime: true, stdout: plist(JIT, DLV) }), []);
  assert.match(entitlements({ runtime: true, stdout: plist(JIT, 'com.apple.security.get-task-allow') }).join('\n'), /get-task-allow/);
});
test('test_verifyDist_runtime_flag_with_builder_template_is_a_violation', () => {
  // The three keys of app-builder-lib/templates/entitlements.mac.plist: the S-01 scenario itself.
  const v = entitlements({ runtime: true, stdout: plist(JIT, UNSIGNED_MEM, DLV) });
  assert.equal(v.length, 1);
  assert.match(v[0], /allow-unsigned-executable-memory/);
});
test('test_verifyDist_entitlements_codesign_error_is_a_violation', () => {
  assert.match(entitlements({ status: 1, stdout: '' }).join('\n'), /codesign exit 1/);
});
test('test_verifyDist_parse_helpers_read_keys_and_runtime_flag', () => {
  assert.deepEqual(parseEntitlementKeys(plist(JIT, DLV)), [JIT, DLV]);
  assert.equal(parseSignatureFlags('CodeDirectory v=20500 flags=0x10002(adhoc,runtime) hashes=1').runtime, true);
  assert.equal(parseSignatureFlags(IDENT).runtime, false);
});

test('test_verifyDist_adhoc_signature_without_identity_env_passes', () => {
  assert.deepEqual(evaluateIdentity({ text: IDENT, identityExpected: false }), []);
});
test('test_verifyDist_adhoc_signature_when_identity_expected_is_a_violation', () => {
  assert.match(evaluateIdentity({ text: IDENT, identityExpected: true }).join('\n'), /adhoc/);
});
test('test_verifyDist_identity_signature_when_adhoc_expected_is_a_violation', () => {
  const text = 'Identifier=vn.beto.editor\nSignature size=8979\nAuthority=BETO Local Signing\n';
  assert.match(evaluateIdentity({ text, identityExpected: false }).join('\n'), /not adhoc/);
});
test('test_verifyDist_identifier_other_than_vn_beto_editor_is_a_violation', () => {
  assert.match(evaluateIdentity({ text: IDENT.replace('vn.beto.editor', 'com.evil.app'), identityExpected: false }).join('\n'), /com\.evil\.app/);
});

const PLIST_OK = { CFBundleIdentifier: 'vn.beto.editor', LSMinimumSystemVersion: '13.0', ElectronAsarIntegrity: { 'Resources/app.asar': { algorithm: 'SHA256', hash: 'ab' } } };
test('test_verifyDist_info_plist_ok_passes', () => {
  assert.deepEqual(evaluateInfoPlist(PLIST_OK), []);
});
test('test_verifyDist_info_plist_without_asar_integrity_is_a_violation', () => {
  const { ElectronAsarIntegrity: _omit, ...rest } = PLIST_OK;
  assert.match(evaluateInfoPlist(rest).join('\n'), /ElectronAsarIntegrity/);
});
test('test_verifyDist_min_system_version_not_13_is_a_violation', () => {
  assert.match(evaluateInfoPlist({ ...PLIST_OK, LSMinimumSystemVersion: '15.0' }).join('\n'), /LSMinimumSystemVersion/);
});
test('test_verifyDist_info_plist_bundle_id_other_is_a_violation', () => {
  assert.match(evaluateInfoPlist({ ...PLIST_OK, CFBundleIdentifier: 'x.y' }).join('\n'), /CFBundleIdentifier/);
});
test('test_verifyDist_resources_app_dir_or_default_app_asar_is_a_violation', () => {
  assert.deepEqual(evaluateAsarLayout({ hasAsar: true, hasAppDir: false, hasDefaultAppAsar: false }), []);
  assert.match(evaluateAsarLayout({ hasAsar: true, hasAppDir: true, hasDefaultAppAsar: false }).join('\n'), /Resources\/app\//);
  assert.match(evaluateAsarLayout({ hasAsar: true, hasAppDir: false, hasDefaultAppAsar: true }).join('\n'), /default_app\.asar/);
  assert.match(evaluateAsarLayout({ hasAsar: false, hasAppDir: false, hasDefaultAppAsar: false }).join('\n'), /app\.asar missing/);
});
test('test_verifyDist_quarantine_xattr_in_listing_is_a_violation', () => {
  assert.equal(hasQuarantine('BETO.app: com.apple.quarantine: 0083;...'), true);
  assert.equal(hasQuarantine(''), false);
});
test('test_verifyDist_parseCdHash_reads_the_CDHash_line_of_codesign_dvvv', () => {
  assert.equal(parseCdHash('Identifier=x\nCDHash=0a1b2c3d4e\nSignature=adhoc\n'), '0a1b2c3d4e');
  assert.equal(parseCdHash('Identifier=x\nSignature=adhoc\n'), null);
  assert.equal(parseCdHash('CDHash=\n'), null);
});
