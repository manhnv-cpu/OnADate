// run-electron-builder: environment -> electron-builder argv. Input is validated, argv is never joined into a shell string.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { electronBuilderArgs, isSafeVersion, isSha1Identity, main } from './run-electron-builder.mjs';

const HASH = 'A1B2C3D4E5F60718293A4B5C6D7E8F9012345678';
const BASE = ['--mac', 'dir', '--arm64', '--publish', 'never'];
const recorder = (status = 0) => {
  const calls = [];
  return { calls, spawn: (cmd, args, opts) => { calls.push({ cmd, args, opts }); return { status }; } };
};

test('test_runElectronBuilder_empty_env_gives_adhoc_identity_dash', () => {
  assert.deepEqual(electronBuilderArgs({}), [...BASE, '-c.mac.identity=-']);
  assert.deepEqual(electronBuilderArgs({ BETO_SIGN_IDENTITY: '', BETO_BUILD_VERSION: '' }), [...BASE, '-c.mac.identity=-']);
});
test('test_runElectronBuilder_valid_version_and_sha1_identity_are_passed_as_argv', () => {
  assert.deepEqual(electronBuilderArgs({ BETO_BUILD_VERSION: '0.1.1-rc.2', BETO_SIGN_IDENTITY: HASH }),
    [...BASE, `-c.mac.identity=${HASH}`, '-c.extraMetadata.version=0.1.1-rc.2']);
});
test('test_runElectronBuilder_version_with_space_exits_2', () => {
  const { calls, spawn } = recorder();
  assert.equal(electronBuilderArgs({ BETO_BUILD_VERSION: '0.1.1 -c.mac.identity=x' }), null);
  assert.equal(main({ BETO_BUILD_VERSION: '0.1.1 -c.mac.identity=x' }, { spawn }), 2);
  assert.equal(calls.length, 0);
});
test('test_runElectronBuilder_identity_not_40_hex_exits_2', () => {
  const { calls, spawn } = recorder();
  assert.equal(main({ BETO_SIGN_IDENTITY: 'BETO Local Signing' }, { spawn }), 2);
  assert.equal(main({ BETO_SIGN_IDENTITY: HASH.slice(1) }, { spawn }), 2);
  assert.equal(calls.length, 0);
});
test('test_runElectronBuilder_main_spawns_without_shell_and_returns_child_status', () => {
  const { calls, spawn } = recorder(0);
  assert.equal(main({}, { spawn }), 0);
  assert.equal(calls.length, 1);
  assert.match(calls[0].cmd, /node_modules\/\.bin\/electron-builder$/);
  assert.equal(calls[0].opts.shell, false);
  assert.deepEqual(calls[0].args, [...BASE, '-c.mac.identity=-']);
  assert.equal(main({}, { spawn: recorder(7).spawn }), 7);
  assert.equal(main({}, { spawn: () => ({ status: null, error: new Error('ENOENT') }) }), 1);
});
test('test_runElectronBuilder_isSafeVersion_and_isSha1Identity_accept_only_the_documented_shapes', () => {
  for (const v of ['0.1.0', '10.20.30', '1.0.0-beta.1']) assert.equal(isSafeVersion(v), true, v);
  for (const v of ['', '1.0', '../../x', '0.1.1 x', '0.1.1\n', '1.0.0-', 'v1.0.0']) assert.equal(isSafeVersion(v), false, JSON.stringify(v));
  assert.equal(isSha1Identity(HASH), true);
  for (const v of [HASH.toLowerCase().slice(0, 39), `${HASH}0`, 'Z'.repeat(40), '']) assert.equal(isSha1Identity(v), false, v);
});
